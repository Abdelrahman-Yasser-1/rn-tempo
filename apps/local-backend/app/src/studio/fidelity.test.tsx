import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { makeApi, renderWithApi, STOPPED } from '../test/fakeApi';
import { Workbench } from './Workbench';
import { initialProjectState } from './projectStore';

const source = resolve(import.meta.dirname, '..');
describe('Studio fidelity regressions', () => {
  it('AC-1 keeps literal CSS colours exclusively in design token files', () => {
    // No exceptions: selectors containing IDs are not colour declarations.
    const files = readdirSync(source, { recursive: true, encoding: 'utf8' }).filter(
      (file) => file.endsWith('.css') && file !== 'design/tokens.css',
    );
    for (const file of files) {
      const css = readFileSync(resolve(source, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const declarations = [...css.matchAll(/[^{}]+\{([^{}]*)\}/g)]
        .map((match) => match[1])
        .join('\n');
      expect(declarations, file).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(/i);
    }
    const legacy = readFileSync(resolve(source, 'styles.css'), 'utf8');
    expect(legacy).not.toContain('prefers-color-scheme');
    const aliases = Object.fromEntries(
      [...legacy.matchAll(/--([\w-]+):\s*var\(--md-([\w-]+)\)/g)].map(
        (match) => [match[1] ?? '', match[2] ?? ''] as const,
      ),
    );
    expect(aliases).toMatchObject({
      bg: 'bg',
      panel: 'panel',
      text: 'ink',
      muted: 'sub',
      border: 'line',
      accent: 'accent',
      'accent-text': 'on-accent',
      ok: 'green',
      bad: 'red',
      warn: 'amber',
      'code-bg': 'inset',
    });
  });
  it('AC-2 opens only the chosen section and offers Start when its backend is stopped', async () => {
    const api = makeApi();
    renderWithApi(
      <Workbench
        backend={STOPPED}
        project={{ ...initialProjectState(), tabs: ['data'], section: 'data' }}
        onSection={() => undefined}
        onClose={() => undefined}
        onReorder={() => undefined}
        onEnvironment={() => undefined}
        onOpen={() => undefined}
      />,
      api,
    );
    expect(screen.queryByRole('tablist', { name: 'Backend sections' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Start the backend' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(api.startBackend).toHaveBeenCalledWith(STOPPED.path, null);
  });
});
