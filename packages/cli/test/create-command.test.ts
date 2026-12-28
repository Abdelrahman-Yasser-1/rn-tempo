import { multiselect, note, select } from '@clack/prompts';
import { runCommand } from 'citty';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import create from '../src/commands/create.ts';
import { createProject, type CreateOptions } from '../src/lib/create.ts';
import { defaultFeatures, loadManifests } from '../src/lib/manifest.ts';
import { TEMPLATE_DIR } from './helpers.ts';

// A person who accepts every default: each prompt answers with what it preselected.
vi.mock('@clack/prompts', async (original) => ({
  ...(await original<typeof import('@clack/prompts')>()),
  intro: vi.fn(),
  note: vi.fn(),
  outro: vi.fn(),
  text: vi.fn(async ({ defaultValue }: { defaultValue?: string }) => defaultValue),
  confirm: vi.fn(async () => false),
  multiselect: vi.fn(async ({ initialValues }: { initialValues?: unknown[] }) => initialValues),
  select: vi.fn(async ({ options }: { options: { value: unknown }[] }) => options[0]?.value),
}));
vi.mock('../src/lib/create.ts', async (original) => ({ ...(await original<object>()), createProject: vi.fn() }));

describe('@rn-tempo/create-app module options', () => {
  const stdin = Object.getOwnPropertyDescriptor(process.stdin, 'isTTY');

  beforeEach(() => {
    vi.mocked(createProject).mockReset().mockResolvedValue({ notes: [], autoAdded: [] } as never);
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    if (stdin) Object.defineProperty(process.stdin, 'isTTY', stdin);
    else Reflect.deleteProperty(process.stdin, 'isTTY');
  });

  /** The modules the command hands to `createProject`. */
  async function selected(isTTY: boolean, ...rawArgs: string[]): Promise<readonly string[]> {
    Object.defineProperty(process.stdin, 'isTTY', { value: isTTY, configurable: true });
    await runCommand(create, { rawArgs: ['MyApp', ...rawArgs] });
    const { features } = vi.mocked(createProject).mock.calls[0]![0] as CreateOptions;
    const manifests = await loadManifests(TEMPLATE_DIR);
    return typeof features === 'function' ? features(manifests) : features;
  }

  it.each([
    ['with prompts', true],
    ['without prompts', false],
  ])('--without drops the named modules from the defaults %s', async (_label, isTTY) => {
    const expected = defaultFeatures(await loadManifests(TEMPLATE_DIR)).filter((name) => name !== 'samples' && name !== 'ai-cursor');
    expect([...(await selected(isTTY, '--without', 'samples, ai-cursor'))].sort()).toEqual([...expected].sort());
    // Environments, modules and AI tools.
    expect(vi.mocked(multiselect).mock.calls.length > 0).toBe(isTTY);
  });

  it('--features replaces the defaults', async () => {
    expect(await selected(false, '--features', 'samples, maps')).toEqual(['samples', 'maps']);
  });

  it.each([[['--features', 'none']], [['--features=']]])('%j creates a project without optional modules', async (rawArgs) => {
    expect(await selected(false, ...rawArgs)).toEqual([]);
  });

  const chosen = async (isTTY: boolean, ...rawArgs: string[]) => {
    await selected(isTTY, ...rawArgs);
    const { backend, cms } = vi.mocked(createProject).mock.calls[0]![0] as CreateOptions;
    return { backend, cms };
  };

  it('AC-B-13: --cms chooses where the team writes content', async () => {
    expect(await chosen(false, '--with-backend', '--cms', 'strapi')).toEqual({ backend: true, cms: 'strapi' });
  });

  it('with prompts, --cms strapi brings the server, and only a project with a server is asked', async () => {
    expect(await chosen(true, '--cms', 'strapi')).toEqual({ backend: true, cms: 'strapi' });
    expect(select).not.toHaveBeenCalled();
    vi.mocked(createProject).mockClear();
    expect(await chosen(true)).toEqual({ backend: false, cms: undefined });
    expect(select).not.toHaveBeenCalled();
    vi.mocked(createProject).mockClear();
    expect(await chosen(true, '--with-backend')).toEqual({ backend: true, cms: 'builtin' });
  });

  /** The commands under "Next steps", without the remarks. */
  async function nextSteps(...rawArgs: string[]): Promise<string[]> {
    await selected(false, ...rawArgs);
    const [text] = vi.mocked(note).mock.lastCall!;
    return text!.split('\n').map((line) => line.replace(/\s+#.*/, ''));
  }

  it('the next steps start the backend, then the app', async () => {
    expect(await nextSteps()).toEqual(['cd MyApp', 'yarn backend', 'yarn ios:dev']);
    expect(await nextSteps('--envs', 'qa,prod')).toContain('yarn ios:qa');
  });

  it('the next steps start the server when there is one', async () => {
    const server = ['yarn server setup', 'yarn server db:local', 'yarn server seed', 'yarn server dev'];
    expect(await nextSteps('--with-backend')).toEqual(['cd MyApp', ...server, 'yarn ios:dev']);
    const install = ['yarn install', 'yarn server install', 'yarn format', 'yarn pods'];
    expect(await nextSteps('--with-backend', '--skip-install')).toEqual(['cd MyApp', ...install, ...server, 'yarn ios:dev']);
  });

  it('the next steps start Strapi in Docker', async () => {
    const docker = '(cd server && docker compose --profile dev up --build)';
    expect(await nextSteps('--with-backend', '--cms', 'strapi')).toEqual(['cd MyApp', 'yarn server setup', docker, 'yarn ios:dev']);
  });

  it.each([
    ['--cms strapi needs --with-backend', false, ['--cms', 'strapi']],
    ['--cms strapi needs --with-backend', true, ['--cms', 'strapi', '--no-with-backend']],
    ['Unknown --cms "wordpress"', false, ['--with-backend', '--cms', 'wordpress']],
  ])('stops with "%s" before anything is created', async (message, isTTY, rawArgs) => {
    Object.defineProperty(process.stdin, 'isTTY', { value: isTTY, configurable: true });
    await runCommand(create, { rawArgs: ['MyApp', ...rawArgs] });
    expect(process.exitCode).toBe(1);
    process.exitCode = undefined;
    expect(vi.mocked(process.stdout.write).mock.calls.join('')).toContain(message);
    expect(createProject).not.toHaveBeenCalled();
  });
});
