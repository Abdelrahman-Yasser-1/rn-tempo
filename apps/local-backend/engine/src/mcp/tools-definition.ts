import { UNTRUSTED_DETAIL } from '../folder-trust.ts';
import { lstatSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import type { SnapshotInfo, SnapshotRestore } from '../shared/admin-api.ts';
import { safeImportUrl } from '../import/admin-import.ts';
import { fetchApiFile } from '../import/fetch-url.ts';
import { OutboundError } from '../outbound.ts';
import { BackendSchema, DefinitionError, EndpointSchema } from '../schema.ts';
import { admin, defineTool, ToolError, type McpTool, type RequestContext } from './define.ts';
import { checkAgentUrl } from './guard.ts';

/** Handler files an agent writes stay under this size. */
export const MAX_HANDLER_BYTES = 256 * 1024;

/** A plain handler file name, like `hello.js`: no folders, no `..`. */
export function handlerFileName(name: string): boolean {
  const at = name.lastIndexOf('.');
  if (at < 1) return false;
  const stem = name.slice(0, at);
  return ['js', 'mjs', 'cjs'].includes(name.slice(at + 1)) && stem.length <= 64 && /^[A-Za-z0-9_][A-Za-z0-9_-]*$/.test(stem);
}

type Endpoint = Record<string, unknown>;

/** Every endpoint type, in the order of the schema. */
const ENDPOINT_TYPES: readonly string[] = EndpointSchema.options.map((option) => String(option.shape.type.value));

/** The shape check of one endpoint, as the schema of backend.json has it. Returns the problems, or none. */
function endpointProblems(endpoint: unknown): string[] {
  const result = EndpointSchema.safeParse(endpoint);
  return result.success ? [] : result.error.issues.slice(0, 20).map((issue) => `${issue.path.join('.') || '(endpoint)'}: ${issue.message}`);
}

/** The top-level fields whose value differs between two versions of an endpoint. */
function changedFields(before: Endpoint, after: Endpoint): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key])).sort();
}

const confirm = z.literal(true).describe('Must be true: this cannot be undone except by restoring the snapshot in the answer.');

/** An import file: the text itself, or an address the MCP server downloads after the SSRF check. */
const importInput = {
  text: z.string().min(1).max(5_000_000).optional().describe('The OpenAPI, Swagger, Postman or HAR file itself.'),
  name: z.string().min(1).max(200).optional().describe('The file name, such as openapi.yaml, so the format is known.'),
  url: z.string().min(1).max(2000).optional().describe("An address to download the file from. Only the backend's own address works unless the profile allows external HTTP."),
};

/** Reads the file for an import: the text as given, or downloaded here so the backend never fetches an agent's address. */
async function importBody(context: RequestContext, input: { text?: string | undefined; name?: string | undefined; url?: string | undefined }): Promise<{ text: string; name: string }> {
  if ((input.text === undefined) === (input.url === undefined)) throw new ToolError('Send the file as text, or a url, not both.');
  if (input.text !== undefined) return { text: input.text, name: input.name ?? 'agent upload' };
  try {
    const url = await checkAgentUrl(input.url ?? '', { ownOrigins: context.baseUrl === undefined ? [] : [context.baseUrl], allowExternal: context.permissions.scopes.has('external-http') });
    const own = context.baseUrl !== undefined && url.origin === new URL(context.baseUrl).origin;
    const got = await fetchApiFile(url.href, { allowPrivate: own });
    // The address (without its query) becomes the import's source, so sync_openapi can download it again.
    return { text: got.text, name: input.name ?? safeImportUrl(got.url) };
  } catch (error) {
    if (error instanceof OutboundError || error instanceof DefinitionError) throw new ToolError(error.message);
    throw error;
  }
}

/** The definition tools: endpoints, handlers, OpenAPI, snapshots and the schema docs (research §2.2, T17.G2). */
export const DEFINITION_TOOLS: readonly McpTool[] = [
  defineTool({
    name: 'get_endpoint',
    title: 'Read an endpoint',
    description: 'The full JSON of one endpoint, scenarios included, as backend.json has it. Use list_endpoints for the ids.',
    scope: 'read',
    input: { id: z.string().min(1).max(200).describe('The endpoint id.') },
    async run({ api }, { id }) {
      const endpoint = (await admin(api, 'GET', `/endpoints/${encodeURIComponent(id)}`)) as Endpoint;
      return { summary: `${String(endpoint.method ?? '')} ${String(endpoint.path ?? '')} (${String(endpoint.type ?? 'endpoint')}).`.trim(), data: endpoint };
    },
  }),
  defineTool({
    name: 'create_endpoint',
    title: 'Add an endpoint',
    description:
      'Adds one endpoint to backend.json. Call get_docs with topic "endpoints" and the endpoint type first for the fields. With dry_run the shape is only checked and nothing is saved.',
    scope: 'write',
    input: {
      endpoint: z.record(z.string(), z.unknown()).describe('The endpoint JSON, with a unique id, a type, a method and a path.'),
      dry_run: z.boolean().default(false).describe('Only check the shape; save nothing.'),
    },
    async run({ api }, { endpoint, dry_run: dryRun }) {
      const problems = endpointProblems(endpoint);
      if (dryRun) return { summary: problems.length === 0 ? 'The endpoint has a valid shape. Nothing was saved.' : 'The endpoint is not valid. Nothing was saved.', data: { valid: problems.length === 0, problems } };
      if (problems.length > 0) throw new ToolError(`The endpoint is not valid:\n${problems.join('\n')}`);
      const answer = await admin(api, 'POST', '/endpoints', endpoint);
      return { summary: `Added ${String(endpoint.id ?? 'the endpoint')}.`, data: answer };
    },
  }),
  defineTool({
    name: 'update_endpoint',
    title: 'Change an endpoint',
    description:
      'Changes fields of one endpoint: each field in changes replaces the old value, and null removes the field. The answer lists the fields that changed. With dry_run the result is only checked.',
    scope: 'write',
    input: {
      id: z.string().min(1).max(200).describe('The endpoint id.'),
      changes: z.record(z.string(), z.unknown()).describe('Top-level fields to set; null removes one.'),
      dry_run: z.boolean().default(false).describe('Only check the result; save nothing.'),
    },
    async run({ api }, { id, changes, dry_run: dryRun }) {
      const path = `/endpoints/${encodeURIComponent(id)}`;
      const before = (await admin(api, 'GET', path)) as Endpoint;
      const after: Endpoint = { ...before };
      for (const [key, value] of Object.entries(changes)) {
        if (value === null) delete after[key];
        else after[key] = value;
      }
      const changed = changedFields(before, after);
      const problems = endpointProblems(after);
      if (dryRun) return { summary: problems.length === 0 ? `Valid. ${String(changed.length)} field(s) would change. Nothing was saved.` : 'The result is not valid. Nothing was saved.', data: { valid: problems.length === 0, problems, changed, after } };
      if (problems.length > 0) throw new ToolError(`The changed endpoint is not valid:\n${problems.join('\n')}`);
      if (changed.length === 0) return { summary: 'Nothing to change.', data: { changed } };
      await admin(api, 'PUT', path, after);
      return { summary: `Changed ${changed.join(', ')} of ${id}.`, data: { changed, before: Object.fromEntries(changed.map((key) => [key, before[key] ?? null])) } };
    },
  }),
  defineTool({
    name: 'delete_endpoint',
    title: 'Delete an endpoint',
    description: 'Removes one endpoint from backend.json. Needs confirm: true. A snapshot is saved first; the answer names it.',
    scope: 'destructive',
    input: { id: z.string().min(1).max(200).describe('The endpoint id.'), confirm },
    async run({ api }, { id }) {
      await admin(api, 'DELETE', `/endpoints/${encodeURIComponent(id)}`);
      return { summary: `Deleted ${id}.` };
    },
  }),
  defineTool({
    name: 'reset_scenarios',
    title: 'Reset all scenarios',
    description: 'Every endpoint answers with its default again, after set_active_scenario switched some of them.',
    scope: 'write',
    batch: false,
    input: {},
    async run({ api }) {
      await admin(api, 'DELETE', '/scenarios');
      return { summary: 'Every endpoint answers with its default again.' };
    },
  }),
  defineTool({
    name: 'set_handler',
    title: 'Write a handler',
    description:
      'Writes the JavaScript of a handler file in the handlers folder. A handler exports `default async function (ctx)` and returns `{ status, body }`; it runs as trusted code in the backend. Point an endpoint of type "handler" at it with file "handlers/<name>". Set overwrite to replace a file that exists.',
    scope: 'handlers',
    input: {
      name: z.string().min(1).max(80).describe('A plain file name such as hello.js (letters, digits, dash, underscore).'),
      code: z.string().min(1).describe('The file content.'),
      overwrite: z.boolean().default(false).describe('Replace the file if it exists.'),
    },
    async run({ dir, api }, { name, code, overwrite }) {
      const trust = await admin(api, 'GET', '/trust') as { required: boolean; trusted: boolean };
      if (trust.required && !trust.trusted) throw new ToolError(UNTRUSTED_DETAIL);
      if (dir === undefined) throw new ToolError('This server has no backend folder to write handlers in.');
      if (!handlerFileName(name)) throw new ToolError('Use a plain name such as hello.js (letters, digits, dash, underscore).');
      if (Buffer.byteLength(code) > MAX_HANDLER_BYTES) throw new ToolError(`A handler can be at most ${String(MAX_HANDLER_BYTES / 1024)} KB.`);
      const folder = join(dir, 'handlers');
      const stat = lstatSync(folder, { throwIfNoEntry: false });
      if (stat === undefined) mkdirSync(folder);
      else if (stat.isSymbolicLink() || !stat.isDirectory()) throw new ToolError('The handlers folder is a link, so nothing was written there.');
      const target = join(folder, name);
      const existing = lstatSync(target, { throwIfNoEntry: false });
      if (existing !== undefined && (existing.isSymbolicLink() || !existing.isFile())) throw new ToolError(`handlers/${name} is not a plain file, so it was left alone.`);
      if (existing !== undefined && !overwrite) throw new ToolError(`handlers/${name} already exists. Set overwrite to replace it.`);
      // Written beside the target and renamed over it, so the backend never loads half a file.
      const temp = join(folder, `.${name}.${String(process.pid)}.tmp`);
      try {
        writeFileSync(temp, code, { flag: 'wx', mode: 0o600 });
        renameSync(temp, target);
      } catch (error) {
        rmSync(temp, { force: true });
        throw new ToolError(`The handler file could not be written (${(error as NodeJS.ErrnoException).code ?? 'error'}).`);
      }
      return { summary: `${existing === undefined ? 'Wrote' : 'Replaced'} handlers/${name}.`, data: { file: `handlers/${name}`, bytes: Buffer.byteLength(code) } };
    },
  }),
  defineTool({
    name: 'export_openapi',
    title: 'Export OpenAPI',
    description: 'An OpenAPI 3.1 document of the backend as it is now, built from its endpoints and collections.',
    scope: 'read',
    input: {},
    async run({ api }) {
      const doc = (await admin(api, 'GET', '/openapi')) as { paths?: Record<string, unknown> };
      return { summary: `OpenAPI with ${String(Object.keys(doc.paths ?? {}).length)} path(s).`, data: doc };
    },
  }),
  defineTool({
    name: 'preview_openapi_import',
    title: 'Preview an import',
    description:
      'What importing an OpenAPI, Swagger, Postman or HAR file would add, change and remove. Nothing is saved. Pass the answer\'s hash as expect_hash to import_openapi.',
    scope: 'read',
    input: importInput,
    async run(context, input) {
      const body = await importBody(context, input);
      const preview = (await admin(context.api, 'POST', '/import/preview', body)) as { total?: unknown; format?: unknown };
      return { summary: `${String(preview.total ?? 0)} endpoint(s) in this ${String(preview.format ?? 'file')}.`, data: preview };
    },
  }),
  defineTool({
    name: 'import_openapi',
    title: 'Import a file',
    description:
      'Imports an OpenAPI, Swagger, Postman or HAR file into backend.json: new endpoints are added, and the choices say what to do with changed and removed ones (take-new, keep-mine or merge). Preview first and pass its hash as expect_hash.',
    scope: 'write',
    input: {
      ...importInput,
      expect_hash: z.string().max(200).optional().describe('The hash from preview_openapi_import; the import stops if the file changed since.'),
      choices: z
        .object({
          add: z.record(z.string(), z.boolean()).optional(),
          remove: z.record(z.string(), z.boolean()).optional(),
          change: z.record(z.string(), z.enum(['take-new', 'keep-mine', 'merge'])).optional(),
        })
        .optional()
        .describe('Per endpoint id: add (true or false), remove (true or false) and change (take-new, keep-mine or merge).'),
    },
    async run(context, { expect_hash: expectHash, choices, ...input }) {
      const body = await importBody(context, input);
      const result = (await admin(context.api, 'POST', '/import/apply', { ...body, ...(expectHash === undefined ? {} : { expectHash }), ...(choices === undefined ? {} : { choices }) })) as { applied?: unknown };
      return { summary: 'Imported.', data: result };
    },
  }),
  defineTool({
    name: 'sync_openapi',
    title: 'Sync an imported file',
    description:
      "Downloads an API file this backend imported from an address again and compares it with backend.json. With dry_run (the default) nothing is saved and the answer lists what would be added, changed and removed, with a hash. Run again with dry_run: false, that hash as expect_hash and any choices to apply it. Endpoints people edited keep their version unless a choice says take-new.",
    scope: 'write',
    input: {
      source: z.string().min(1).max(2000).optional().describe('The address of the import to sync. Defaults to the newest import that came from an address.'),
      dry_run: z.boolean().default(true).describe('True (the default) only compares. False applies the sync.'),
      expect_hash: z.string().max(200).optional().describe('The hash from the dry run; the sync stops if the file changed since.'),
      choices: z
        .object({
          add: z.record(z.string(), z.boolean()).optional(),
          remove: z.record(z.string(), z.boolean()).optional(),
          change: z.record(z.string(), z.enum(['take-new', 'keep-mine', 'merge'])).optional(),
        })
        .optional()
        .describe('Per endpoint id: add (true or false), remove (true or false) and change (take-new, keep-mine or merge).'),
    },
    async run(context, { source, dry_run: dryRun, expect_hash: expectHash, choices }) {
      const definition = (await admin(context.api, 'GET', '/definition')) as { imports?: { source: string; importedAt: string }[] };
      const fromAddress = (definition.imports ?? []).filter((record) => /^https?:\/\//i.test(record.source));
      if (fromAddress.length === 0) throw new ToolError('Nothing to sync: this backend has no import that came from an address. Use import_openapi with the file.');
      const record = source === undefined ? fromAddress[fromAddress.length - 1] : fromAddress.find((entry) => entry.source === source);
      if (record === undefined) throw new ToolError(`No import came from ${source ?? ''}. These can be synced: ${fromAddress.map((entry) => entry.source).join(', ')}.`);
      const body = await importBody(context, { url: record.source });
      if (dryRun) {
        const preview = (await admin(context.api, 'POST', '/import/preview', body)) as { hash?: unknown; diff?: { added?: unknown[]; changed?: unknown[]; removed?: unknown[] } };
        const count = (list: unknown[] | undefined): number => list?.length ?? 0;
        const diff = preview.diff;
        return {
          summary: `${record.source}: ${String(count(diff?.added))} to add, ${String(count(diff?.changed))} changed, ${String(count(diff?.removed))} gone from the file. Nothing saved.`,
          data: { source: record.source, lastImported: record.importedAt, ...preview },
        };
      }
      const result = (await admin(context.api, 'POST', '/import/apply', { ...body, ...(expectHash === undefined ? {} : { expectHash }), ...(choices === undefined ? {} : { choices }) })) as { applied?: unknown };
      return { summary: `Synced ${record.source}.`, data: result };
    },
  }),
  defineTool({
    name: 'list_snapshots',
    title: 'List snapshots',
    description: 'The saved snapshots of the backend, newest first: the ones people named and the automatic ones saved before agent changes and restores.',
    scope: 'read',
    input: {},
    async run({ api }) {
      const { snapshots } = (await admin(api, 'GET', '/snapshots')) as { snapshots: SnapshotInfo[] };
      return { summary: `${String(snapshots.length)} snapshot(s).`, data: snapshots };
    },
  }),
  defineTool({
    name: 'create_snapshot',
    title: 'Save a snapshot',
    description: 'Saves the definition, data and files under a name, to come back to with restore_snapshot.',
    scope: 'write',
    batch: false,
    input: { name: z.string().min(1).max(100).describe('A name people will recognise.') },
    async run({ api }, { name }) {
      const saved = (await admin(api, 'POST', '/snapshots', { name })) as SnapshotInfo;
      return { summary: `Saved snapshot "${saved.name}".`, data: saved };
    },
  }),
  defineTool({
    name: 'restore_snapshot',
    title: 'Restore a snapshot',
    description: 'Puts the definition, data and files back as a snapshot saved them. Needs confirm: true. The backend saves an automatic snapshot first; the answer names it.',
    scope: 'destructive',
    batch: false,
    input: { id: z.string().min(1).max(200).describe('The snapshot id from list_snapshots.'), confirm },
    async run({ api }, { id }) {
      const result = (await admin(api, 'POST', `/snapshots/${encodeURIComponent(id)}/restore`)) as SnapshotRestore;
      return { summary: `Restored "${result.restored.name}".`, data: result, undo: result.before.id };
    },
  }),
  defineTool({
    name: 'get_docs',
    title: 'Read the schema docs',
    description:
      'The JSON Schema of a part of backend.json, to write valid JSON. With no topic: the list of topics and endpoint types. For topic "endpoints", give endpoint_type for that type\'s fields.',
    scope: 'read',
    input: {
      topic: z.string().max(100).optional().describe('A top-level field of backend.json, such as endpoints, collections or auth.'),
      endpoint_type: z.string().max(40).optional().describe('With topic "endpoints": the endpoint type.'),
    },
    async run(_context, { topic, endpoint_type: endpointType }) {
      const shape = BackendSchema.shape as Record<string, z.ZodType>;
      if (topic === undefined) return { summary: 'Topics of backend.json.', data: { topics: Object.keys(shape).filter((key) => key !== '$schema'), endpointTypes: ENDPOINT_TYPES } };
      if (topic === 'endpoints') {
        if (endpointType === undefined) return { summary: 'Pick an endpoint type.', data: { endpointTypes: ENDPOINT_TYPES } };
        const option = EndpointSchema.options.find((candidate) => String(candidate.shape.type.value) === endpointType);
        if (option === undefined) throw new ToolError(`There is no endpoint type "${endpointType}". Types: ${ENDPOINT_TYPES.join(', ')}.`);
        return { summary: `Fields of a ${endpointType} endpoint.`, data: z.toJSONSchema(option, { io: 'input', unrepresentable: 'any' }) };
      }
      const part = shape[topic];
      if (part === undefined || topic === '$schema') throw new ToolError(`backend.json has no "${topic}". Call get_docs with no topic for the list.`);
      return { summary: `The "${topic}" part of backend.json.`, data: z.toJSONSchema(part, { io: 'input', unrepresentable: 'any' }) };
    },
  }),
];
