import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';

import type { FeatureName, TempoEnv, TempoJson } from '@rn-tempo/contracts';

import { addEnv, completeEnv, removeEnv, type EnvInput } from './env.ts';
import { CliError, errorMessage } from './errors.ts';
import { fetchTemplate } from './fetch-template.ts';
import { pathExists } from './fs-utils.ts';
import { runIcons } from './icons.ts';
import { loadManifests, planRemoval, resolveSelection, type ManifestMap } from './manifest.ts';
import { gitInit, gitInitialCommit, installPods, run, yarnInstall, yarnRun, type Runner } from './pm.ts';
import { removeFeatures, type PostRemoveStep } from './remove-feature.ts';
import { isValidAppName, isValidBundleId, kebabCase, renameProject, type AppIdentity } from './rename.ts';
import { addServer, SERVER_DIR, type Cms } from './server.ts';
import { readTempoJson, writeTempoJson } from './tempo-json.ts';
import { addCliDevDependency, rewriteWorkspaceLinks } from './workspace-links.ts';

/** The generated project's own AI file generator (the same script `tempo ai sync` runs). */
export const AI_SYNC_SCRIPT = 'scripts/ai-sync/sync.mjs';

const AI_FEATURE_TOOLS = { 'ai-claude': 'claude', 'ai-cursor': 'cursor', 'ai-copilot': 'copilot' } as const;

export type CreateOptions = {
  /** Directory to create (absolute). */
  dir: string;
  /** Used to resolve a relative `template` path. */
  cwd: string;
  name: string;
  displayName: string;
  bundleId: string;
  /** Envs to keep or add; the built-ins that are missing here are removed. */
  envs: readonly EnvInput[];
  /** Explicit list, or a resolver that receives the template's manifests (used by the prompts). */
  features: readonly FeatureName[] | ((manifests: ManifestMap) => Promise<readonly FeatureName[]>);
  logPrompts?: TempoJson['ai']['logPrompts'];
  template?: string;
  /** Add the server in `server/` (`--with-backend`). */
  backend?: boolean;
  /** Where the team writes content (`--cms`). Only with `backend`; `builtin` when missing. */
  cms?: Cms;
  cliVersion: string;
  git: boolean;
  install: boolean;
  json?: boolean;
  runner?: Runner;
  /** Called after each pipeline step with a short label. */
  onStep?: (label: string) => void;
  onWarn?: (message: string) => void;
};

export type CreateResult = {
  dir: string;
  app: TempoJson['app'];
  envs: TempoEnv[];
  features: FeatureName[];
  templateSource: string;
  autoAdded: FeatureName[];
  steps: string[];
  /** Why an optional step was skipped or failed, for example `ai sync`. */
  notes: string[];
  postRemove: PostRemoveStep[];
};

/** Default env display names and schemes for the built-in envs, derived from the app identity. */
export function defaultEnvIdentity(name: string, app: { name: string; displayName: string }): { displayName: string; scheme: string } {
  const full = completeEnv(
    { name, displayName: name === 'staging' ? `${app.displayName} Stg` : undefined },
    { name: app.name, displayName: app.displayName, bundleId: 'x.y' },
  );
  return { displayName: full.displayName, scheme: full.scheme };
}

export function identityOf(tempo: TempoJson): AppIdentity {
  return {
    name: tempo.app.name,
    displayName: tempo.app.displayName,
    bundleId: tempo.app.bundleId,
    envs: Object.fromEntries(tempo.envs.map((env) => [env.name, { displayName: env.displayName, scheme: env.scheme }])),
  };
}

/** Checks the inputs the prompts would validate, so `--yes` and flags fail the same way. */
export function validateCreateInput(input: { name: string; bundleId: string; envs: readonly EnvInput[] }): void {
  if (!isValidAppName(input.name)) {
    throw new CliError(`Invalid app name "${input.name}": use PascalCase letters and digits, e.g. MyApp`, { code: 'INVALID_NAME' });
  }
  if (!isValidBundleId(input.bundleId)) {
    throw new CliError(`Invalid bundle id "${input.bundleId}": use reverse-DNS in lowercase, e.g. com.example.myapp`, {
      code: 'INVALID_BUNDLE_ID',
    });
  }
  if (input.envs.length === 0) throw new CliError('Select at least one env', { code: 'INVALID_ENV' });
  const seen = new Set<string>();
  for (const env of input.envs) {
    if (seen.has(env.name)) throw new CliError(`Env "${env.name}" is listed twice`, { code: 'INVALID_ENV' });
    seen.add(env.name);
  }
}

/** Maps selected features to the `.tempo.json` ai block. */
export function aiToolsFor(features: readonly FeatureName[]): TempoJson['ai']['tools'] {
  return features.flatMap((feature) => (feature in AI_FEATURE_TOOLS ? [AI_FEATURE_TOOLS[feature as keyof typeof AI_FEATURE_TOOLS]] : []));
}

async function assertTargetFree(dir: string): Promise<void> {
  if (!(await pathExists(dir))) return;
  const entries = await readdir(dir);
  if (entries.length > 0) throw new CliError(`Directory ${dir} already exists and is not empty`, { code: 'TARGET_EXISTS' });
}

/**
 * The create pipeline: fetch, rename, remove unselected features, configure envs, write
 * `.tempo.json`, rewrite workspace links, then git init / install / pods / ai sync / format / first commit.
 */
export async function createProject(options: CreateOptions): Promise<CreateResult> {
  validateCreateInput(options);
  await assertTargetFree(options.dir);
  await mkdir(path.dirname(options.dir), { recursive: true });
  const fetched = await fetchTemplate({ template: options.template, cliVersion: options.cliVersion, dest: options.dir, cwd: options.cwd });
  return configureFetchedProject(options, fetched.source);
}

/** Shared by create and upgrade after fetching into an empty destination. */
export async function configureFetchedProject(options: CreateOptions, templateSource: string): Promise<CreateResult> {
  const steps: string[] = [];
  const notes: string[] = [];
  const step = (label: string) => {
    steps.push(label);
    options.onStep?.(label);
  };
  const runnerOptions = { json: options.json, runner: options.runner };

  step('fetch');

  // 2. rename (also rewrites the built-in env display names and schemes)
  const original = await readTempoJson(options.dir);
  const app = { name: options.name, displayName: options.displayName, bundleId: options.bundleId };
  const builtIns = original.envs.map((env) => {
    const chosen = options.envs.find((candidate) => candidate.name === env.name);
    const derived = defaultEnvIdentity(env.name, app);
    return { ...env, displayName: chosen?.displayName ?? derived.displayName, scheme: chosen?.scheme ?? derived.scheme };
  });
  const renamed: TempoJson = { ...original, app, envs: builtIns };
  await renameProject(options.dir, identityOf(original), identityOf(renamed));
  await writeTempoJson(options.dir, renamed);
  step('rename');

  // 3. features
  const manifests = await loadManifests(options.dir);
  const wanted = typeof options.features === 'function' ? await options.features(manifests) : options.features;
  const { features, added } = resolveSelection(manifests, wanted);
  const plan = planRemoval(
    manifests,
    original.features,
    original.features.filter((name) => !features.includes(name)),
  );
  const removal = await removeFeatures(options.dir, manifests, plan.remove, plan.keep);
  step('features');

  // 4. envs (only the difference to the template's dev/staging/prod)
  const envOptions = { ...runnerOptions, skipIcons: true, warn: options.onWarn };
  const removedEnvs = original.envs.filter((env) => !options.envs.some((candidate) => candidate.name === env.name));
  const addedEnvs = options.envs.filter((env) => !original.envs.some((candidate) => candidate.name === env.name));
  // removeEnv protects the last environment. Seed its replacement for an entirely custom matrix.
  if (removedEnvs.length === original.envs.length) {
    const first = addedEnvs.shift();
    if (first) await addEnv(options.dir, first, envOptions);
  }
  for (const env of removedEnvs) await removeEnv(options.dir, env.name, envOptions);
  for (const env of addedEnvs) await addEnv(options.dir, env, envOptions);
  if (removedEnvs.length || addedEnvs.length) await runIcons(options.dir, runnerOptions);
  step('envs');

  // 5. .tempo.json and workspace links
  const current = await readTempoJson(options.dir);
  const cms = options.cms ?? 'builtin';
  const finalJson: TempoJson = {
    ...current,
    createdWith: `@rn-tempo/create-app@${options.cliVersion}`,
    features,
    ai: { tools: aiToolsFor(features), logPrompts: options.logPrompts ?? 'full' },
    ...(options.backend ? { backend: true, cms } : {}),
  };
  await writeTempoJson(options.dir, finalJson);
  await rewriteWorkspaceLinks(options.dir);
  await addCliDevDependency(options.dir, options.cliVersion);
  step('metadata');

  if (options.backend) {
    await addServer({ dir: options.dir, templateSource, workflows: features.includes('ci-github'), cms });
    step('server');
  }

  // 6. git, install, pods, ai sync, format, first commit
  if (options.git) {
    await gitInit(options.dir, runnerOptions);
    step('git init');
  }
  if (options.install) {
    await yarnInstall(options.dir, runnerOptions);
    step('install');
    if (options.backend) {
      await yarnInstall(path.join(options.dir, SERVER_DIR), runnerOptions);
      step('server install');
    }
    if (await installPods(options.dir, runnerOptions)) step('pods');
    if (await syncAi(options, finalJson.ai.tools, notes)) step('ai sync');
    if (await formatProject(options, notes)) step('format');
  } else {
    notes.push('ai sync skipped: dependencies were not installed. Run `yarn tempo ai sync` after `yarn install`.');
  }
  if (options.git) {
    await gitInitialCommit(options.dir, `chore(repo): initialize from rn-tempo v${options.cliVersion}`, runnerOptions);
    step('git commit');
  }

  return {
    dir: options.dir,
    app,
    envs: finalJson.envs,
    features,
    templateSource,
    autoAdded: added,
    steps,
    notes,
    postRemove: removal.postRemove,
  };
}

/**
 * Formats the new project with its own Prettier. The template is formatted for the name TempoApp, so
 * a longer or shorter name moves line breaks and table columns, and `yarn verify` would fail.
 */
async function formatProject(options: CreateOptions, notes: string[]): Promise<boolean> {
  try {
    await yarnRun(options.dir, 'format', [], { json: options.json, runner: options.runner });
    return true;
  } catch (error) {
    const note = `format failed: ${errorMessage(error)}. Run \`yarn format\` in the project.`;
    notes.push(note);
    options.onWarn?.(note);
    return false;
  }
}

/**
 * Runs the new project's own ai sync so the tool files exist before the first commit. The script
 * reads the selected tools from `.tempo.json`. A missing script, no selected tools or a failing run
 * adds a note instead of failing the create. Returns whether it ran.
 */
async function syncAi(options: CreateOptions, tools: readonly string[], notes: string[]): Promise<boolean> {
  if (tools.length === 0) {
    notes.push('ai sync skipped: no AI tools selected.');
    return false;
  }
  if (!(await pathExists(path.join(options.dir, AI_SYNC_SCRIPT)))) {
    notes.push(`ai sync skipped: ${AI_SYNC_SCRIPT} not found in this template.`);
    return false;
  }
  try {
    await (options.runner ?? run)('node', [AI_SYNC_SCRIPT], { cwd: options.dir, json: options.json });
    return true;
  } catch (error) {
    const note = `ai sync failed: ${errorMessage(error)}. Run \`yarn tempo ai sync\` in the project.`;
    notes.push(note);
    options.onWarn?.(note);
    return false;
  }
}

/** Default bundle id for `--yes`: `com.example.<lowercase app name>`. */
export function defaultBundleId(name: string): string {
  return `com.example.${name.toLowerCase()}`;
}

/** Default display name for `--yes`: the PascalCase name split into words. */
export function defaultDisplayName(name: string): string {
  return kebabCase(name)
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
