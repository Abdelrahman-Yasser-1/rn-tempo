import { describe, expect, it } from 'vitest';

import { settingsScreens, splitModules } from './modules';

describe('splitModules', () => {
  it('gives each marked part its module, and leaves out the markers', () => {
    const code = [
      'const a = 1;',
      '// @tempo-feature:maps:start',
      'const b = 2;',
      '// @tempo-feature:maps:end',
      "import { c } from 'c'; // @tempo-feature:cms",
      'const d = 4;',
    ].join('\n');

    expect(splitModules(code)).toEqual([
      { module: null, lines: ['const a = 1;'] },
      { module: 'maps', lines: ['const b = 2;'] },
      { module: 'cms', lines: ["import { c } from 'c';"] },
      { module: null, lines: ['const d = 4;'] },
    ]);
  });

  it('says which marker is never closed', () => {
    expect(() => splitModules('// @tempo-feature:maps:start\nconst b = 2;')).toThrow(/maps/);
  });
});

describe('the settings screens on the first page', () => {
  it('are the ones of the template, with the modules that a reader can switch off', () => {
    const parts = settingsScreens();
    const lines = parts.flatMap((part) => part.lines);

    expect(parts.flatMap((part) => part.module ?? [])).toEqual([
      'app-icons',
      'app-lock',
      'notification-center',
      'help-center',
    ]);
    expect(lines[0]).toMatch(/^Language: /);
    expect(lines.join('\n')).not.toContain('@tempo-feature');
  });
});
