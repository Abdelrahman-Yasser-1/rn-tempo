import { multiselect } from '@clack/prompts';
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
}));
vi.mock('../src/lib/create.ts', async (original) => ({ ...(await original<object>()), createProject: vi.fn() }));

describe('create-tempo-app module options', () => {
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
});
