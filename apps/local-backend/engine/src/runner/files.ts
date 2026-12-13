import { closeSync, constants, type Dirent, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { writeFileAtomic } from '../folder.ts';
import type { SecretStore } from '../secrets.ts';
import type {
  RunnerEnvironment,
  RunnerEnvironmentInput,
  RunnerExample,
  RunnerExampleSaved,
  RunnerFolder,
  RunnerFolderSettings,
  RunnerHistoryEntry,
  RunnerInherited,
  RunnerRequestSummary,
  RunnerSendSettings,
  RunnerTree,
  RunnerVariable,
  SavedRequest,
  SavedRequestInput,
} from '../shared/admin-api.ts';
import { parseChecks, parseExtracts } from './checks.ts';
import { environmentSecrets, type EnvironmentSecrets, KeychainError, type SecretsIn } from './environment-secrets.ts';
import { parseRunnerRequest, RunnerRequestSchema } from './request.ts';
import { type BodyFiles, parseSendSettings, RunnerSendError } from './send.ts';

/** The folder of saved requests, inside the backend folder (git-diffable, one file per request). */
export const REQUESTS_DIR = 'requests';
/** The folder of environments, inside the backend folder. */
export const ENVIRONMENTS_DIR = 'environments';
/** The history of sent requests, in `.data` (local, never in a snapshot). */
export const HISTORY_FILE = 'runner-history.json';
/** Values set on this machine only, over an environment's own (T17.E1 local overrides). */
export const OVERRIDES_FILE = 'runner-overrides.json';
/** The built-in environment. */
export const LOCAL_ENVIRONMENT = 'Local';
/** The variables a sign-in fills in `Local`: `{{token}}` and `{{refreshToken}}`. */
export const LOCAL_TOKEN_NAMES = ['token', 'refreshToken'] as const;

export const MAX_HISTORY = 200;
/** The largest file a request sends, as its body or a form field (25 MB). */
export const MAX_BODY_FILE = 25 * 1024 * 1024;
const MAX_DEPTH = 8;
const MAX_ENTRIES = 5000;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_VARIABLES = 500;
const MAX_EXAMPLES = 10;
const MAX_EXAMPLE_BODY = 256 * 1024;

/** Header names that can carry a session or a key: hidden in the audit and never kept in an example. */
export const SENSITIVE_HEADER = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key)$|token|secret|key|password/i;

const ExampleSchema = z.strictObject({
  name: z.string().trim().min(1, 'An example has a name.').max(100, 'An example name is at most 100 characters.'),
  status: z.number().int().min(100).max(599),
  statusText: z.string().max(200),
  headers: z.array(z.strictObject({ name: z.string().min(1).max(1000), value: z.string().max(16 * 1024) })).max(200),
  body: z.string().max(MAX_EXAMPLE_BODY, 'An example body is at most 256 KB of text.'),
  savedAt: z.string().max(40),
});

/** The examples a request file holds; any that can't be read are left out rather than failing the request. */
function parseExamples(value: unknown): RunnerExample[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_EXAMPLES).flatMap((item) => {
    const parsed = ExampleSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}
/** A folder's own settings (the order of what's inside, for now). Hidden, so it is never listed as a request. */
export const FOLDER_FILE = '.folder.json';

/** A request that names something that does not exist (a 404). */
export class RunnerFileNotFound extends Error {}
/** A change that would overwrite or lose something without being asked (a 409). */
export class RunnerFileConflict extends Error {
  readonly confirmRequired: boolean;
  constructor(message: string, confirmRequired = false) {
    super(message);
    this.confirmRequired = confirmRequired;
  }
}

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

/** Checks one part of a path: a name a file or folder can have on every system, never `.`/`..` or hidden. */
export function checkName(name: string, what: string): string {
  if (name.length === 0 || name.length > 120) throw new RunnerSendError(`A ${what} name is 1 to 120 characters.`);
  if (name.startsWith('.')) throw new RunnerSendError(`A ${what} name cannot start with a dot.`);
  if (/[. ]$/.test(name) || /^ /.test(name)) throw new RunnerSendError(`A ${what} name cannot start with a space or end with a space or a dot.`);
  // eslint-disable-next-line no-control-regex
  if (/[\\/:*?"<>|\u0000-\u001f\u007f]/.test(name)) throw new RunnerSendError(`A ${what} name cannot hold \\ / : * ? " < > | or control characters.`);
  if (RESERVED.test(name)) throw new RunnerSendError(`"${name}" is a name some systems keep for themselves.`);
  return name;
}

/** Splits `Collection/Folder/Name` into its checked parts. A request needs a collection and a name; a folder only a collection. */
export function splitPath(path: unknown, kind: 'request' | 'folder'): string[] {
  if (typeof path !== 'string' || path.trim() === '') throw new RunnerSendError(`Give the ${kind}'s path, like "Todos/${kind === 'request' ? 'List todos' : 'Auth'}".`);
  const parts = path.split('/');
  if (parts.length > MAX_DEPTH) throw new RunnerSendError(`A path has at most ${String(MAX_DEPTH)} parts.`);
  if (kind === 'request' && parts.length < 2) throw new RunnerSendError('A request is saved inside a collection: "Collection/Request name".');
  parts.forEach((part, index) => checkName(part, kind === 'request' && index === parts.length - 1 ? 'request' : index === 0 ? 'collection' : 'folder'));
  return parts;
}

export const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

const SettingsSchema = z.strictObject({ followRedirects: z.boolean().optional(), timeoutMs: z.number().positive().finite().optional(), insecureTls: z.boolean().optional() });
const RequestFileSchema = z.strictObject({ ...RunnerRequestSchema.shape, settings: SettingsSchema.optional(), description: z.string().max(10_000).optional(), checks: z.unknown().optional(), extract: z.unknown().optional(), examples: z.unknown().optional() });
const VariableFileSchema = z.union([z.strictObject({ name: z.string(), value: z.string() }), z.strictObject({ name: z.string(), secret: z.literal(true) })]);

/** The kind of an entry without following a link: links are never read or written through. */
function kindOf(path: string): 'file' | 'dir' | 'link' | 'other' | 'none' {
  try {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) return 'link';
    if (stat.isDirectory()) return 'dir';
    if (stat.isFile()) return 'file';
    return 'other';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'none';
    throw error;
  }
}

/** Reads a file without following a link, up to a size. */
function readNoFollow(path: string): string {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new RunnerSendError('Not a file.');
    if (stat.size > MAX_FILE_BYTES) throw new RunnerSendError('The file is larger than 4 MB.');
    return readFileSync(fd, 'utf8');
  } finally {
    closeSync(fd);
  }
}

/** A folder's `.folder.json` as stored, or `{}` when there is none or it can't be read. Keys this version doesn't know are kept. */
function readFolderFile(folder: string): Record<string, unknown> {
  const file = join(folder, FOLDER_FILE);
  if (kindOf(file) !== 'file') return {};
  try {
    const json: unknown = JSON.parse(readNoFollow(file));
    return typeof json === 'object' && json !== null && !Array.isArray(json) ? (json as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** The names a folder lists first, in its own order. Anything else in `order` is ignored. */
function folderOrder(folder: string): string[] {
  const order = readFolderFile(folder).order;
  return Array.isArray(order) ? order.filter((name): name is string => typeof name === 'string').slice(0, MAX_ENTRIES) : [];
}

/** Writes a folder's order, keeping its other settings. An empty order removes the key, and an empty file is removed. */
function writeFolderOrder(folder: string, order: string[]): void {
  const settings = readFolderFile(folder);
  if (order.length === 0) delete settings.order;
  else settings.order = order;
  const file = join(folder, FOLDER_FILE);
  if (Object.keys(settings).length === 0) {
    if (kindOf(file) === 'file') rmSync(file);
    return;
  }
  if (kindOf(file) !== 'none' && kindOf(file) !== 'file') throw new RunnerFileConflict(`${FOLDER_FILE} is not a file.`);
  writeFileAtomic(file, `${JSON.stringify(settings, null, 2)}\n`);
}

const FolderAuthSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('bearer'), token: z.string().max(10_000) }),
  z.strictObject({ kind: z.literal('basic'), username: z.string().max(1000), password: z.string().max(1000) }),
  z.strictObject({ kind: z.literal('apikey'), name: z.string().regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,200}$/), place: z.enum(['header', 'query']), value: z.string().max(10_000) }),
  z.strictObject({ kind: z.literal('appuser'), user: z.string().regex(/^[^{}\s]{1,64}$/) }),
]);
const FolderVariablesSchema = z.array(z.strictObject({ name: z.string(), value: z.string().max(10_000) })).max(MAX_VARIABLES);
const MAX_FOLDER_HEADERS = 50;
const FolderHeadersSchema = z
  .array(z.strictObject({ name: z.string().regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,200}$/), value: z.string().max(10_000) }))
  .max(MAX_FOLDER_HEADERS);

/** An environment file: its variables, and the headers and auth it gives every request sent with it (T17.E2). */
const EnvironmentFileSchema = z.strictObject({
  variables: z.array(VariableFileSchema).max(MAX_VARIABLES),
  headers: FolderHeadersSchema.optional(),
  auth: FolderAuthSchema.optional(),
});

/** A folder's variables and auth as stored. A part that doesn't parse is left out, so one bad edit doesn't stop sends. */
function folderSettingsAt(folder: string): Omit<RunnerFolderSettings, 'path'> {
  const stored = readFolderFile(folder);
  const variables = FolderVariablesSchema.safeParse(stored.variables ?? []);
  const auth = FolderAuthSchema.safeParse(stored.auth);
  const headers = FolderHeadersSchema.safeParse(stored.headers ?? []);
  return {
    variables: variables.success ? variables.data.filter((variable) => isVariableName(variable.name)) : [],
    ...(auth.success ? { auth: auth.data } : {}),
    ...(headers.success && headers.data.length > 0 ? { headers: headers.data } : {}),
  };
}

/** Renames, drops or adds a name in a folder's order. Only folders that already have an order are changed. */
function updateOrder(folder: string, change: (order: string[]) => string[]): void {
  const order = folderOrder(folder);
  if (order.length === 0) return;
  writeFolderOrder(folder, change(order));
}

const isVariableName = (name: string): boolean => /^[A-Za-z0-9_.-]{1,100}$/.test(name);

export interface RunnerFilesOptions {
  /** The backend folder. */
  dir: string;
  /** `<dir>/.data`. */
  dataDir: string;
  secrets: SecretStore;
  /** Where environment secrets are kept; by default the keychain when `TEMPO_SECRETS=keychain` on a Mac, else `.data/secrets.json`. */
  environmentSecrets?: EnvironmentSecrets;
  /** This backend's address for the `Local` environment's `baseUrl` (`http://127.0.0.1:3000`, or `/b/<id>` on a team server). */
  baseUrl: () => string;
}

/**
 * Saved requests, environments and the history of the request runner (T17.E1). Requests and environments are plain
 * JSON files in the backend folder, so they can be committed; secret values and the history stay in `.data`.
 * Every path is checked part by part and no symbolic link is followed, so nothing outside these folders is touched.
 */
export class RunnerFiles {
  private readonly requestsRoot: string;
  private readonly environmentsRoot: string;
  private readonly historyPath: string;
  private readonly overridesPath: string;
  private readonly options: RunnerFilesOptions;
  private readonly envSecrets: EnvironmentSecrets;

  constructor(options: RunnerFilesOptions) {
    this.options = options;
    this.envSecrets = options.environmentSecrets ?? environmentSecrets(options.secrets);
    this.requestsRoot = join(options.dir, REQUESTS_DIR);
    this.environmentsRoot = join(options.dir, ENVIRONMENTS_DIR);
    this.historyPath = join(options.dataDir, HISTORY_FILE);
    this.overridesPath = join(options.dataDir, OVERRIDES_FILE);
  }

  // ---- files a request sends

  /**
   * A file a request sends (a binary body or a form's file field): a path inside the backend folder such as
   * `fixtures/avatar.png`, with `/` between folders. A part that starts with a dot (`.data`, `.env`, `.git`) is refused,
   * so secrets and the backend's own data are never sent, and so is a link or anything over 25 MB.
   */
  bodyFile(path: string): { bytes: Buffer; name: string } {
    const parts = path.split('/');
    const shown = `"${path}"`;
    if (path.includes('\\') || parts.some((part) => part === '' || part === '.' || part === '..'))
      throw new RunnerSendError(`The file ${shown} is not a path inside the backend folder. Write it like fixtures/avatar.png.`);
    if (parts.some((part) => part.startsWith('.'))) throw new RunnerSendError(`The file ${shown} is in a hidden folder or is hidden, and those are never sent.`);
    let current = this.options.dir;
    for (const [index, part] of parts.entries()) {
      current = join(current, part);
      const kind = kindOf(current);
      const last = index === parts.length - 1;
      if (kind === 'none') throw new RunnerSendError(`There is no file ${shown} in the backend folder.`);
      if (kind === 'link') throw new RunnerSendError(`The file ${shown} goes through a link, which is not followed.`);
      if (last ? kind !== 'file' : kind !== 'dir') throw new RunnerSendError(`${shown} is not a file in the backend folder.`);
    }
    const fd = openSync(current, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const size = fstatSync(fd).size;
      if (size > MAX_BODY_FILE) throw new RunnerSendError(`The file ${shown} is larger than 25 MB, the most a request sends.`);
      return { bytes: readFileSync(fd), name: parts.at(-1) ?? path };
    } finally {
      closeSync(fd);
    }
  }

  /** Reads the files requests send, for `sendOverNetwork`. */
  get bodyFiles(): BodyFiles {
    return { read: (path) => this.bodyFile(path) };
  }

  // ---- requests

  /** The real folder for these parts, made when `create` is set. Throws when a part is a link or a file. */
  private folderAt(root: string, parts: string[], create: boolean, label: string): string | undefined {
    let path = root;
    for (const part of ['', ...parts]) {
      if (part !== '') path = join(path, part);
      const kind = kindOf(path);
      if (kind === 'none') {
        if (!create) return undefined;
        mkdirSync(path, { mode: 0o755 });
      } else if (kind !== 'dir') throw new RunnerFileConflict(`${part === '' ? label : `"${part}"`} is not a folder${kind === 'link' ? ' (a link, which is not followed)' : ''}.`);
    }
    return path;
  }

  tree(): RunnerTree {
    const problems: RunnerTree['problems'] = [];
    let count = 0;
    const walk = (dir: string, parts: string[]): RunnerFolder => {
      const folder: RunnerFolder = { path: parts.join('/'), name: parts.at(-1) ?? '', folders: [], requests: [] };
      if (parts.length > MAX_DEPTH) return folder;
      const sortName = (entry: Dirent): string => (entry.isFile() && entry.name.endsWith('.json') ? entry.name.slice(0, -'.json'.length) : entry.name);
      const order = new Map(folderOrder(dir).map((name, index) => [name, index]));
      const rank = (entry: Dirent): number => order.get(sortName(entry)) ?? Number.MAX_SAFE_INTEGER;
      const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => rank(a) - rank(b) || collator.compare(sortName(a), sortName(b)));
      for (const entry of entries) {
        if (entry.name.startsWith('.') || count >= MAX_ENTRIES) continue;
        count += 1;
        const path = join(dir, entry.name);
        if (entry.isDirectory()) folder.folders.push(walk(path, [...parts, entry.name]));
        else if (entry.isFile() && entry.name.endsWith('.json') && parts.length > 0) {
          const name = entry.name.slice(0, -'.json'.length);
          const requestPath = [...parts, name].join('/');
          try {
            const saved = this.parseRequestFile(readNoFollow(path), requestPath);
            folder.requests.push({ path: requestPath, name, method: saved.request.method, url: saved.request.url } satisfies RunnerRequestSummary);
          } catch (error) {
            problems.push({ path: requestPath, message: error instanceof Error ? error.message : 'Could not be read.' });
          }
        }
      }
      return folder;
    };
    const root = this.folderAt(this.requestsRoot, [], false, `The ${REQUESTS_DIR} folder`);
    return { collections: root === undefined ? [] : walk(root, []).folders, problems };
  }

  private parseRequestFile(text: string, path: string): SavedRequest {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new RunnerSendError('Not valid JSON.');
    }
    const parsed = RequestFileSchema.safeParse(json);
    if (!parsed.success) throw new RunnerSendError(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'file'}: ${issue.message}`).join('; '));
    const { settings, description, checks: rawChecks, extract: rawExtract, examples: rawExamples, ...rest } = parsed.data;
    const request = parseRunnerRequest(rest);
    if (!request.ok) throw new RunnerSendError(request.problems.join('; '));
    const checks = parseChecks(rawChecks);
    const extract = parseExtracts(rawExtract);
    const examples = parseExamples(rawExamples);
    return {
      path,
      name: path.split('/').at(-1) ?? '',
      request: request.request,
      ...(settings === undefined ? {} : { settings: settings as RunnerSendSettings }),
      ...(description === undefined ? {} : { description }),
      ...(checks.length === 0 ? {} : { checks }),
      ...(extract.length === 0 ? {} : { extract }),
      ...(examples.length === 0 ? {} : { examples }),
    };
  }

  private requestFile(parts: string[]): string | undefined {
    const folder = this.folderAt(this.requestsRoot, parts.slice(0, -1), false, `The ${REQUESTS_DIR} folder`);
    return folder === undefined ? undefined : join(folder, `${parts.at(-1) ?? ''}.json`);
  }

  readRequest(path: unknown): SavedRequest {
    const parts = splitPath(path, 'request');
    const file = this.requestFile(parts);
    if (file === undefined || kindOf(file) !== 'file') throw new RunnerFileNotFound(`No saved request "${parts.join('/')}".`);
    return this.parseRequestFile(readNoFollow(file), parts.join('/'));
  }

  /** Creates or replaces a saved request. Returns whether it is new. */
  writeRequest(path: unknown, input: unknown): { saved: SavedRequest; created: boolean } {
    const parts = splitPath(path, 'request');
    if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new RunnerSendError('Send { "request": { … }, "settings"?: { … }, "description"?: "…", "checks"?: [ … ], "extract"?: [ … ] }.');
    const raw = input as Partial<SavedRequestInput> & Record<string, unknown>;
    for (const key of Object.keys(raw)) if (!['request', 'settings', 'description', 'checks', 'extract'].includes(key)) throw new RunnerSendError(`"${key}" is not part of a saved request.`);
    const request = parseRunnerRequest(raw.request);
    if (!request.ok) throw new RunnerSendError(`Invalid request: ${request.problems.join('; ')}`);
    const settings = parseSendSettings(raw.settings);
    if (raw.description !== undefined && (typeof raw.description !== 'string' || raw.description.length > 10_000)) throw new RunnerSendError('"description" is text of at most 10000 characters.');
    const checks = parseChecks(raw.checks);
    const extract = parseExtracts(raw.extract);
    const folder = this.folderAt(this.requestsRoot, parts.slice(0, -1), true, `The ${REQUESTS_DIR} folder`) ?? '';
    const file = join(folder, `${parts.at(-1) ?? ''}.json`);
    const kind = kindOf(file);
    if (kind !== 'none' && kind !== 'file') throw new RunnerFileConflict(`"${parts.join('/')}" is a folder or a link, not a saved request.`);
    const content: Record<string, unknown> = { ...request.request };
    if (Object.keys(settings).length > 0) content.settings = settings;
    if (raw.description !== undefined && raw.description !== '') content.description = raw.description;
    if (checks.length > 0) content.checks = checks;
    if (extract.length > 0) content.extract = extract;
    // Saving the request keeps the examples saved with it.
    if (kind === 'file') {
      try {
        const kept = parseExamples((JSON.parse(readNoFollow(file)) as { examples?: unknown }).examples);
        if (kept.length > 0) content.examples = kept;
      } catch {
        // An unreadable file has no examples to keep.
      }
    }
    writeFileAtomic(file, `${JSON.stringify(content, null, 2)}\n`);
    return { saved: this.parseRequestFile(readNoFollow(file), parts.join('/')), created: kind === 'none' };
  }

  /** The file of a saved request that exists, and its JSON object as written. */
  private requestObject(path: unknown): { parts: string[]; file: string; object: Record<string, unknown> } {
    const parts = splitPath(path, 'request');
    const file = this.requestFile(parts);
    if (file === undefined || kindOf(file) !== 'file') throw new RunnerFileNotFound(`No saved request "${parts.join('/')}".`);
    const saved = this.parseRequestFile(readNoFollow(file), parts.join('/'));
    const object = JSON.parse(readNoFollow(file)) as Record<string, unknown>;
    return { parts, file, object: { ...object, examples: saved.examples ?? [] } };
  }

  private writeRequestObject(file: string, path: string, object: Record<string, unknown>): SavedRequest {
    const examples = object.examples as RunnerExample[];
    const { examples: _drop, ...rest } = object;
    const content = examples.length > 0 ? { ...rest, examples } : rest;
    const text = `${JSON.stringify(content, null, 2)}\n`;
    if (Buffer.byteLength(text) > MAX_FILE_BYTES) throw new RunnerSendError('The request file would be more than 4 MB. Remove an example first.');
    writeFileAtomic(file, text);
    return this.parseRequestFile(readNoFollow(file), path);
  }

  /** Keeps a response with a saved request as an example (T17.E3); one with the same name is replaced in its place. */
  saveExample(path: unknown, input: unknown, now: Date = new Date()): RunnerExampleSaved {
    if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new RunnerSendError('Send { "name": "…", "status": 200, "statusText"?: "…", "headers"?: [ … ], "body": "…" }.');
    const raw = input as Record<string, unknown>;
    for (const key of Object.keys(raw)) if (!['name', 'status', 'statusText', 'headers', 'body'].includes(key)) throw new RunnerSendError(`"${key}" is not part of an example.`);
    const headers = Array.isArray(raw.headers) ? (raw.headers as unknown[]) : [];
    const leftOut = [...new Set(headers.flatMap((header) => (typeof header === 'object' && header !== null && typeof (header as { name?: unknown }).name === 'string' && SENSITIVE_HEADER.test((header as { name: string }).name) ? [(header as { name: string }).name] : [])))];
    const parsed = ExampleSchema.safeParse({
      name: raw.name,
      status: raw.status,
      statusText: raw.statusText ?? '',
      headers: headers.filter((header) => !(typeof header === 'object' && header !== null && typeof (header as { name?: unknown }).name === 'string' && SENSITIVE_HEADER.test((header as { name: string }).name))),
      body: raw.body,
      savedAt: now.toISOString(),
    });
    if (!parsed.success) throw new RunnerSendError(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'example'}: ${issue.message}`).join('; '));
    const { parts, file, object } = this.requestObject(path);
    const examples = [...(object.examples as RunnerExample[])];
    const at = examples.findIndex((example) => example.name === parsed.data.name);
    if (at >= 0) examples[at] = parsed.data;
    else if (examples.length >= MAX_EXAMPLES) throw new RunnerSendError(`A request keeps at most ${String(MAX_EXAMPLES)} examples. Remove one first.`);
    else examples.push(parsed.data);
    return { saved: this.writeRequestObject(file, parts.join('/'), { ...object, examples }), leftOut };
  }

  /** Removes an example from a saved request. */
  deleteExample(path: unknown, name: string | null): SavedRequest {
    const { parts, file, object } = this.requestObject(path);
    const examples = object.examples as RunnerExample[];
    if (name === null || !examples.some((example) => example.name === name)) throw new RunnerFileNotFound(`No example "${name ?? ''}" on "${parts.join('/')}".`);
    return this.writeRequestObject(file, parts.join('/'), { ...object, examples: examples.filter((example) => example.name !== name) });
  }

  deleteRequest(path: unknown): void {
    const parts = splitPath(path, 'request');
    const file = this.requestFile(parts);
    if (file === undefined || kindOf(file) !== 'file') throw new RunnerFileNotFound(`No saved request "${parts.join('/')}".`);
    rmSync(file);
  }

  /** Makes a collection or folder (and the folders above it). */
  createFolder(path: unknown): RunnerFolder {
    const parts = splitPath(path, 'folder');
    const existing = this.folderAt(this.requestsRoot, parts, false, `The ${REQUESTS_DIR} folder`);
    if (existing !== undefined) throw new RunnerFileConflict(`"${parts.join('/')}" already exists.`);
    this.folderAt(this.requestsRoot, parts, true, `The ${REQUESTS_DIR} folder`);
    return { path: parts.join('/'), name: parts.at(-1) ?? '', folders: [], requests: [] };
  }

  /** Deletes a collection or folder. One that holds anything is deleted only with `confirm`. */
  deleteFolder(path: unknown, confirm: boolean): void {
    const parts = splitPath(path, 'folder');
    const folder = this.folderAt(this.requestsRoot, parts, false, `The ${REQUESTS_DIR} folder`);
    if (folder === undefined) throw new RunnerFileNotFound(`No folder "${parts.join('/')}".`);
    if (!confirm && readdirSync(folder).length > 0) throw new RunnerFileConflict(`"${parts.join('/')}" is not empty. Send again with ?confirm=true to delete it and everything in it.`, true);
    rmSync(folder, { recursive: true }); // rm removes links, never what they point to
  }

  /** Renames or moves a saved request or a folder. Nothing is overwritten, and a folder cannot go inside itself. */
  move(input: unknown): { path: string; kind: 'request' | 'folder' } {
    const { from, to } = (typeof input === 'object' && input !== null ? input : {}) as { from?: unknown; to?: unknown };
    if (typeof from !== 'string' || typeof to !== 'string') throw new RunnerSendError('Send { "from": "Collection/Name", "to": "Collection/New name" }.');
    const fromParts = from.split('/');
    const file = fromParts.length >= 2 ? this.requestFile(splitPath(from, 'request')) : undefined;
    if (file !== undefined && kindOf(file) === 'file') {
      const toParts = splitPath(to, 'request');
      const folder = this.folderAt(this.requestsRoot, toParts.slice(0, -1), true, `The ${REQUESTS_DIR} folder`) ?? '';
      const target = join(folder, `${toParts.at(-1) ?? ''}.json`);
      if (kindOf(target) !== 'none') throw new RunnerFileConflict(`"${toParts.join('/')}" already exists.`);
      renameSync(file, target);
      this.keepOrder(join(file, '..'), folder, fromParts.at(-1) ?? '', toParts.at(-1) ?? '');
      return { path: toParts.join('/'), kind: 'request' };
    }
    const sourceParts = splitPath(from, 'folder');
    const source = this.folderAt(this.requestsRoot, sourceParts, false, `The ${REQUESTS_DIR} folder`);
    if (source === undefined) throw new RunnerFileNotFound(`No saved request or folder "${from}".`);
    const toParts = splitPath(to, 'folder');
    if (toParts.length >= sourceParts.length && sourceParts.every((part, index) => toParts[index] === part)) throw new RunnerSendError('A folder cannot be moved inside itself.');
    const parent = this.folderAt(this.requestsRoot, toParts.slice(0, -1), true, `The ${REQUESTS_DIR} folder`) ?? '';
    const target = join(parent, toParts.at(-1) ?? '');
    if (kindOf(target) !== 'none') throw new RunnerFileConflict(`"${toParts.join('/')}" already exists.`);
    renameSync(source, target);
    this.keepOrder(join(source, '..'), parent, sourceParts.at(-1) ?? '', toParts.at(-1) ?? '');
    return { path: toParts.join('/'), kind: 'folder' };
  }

  /** After a move: a rename in place keeps its spot, and an entry that leaves a folder leaves its order. */
  private keepOrder(fromFolder: string, toFolder: string, fromName: string, toName: string): void {
    if (fromFolder === toFolder) updateOrder(fromFolder, (order) => order.map((name) => (name === fromName ? toName : name)));
    else updateOrder(fromFolder, (order) => order.filter((name) => name !== fromName));
  }

  /**
   * Sets the order of what a collection or folder holds (`folder` "" for the collections themselves). Names it
   * doesn't hold are dropped; what it holds but `order` leaves out lists after, by name.
   */
  setOrder(input: unknown): { folder: string; order: string[] } {
    const { folder, order } = (typeof input === 'object' && input !== null ? input : {}) as { folder?: unknown; order?: unknown };
    if (typeof folder !== 'string' || !Array.isArray(order) || order.some((name) => typeof name !== 'string')) throw new RunnerSendError('Send { "folder": "Collection/Folder", "order": ["First", "Second"] }.');
    if (order.length > MAX_ENTRIES) throw new RunnerSendError(`An order lists at most ${String(MAX_ENTRIES)} names.`);
    const parts = folder === '' ? [] : splitPath(folder, 'folder');
    const dir = this.folderAt(this.requestsRoot, parts, false, `The ${REQUESTS_DIR} folder`);
    if (dir === undefined) throw new RunnerFileNotFound(`No folder "${folder}".`);
    const held = new Set<string>();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      if (entry.isDirectory()) held.add(entry.name);
      else if (entry.isFile() && entry.name.endsWith('.json') && parts.length > 0) held.add(entry.name.slice(0, -'.json'.length));
    }
    const kept = [...new Set(order as string[])].filter((name) => held.has(name));
    writeFolderOrder(dir, kept);
    return { folder: parts.join('/'), order: kept };
  }

  /** A collection's or folder's own variables, auth and headers (`.folder.json`). */
  folderSettings(path: unknown): RunnerFolderSettings {
    const parts = splitPath(path, 'folder');
    const dir = this.folderAt(this.requestsRoot, parts, false, `The ${REQUESTS_DIR} folder`);
    if (dir === undefined) throw new RunnerFileNotFound(`No folder "${parts.join('/')}".`);
    return { path: parts.join('/'), ...folderSettingsAt(dir) };
  }

  /** Replaces a collection's or folder's variables, auth and headers, keeping its order. */
  writeFolderSettings(input: unknown): RunnerFolderSettings {
    const raw = (typeof input === 'object' && input !== null && !Array.isArray(input) ? input : {}) as Record<string, unknown>;
    for (const key of Object.keys(raw)) if (!['path', 'variables', 'auth', 'headers'].includes(key)) throw new RunnerSendError(`"${key}" is not part of a folder's settings.`);
    if (typeof raw.path !== 'string') throw new RunnerSendError('Send { "path": "Collection/Folder", "variables": [ { "name": "…", "value": "…" } ], "auth"?: { … } }.');
    const parts = splitPath(raw.path, 'folder');
    const dir = this.folderAt(this.requestsRoot, parts, false, `The ${REQUESTS_DIR} folder`);
    if (dir === undefined) throw new RunnerFileNotFound(`No folder "${parts.join('/')}".`);
    const variables = FolderVariablesSchema.safeParse(raw.variables ?? []);
    if (!variables.success) throw new RunnerSendError(`"variables" is a list of at most ${String(MAX_VARIABLES)} { "name", "value" }, each value at most 10000 characters.`);
    const seen = new Set<string>();
    for (const variable of variables.data) {
      if (!isVariableName(variable.name)) throw new RunnerSendError(`"${variable.name}" is not a variable name: use letters, digits, _ . and -, at most 100.`);
      if (seen.has(variable.name)) throw new RunnerSendError(`The variable "${variable.name}" is listed twice.`);
      seen.add(variable.name);
    }
    const auth = raw.auth === undefined || raw.auth === null ? undefined : FolderAuthSchema.safeParse(raw.auth);
    if (auth !== undefined && !auth.success) throw new RunnerSendError('"auth" is { "kind": "bearer", "token" }, { "kind": "basic", "username", "password" } or { "kind": "apikey", "name", "place": "header" | "query", "value" }.');
    const headers = FolderHeadersSchema.safeParse(raw.headers ?? []);
    if (!headers.success) throw new RunnerSendError(`"headers" is a list of at most ${String(MAX_FOLDER_HEADERS)} { "name", "value" }, each name a header name and each value at most 10000 characters.`);
    const headerNames = new Set<string>();
    for (const header of headers.data) {
      const key = header.name.toLowerCase();
      if (headerNames.has(key)) throw new RunnerSendError(`The header "${header.name}" is listed twice.`);
      headerNames.add(key);
    }
    const settings = readFolderFile(dir);
    if (headers.data.length === 0) delete settings.headers;
    else settings.headers = headers.data;
    if (variables.data.length === 0) delete settings.variables;
    else settings.variables = variables.data;
    if (auth === undefined) delete settings.auth;
    else settings.auth = auth.data;
    const file = join(dir, FOLDER_FILE);
    if (Object.keys(settings).length === 0) {
      if (kindOf(file) === 'file') rmSync(file);
    } else {
      if (kindOf(file) !== 'none' && kindOf(file) !== 'file') throw new RunnerFileConflict(`${FOLDER_FILE} is not a file.`);
      writeFileAtomic(file, `${JSON.stringify(settings, null, 2)}\n`);
    }
    return { path: parts.join('/'), ...folderSettingsAt(dir) };
  }

  /**
   * What a saved request or folder gets from the folders around it, from its collection inwards: variables and headers
   * merged (inner over outer) and the nearest auth. A request path leaves out its own name; a folder counts itself.
   */
  inherited(path: string, kind: 'request' | 'folder'): RunnerInherited {
    const parts = splitPath(path, kind);
    const chain = kind === 'request' ? parts.slice(0, -1) : parts;
    const result: RunnerInherited = { variables: {} };
    const headers = new Map<string, { name: string; value: string; from: string }>();
    let dir = this.requestsRoot;
    for (const [index, part] of chain.entries()) {
      dir = join(dir, part);
      if (kindOf(dir) !== 'dir') break;
      const settings = folderSettingsAt(dir);
      const from = chain.slice(0, index + 1).join('/');
      for (const variable of settings.variables) result.variables[variable.name] = variable.value;
      if (settings.auth !== undefined) {
        result.auth = settings.auth;
        result.authFrom = from;
      }
      for (const header of settings.headers ?? []) {
        const key = header.name.toLowerCase();
        headers.delete(key);
        headers.set(key, { ...header, from });
      }
    }
    if (headers.size > 0) result.headers = [...headers.values()];
    return result;
  }

  /** The first free name beside an entry: `Name copy`, then `Name copy 2`, `Name copy 3` and so on. */
  private copyName(parent: string, name: string, suffix: string): string {
    for (let index = 1; index <= 1000; index += 1) {
      const candidate = `${name} copy${index === 1 ? '' : ` ${String(index)}`}`;
      if (candidate.length > 120) throw new RunnerSendError(`"${name}" is too long to copy beside itself.`);
      if (kindOf(join(parent, `${candidate}${suffix}`)) === 'none') return candidate;
    }
    throw new RunnerFileConflict(`There are too many copies of "${name}" already.`);
  }

  /** Copies a folder's saved requests and folders into a new folder. Links and anything else are left out. */
  private copyFolder(source: string, target: string, depth: number, count: { entries: number }): void {
    mkdirSync(target, { mode: 0o755 });
    if (depth > MAX_DEPTH) return;
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      if (count.entries >= MAX_ENTRIES) throw new RunnerSendError(`A copy holds at most ${String(MAX_ENTRIES)} entries.`);
      const from = join(source, entry.name);
      const kind = kindOf(from);
      if (kind === 'dir' && !entry.name.startsWith('.')) {
        count.entries += 1;
        this.copyFolder(from, join(target, entry.name), depth + 1, count);
      } else if (kind === 'file' && entry.name.endsWith('.json') && (!entry.name.startsWith('.') || entry.name === FOLDER_FILE)) {
        count.entries += 1;
        writeFileAtomic(join(target, entry.name), readNoFollow(from));
      }
    }
  }

  /** In a folder with an order, a copy goes right after its original. */
  private placeAfter(folder: string, original: string, copy: string): void {
    updateOrder(folder, (order) => {
      const index = order.indexOf(original);
      return index === -1 ? order : [...order.slice(0, index + 1), copy, ...order.slice(index + 1)];
    });
  }

  /** Copies a saved request or a folder beside itself as `Name copy` (then `Name copy 2`, …). Nothing is overwritten. */
  duplicate(input: unknown): { path: string; kind: 'request' | 'folder' } {
    const { from } = (typeof input === 'object' && input !== null ? input : {}) as { from?: unknown };
    if (typeof from !== 'string') throw new RunnerSendError('Send { "from": "Collection/Name" }.');
    const fromParts = from.split('/');
    const file = fromParts.length >= 2 ? this.requestFile(splitPath(from, 'request')) : undefined;
    if (file !== undefined && kindOf(file) === 'file') {
      const parent = join(file, '..');
      const name = this.copyName(parent, fromParts.at(-1) ?? '', '.json');
      writeFileAtomic(join(parent, `${name}.json`), readNoFollow(file));
      this.placeAfter(parent, fromParts.at(-1) ?? '', name);
      return { path: [...fromParts.slice(0, -1), name].join('/'), kind: 'request' };
    }
    const parts = splitPath(from, 'folder');
    const source = this.folderAt(this.requestsRoot, parts, false, `The ${REQUESTS_DIR} folder`);
    if (source === undefined) throw new RunnerFileNotFound(`No saved request or folder "${from}".`);
    const parent = join(source, '..');
    const name = this.copyName(parent, parts.at(-1) ?? '', '');
    const target = join(parent, name);
    try {
      this.copyFolder(source, target, parts.length, { entries: 0 });
    } catch (error) {
      rmSync(target, { recursive: true, force: true });
      throw error;
    }
    this.placeAfter(parent, parts.at(-1) ?? '', name);
    return { path: [...parts.slice(0, -1), name].join('/'), kind: 'folder' };
  }

  // ---- environments

  /** Where secret values are kept: the Mac keychain or `.data/secrets.json`. */
  get secretsIn(): SecretsIn {
    return this.envSecrets.where;
  }

  /** The secret values of an environment. A keychain that cannot be read is a request error that says so. */
  private storedSecrets(name: string): Record<string, string> {
    try {
      return this.envSecrets.get(name) ?? {};
    } catch (error) {
      throw error instanceof KeychainError ? new RunnerSendError(error.message) : error;
    }
  }

  private localEnvironment(): RunnerEnvironment {
    const variables: RunnerVariable[] = [{ name: 'baseUrl', value: this.options.baseUrl() }];
    for (const name of Object.keys(this.localTokens())) variables.push({ name, secret: true, hasValue: true });
    return { name: LOCAL_ENVIRONMENT, builtIn: true, variables };
  }

  // ---- the token after login (T17.E1)

  /**
   * The `token` (and `refreshToken`) the last sign-in a send made to this backend gave, kept for the `Local`
   * environment where environment secrets are kept (the keychain or `.data/secrets.json`), never in the project.
   * A keychain that cannot be read gives none, so the environments still list.
   */
  localTokens(): Partial<Record<(typeof LOCAL_TOKEN_NAMES)[number], string>> {
    let stored: Record<string, string>;
    try {
      stored = this.envSecrets.get(LOCAL_ENVIRONMENT) ?? {};
    } catch {
      return {};
    }
    const tokens: Partial<Record<(typeof LOCAL_TOKEN_NAMES)[number], string>> = {};
    for (const name of LOCAL_TOKEN_NAMES) {
      const value = stored[name];
      if (typeof value === 'string' && value !== '') tokens[name] = value;
    }
    return tokens;
  }

  /** Keeps a sign-in's tokens for `Local`, or forgets them with `undefined`. A keychain that fails throws `RunnerSendError`. */
  setLocalTokens(tokens: { token: string; refreshToken?: string } | undefined): void {
    try {
      if (tokens === undefined) this.envSecrets.delete(LOCAL_ENVIRONMENT);
      else this.envSecrets.set(LOCAL_ENVIRONMENT, { token: tokens.token, ...(tokens.refreshToken === undefined ? {} : { refreshToken: tokens.refreshToken }) });
    } catch (error) {
      throw error instanceof KeychainError ? new RunnerSendError(error.message) : error;
    }
  }

  private readEnvironmentFile(name: string): RunnerEnvironment {
    const file = join(this.environmentsRoot, `${name}.json`);
    let json: unknown;
    try {
      json = JSON.parse(readNoFollow(file));
    } catch (error) {
      throw new RunnerSendError(error instanceof RunnerSendError ? error.message : `environments/${name}.json is not valid JSON.`);
    }
    const parsed = EnvironmentFileSchema.safeParse(json);
    if (!parsed.success) throw new RunnerSendError(`environments/${name}.json: ${parsed.error.issues.map((issue) => `${issue.path.join('.') || 'file'}: ${issue.message}`).join('; ')}`);
    const stored = this.storedSecrets(name);
    return {
      name,
      variables: parsed.data.variables.map((variable): RunnerVariable => ('secret' in variable ? { name: variable.name, secret: true, hasValue: typeof stored[variable.name] === 'string' } : { name: variable.name, value: variable.value })),
      ...(parsed.data.headers === undefined || parsed.data.headers.length === 0 ? {} : { headers: parsed.data.headers }),
      ...(parsed.data.auth === undefined ? {} : { auth: parsed.data.auth }),
    };
  }

  /** The headers and auth an environment gives every request sent with it; none for `Local` or one that can't be read. */
  environmentDefaults(name: string): Pick<RunnerInherited, 'headers' | 'auth'> {
    if (name === LOCAL_ENVIRONMENT) return {};
    try {
      checkName(name, 'environment');
      if (kindOf(join(this.environmentsRoot, `${name}.json`)) !== 'file') return {};
      const environment = this.readEnvironmentFile(name);
      return {
        ...(environment.headers === undefined ? {} : { headers: environment.headers.map((header) => ({ ...header, from: `environment ${name}` })) }),
        ...(environment.auth === undefined ? {} : { auth: environment.auth }),
      };
    } catch {
      return {};
    }
  }

  /**
   * Sets the headers and auth an environment gives every request sent with it (`{ "headers": [...], "auth": {...} }`),
   * keeping its variables. A request's own headers and auth, and its folders', come first.
   */
  setEnvironmentDefaults(name: string, input: unknown): RunnerEnvironment {
    checkName(name, 'environment');
    if (name.toLowerCase() === LOCAL_ENVIRONMENT.toLowerCase()) throw new RunnerSendError(`"${LOCAL_ENVIRONMENT}" is built in: duplicate it to give its requests headers or auth.`);
    const file = join(this.environmentsRoot, `${name}.json`);
    if (kindOf(this.environmentsRoot) !== 'dir' || kindOf(file) !== 'file') throw new RunnerFileNotFound(`No environment "${name}".`);
    const raw = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : undefined;
    if (raw === undefined || Object.keys(raw).some((key) => key !== 'headers' && key !== 'auth')) throw new RunnerSendError('Send { "headers": [ { "name": "…", "value": "…" } ], "auth": { "kind": "bearer", "token": "{{token}}" } }.');
    const headers = FolderHeadersSchema.safeParse(raw.headers ?? []);
    if (!headers.success) throw new RunnerSendError(`Invalid headers: ${headers.error.issues.map((issue) => `${issue.path.join('.') || 'headers'}: ${issue.message}`).join('; ')}`);
    const seen = new Set<string>();
    for (const header of headers.data) {
      const key = header.name.toLowerCase();
      if (seen.has(key)) throw new RunnerSendError(`The header ${header.name} is listed twice.`);
      seen.add(key);
    }
    const auth = raw.auth === undefined || raw.auth === null ? undefined : FolderAuthSchema.safeParse(raw.auth);
    if (auth !== undefined && !auth.success) throw new RunnerSendError(`Invalid auth: ${auth.error.issues.map((issue) => `${issue.path.join('.') || 'auth'}: ${issue.message}`).join('; ')}`);
    const current: unknown = JSON.parse(readNoFollow(file));
    const parsed = EnvironmentFileSchema.safeParse(current);
    if (!parsed.success) throw new RunnerSendError(`environments/${name}.json can't be read: fix it first.`);
    const next = {
      variables: parsed.data.variables,
      ...(headers.data.length === 0 ? {} : { headers: headers.data }),
      ...(auth === undefined ? {} : { auth: auth.data }),
    };
    writeFileAtomic(file, `${JSON.stringify(next, null, 2)}\n`);
    return this.withOverrides(this.readEnvironmentFile(name));
  }

  /** Every environment, `Local` first, then the files by name. Secret values are left out. */
  environments(): { environments: RunnerEnvironment[]; problems: { name: string; message: string }[]; secretsIn: SecretsIn } {
    const list: RunnerEnvironment[] = [this.withOverrides(this.localEnvironment())];
    const problems: { name: string; message: string }[] = [];
    const root = this.folderAt(this.environmentsRoot, [], false, `The ${ENVIRONMENTS_DIR} folder`);
    if (root !== undefined) {
      const names = readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('.'))
        .map((entry) => entry.name.slice(0, -'.json'.length))
        .filter((name) => name.toLowerCase() !== LOCAL_ENVIRONMENT.toLowerCase())
        .sort(collator.compare);
      for (const name of names) {
        try {
          list.push(this.withOverrides(this.readEnvironmentFile(name)));
        } catch (error) {
          problems.push({ name, message: error instanceof Error ? error.message : 'Could not be read.' });
        }
      }
    }
    return { environments: list, problems, secretsIn: this.envSecrets.where };
  }

  /** The values of an environment, secrets included, for sending. Undefined when there is no such environment. */
  values(name: string): Record<string, string> | undefined {
    if (name === LOCAL_ENVIRONMENT) return { baseUrl: this.overridesOf(LOCAL_ENVIRONMENT).baseUrl ?? this.options.baseUrl(), ...this.localTokens() };
    try {
      checkName(name, 'environment');
    } catch {
      return undefined;
    }
    if (kindOf(join(this.environmentsRoot, `${name}.json`)) !== 'file') return undefined;
    const environment = this.readEnvironmentFile(name);
    const stored = this.storedSecrets(name);
    const overrides = this.overridesOf(name);
    const values: Record<string, string> = {};
    for (const variable of environment.variables) {
      const value = variable.secret === true ? stored[variable.name] : (overrides[variable.name] ?? variable.value);
      if (typeof value === 'string') values[variable.name] = value;
    }
    return values;
  }

  // ---- local overrides (T17.E1): values on this machine only, kept in .data, never in the project

  private readOverrides(): Record<string, Record<string, string>> {
    if (kindOf(this.overridesPath) !== 'file') return {};
    try {
      const parsed: unknown = JSON.parse(readNoFollow(this.overridesPath));
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
      const all: Record<string, Record<string, string>> = {};
      for (const [environment, values] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof values !== 'object' || values === null || Array.isArray(values)) continue;
        const kept: Record<string, string> = {};
        for (const [name, value] of Object.entries(values as Record<string, unknown>)) if (typeof value === 'string' && isVariableName(name)) kept[name] = value;
        all[environment] = kept;
      }
      return all;
    } catch {
      return {};
    }
  }

  /** The values set on this machine over an environment's own. */
  overridesOf(name: string): Record<string, string> {
    return this.readOverrides()[name] ?? {};
  }

  /** An environment as answered: each plain variable with the value set on this machine, if any, as `override`. */
  private withOverrides(environment: RunnerEnvironment): RunnerEnvironment {
    const overrides = this.overridesOf(environment.name);
    if (Object.keys(overrides).length === 0) return environment;
    return {
      ...environment,
      variables: environment.variables.map((variable) => {
        const override = variable.secret === true ? undefined : overrides[variable.name];
        return override === undefined ? variable : { ...variable, override };
      }),
    };
  }

  /**
   * Replaces the values this machine sets over an environment's plain variables (`{ "overrides": { "baseUrl": "…" } }`).
   * A secret is already kept on this machine, so it takes none; an empty value removes the override.
   */
  setOverrides(name: string, input: unknown): RunnerEnvironment {
    const environment = name === LOCAL_ENVIRONMENT ? this.localEnvironment() : undefined;
    let target = environment;
    if (target === undefined) {
      checkName(name, 'environment');
      if (kindOf(this.environmentsRoot) !== 'dir' || kindOf(join(this.environmentsRoot, `${name}.json`)) !== 'file') throw new RunnerFileNotFound(`No environment "${name}".`);
      target = this.readEnvironmentFile(name);
    }
    const raw = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as { overrides?: unknown }).overrides : undefined;
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new RunnerSendError('Send { "overrides": { "name": "value" } }.');
    const kept: Record<string, string> = {};
    for (const [variable, value] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof value !== 'string' || value.length > 64 * 1024) throw new RunnerSendError(`The value for "${variable}" is text of at most 64 KB.`);
      const known = target.variables.find((item) => item.name === variable);
      if (known === undefined) throw new RunnerSendError(`${name} has no variable "${variable}".`);
      if (known.secret === true) throw new RunnerSendError(`"${variable}" is a secret, already kept only on this machine.`);
      if (value !== '') kept[variable] = value;
    }
    const all = this.readOverrides();
    if (Object.keys(kept).length === 0) delete all[name];
    else all[name] = kept;
    this.writeOverrides(all);
    return this.withOverrides(target);
  }

  private writeOverrides(all: Record<string, Record<string, string>>): void {
    if (Object.keys(all).length === 0) {
      if (kindOf(this.overridesPath) === 'file') rmSync(this.overridesPath);
      return;
    }
    mkdirSync(this.options.dataDir, { recursive: true });
    writeFileAtomic(this.overridesPath, `${JSON.stringify(all, null, 2)}\n`);
  }

  /** Creates or replaces an environment. A secret's value goes to the keychain or `.data/secrets.json`; one sent without a value keeps its value. */
  writeEnvironment(name: string, input: unknown): { environment: RunnerEnvironment; created: boolean } {
    checkName(name, 'environment');
    if (name.toLowerCase() === LOCAL_ENVIRONMENT.toLowerCase()) throw new RunnerSendError(`"${LOCAL_ENVIRONMENT}" is built in: its baseUrl is this backend's address.`);
    const variables = (typeof input === 'object' && input !== null ? (input as Partial<RunnerEnvironmentInput>).variables : undefined) as unknown;
    if (!Array.isArray(variables)) throw new RunnerSendError('Send { "variables": [ { "name": "baseUrl", "value": "…" } ] }.');
    if (variables.length > MAX_VARIABLES) throw new RunnerSendError(`An environment has at most ${String(MAX_VARIABLES)} variables.`);
    const seen = new Set<string>();
    const fileVariables: ({ name: string; value: string } | { name: string; secret: true })[] = [];
    const secretValues: Record<string, string | undefined> = {};
    variables.forEach((raw: unknown, index) => {
      if (typeof raw !== 'object' || raw === null) throw new RunnerSendError(`variables.${String(index)} is an object.`);
      const variable = raw as Record<string, unknown>;
      const name = variable.name;
      if (typeof name !== 'string' || !isVariableName(name)) throw new RunnerSendError(`variables.${String(index)}.name is letters, digits, _ . and - (at most 100).`);
      if (seen.has(name)) throw new RunnerSendError(`The variable "${name}" is listed twice.`);
      seen.add(name);
      if (variable.value !== undefined && (typeof variable.value !== 'string' || variable.value.length > 64 * 1024)) throw new RunnerSendError(`The value of "${name}" is text of at most 64 KB.`);
      if (variable.secret === true) {
        fileVariables.push({ name, secret: true });
        secretValues[name] = variable.value as string | undefined;
      } else {
        if (variable.secret !== undefined && variable.secret !== false) throw new RunnerSendError(`variables.${String(index)}.secret is true or false.`);
        fileVariables.push({ name, value: (variable.value as string | undefined) ?? '' });
      }
    });
    const root = this.folderAt(this.environmentsRoot, [], true, `The ${ENVIRONMENTS_DIR} folder`) ?? '';
    const file = join(root, `${name}.json`);
    const kind = kindOf(file);
    if (kind !== 'none' && kind !== 'file') throw new RunnerFileConflict(`environments/${name}.json is a folder or a link.`);
    // The headers and auth it gives its requests stay as they are: they have their own route.
    const kept = ((): ReturnType<typeof EnvironmentFileSchema.safeParse> | undefined => {
      if (kind !== 'file') return undefined;
      try {
        return EnvironmentFileSchema.safeParse(JSON.parse(readNoFollow(file)));
      } catch {
        return undefined;
      }
    })();
    const extras = kept?.success === true ? { ...(kept.data.headers === undefined ? {} : { headers: kept.data.headers }), ...(kept.data.auth === undefined ? {} : { auth: kept.data.auth }) } : {};
    writeFileAtomic(file, `${JSON.stringify({ variables: fileVariables, ...extras }, null, 2)}\n`);
    const before = this.storedSecrets(name);
    const after: Record<string, string> = {};
    for (const [variable, value] of Object.entries(secretValues)) {
      const kept = value ?? before[variable];
      if (kept !== undefined) after[variable] = kept;
    }
    try {
      this.envSecrets.set(name, after);
    } catch (error) {
      throw error instanceof KeychainError ? new RunnerSendError(error.message) : error;
    }
    return { environment: this.withOverrides(this.readEnvironmentFile(name)), created: kind === 'none' };
  }

  deleteEnvironment(name: string): void {
    checkName(name, 'environment');
    if (name.toLowerCase() === LOCAL_ENVIRONMENT.toLowerCase()) throw new RunnerSendError(`"${LOCAL_ENVIRONMENT}" is built in and cannot be deleted.`);
    const file = join(this.environmentsRoot, `${name}.json`);
    if (kindOf(this.environmentsRoot) !== 'dir' || kindOf(file) !== 'file') throw new RunnerFileNotFound(`No environment "${name}".`);
    rmSync(file);
    const overrides = this.readOverrides();
    if (overrides[name] !== undefined) {
      delete overrides[name];
      this.writeOverrides(overrides);
    }
    try {
      this.envSecrets.delete(name);
    } catch (error) {
      throw error instanceof KeychainError ? new RunnerSendError(error.message) : error;
    }
  }

  // ---- history

  history(): RunnerHistoryEntry[] {
    if (kindOf(this.historyPath) !== 'file') return [];
    try {
      const parsed: unknown = JSON.parse(readNoFollow(this.historyPath));
      return Array.isArray(parsed) ? (parsed as RunnerHistoryEntry[]).slice(0, MAX_HISTORY) : [];
    } catch {
      return [];
    }
  }

  /** Adds a sent request at the top and keeps the newest 200. */
  record(entry: RunnerHistoryEntry): void {
    const list = [entry, ...this.history()].slice(0, MAX_HISTORY);
    writeFileAtomic(this.historyPath, `${JSON.stringify(list)}\n`);
  }

  clearHistory(): void {
    if (kindOf(this.historyPath) === 'file') rmSync(this.historyPath);
  }
}
