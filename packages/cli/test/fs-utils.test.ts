import { describe, expect, it } from 'vitest';

import { assertInsideProject, globToRegExp, isIgnoredPath } from '../src/lib/fs-utils.ts';

describe('globToRegExp', () => {
  it('matches a directory and everything below for dir/**', () => {
    const re = globToRegExp('src/services/security/pinning/**');
    expect(re.test('src/services/security/pinning')).toBe(true);
    expect(re.test('src/services/security/pinning/a/b.ts')).toBe(true);
    expect(re.test('src/services/security/pinning2/a.ts')).toBe(false);
  });

  it('supports ** between segments, single * and braces', () => {
    expect(globToRegExp('src/**/*.stories.tsx').test('src/shared/components/Button/Button.stories.tsx')).toBe(true);
    expect(globToRegExp('src/**/*.stories.tsx').test('src/Button.stories.tsx')).toBe(true);
    expect(globToRegExp('src/locales/*/forms.json').test('src/locales/en/forms.json')).toBe(true);
    expect(globToRegExp('src/locales/*/forms.json').test('src/locales/en/x/forms.json')).toBe(false);
    expect(globToRegExp('e2e/flows/items-*.yaml').test('e2e/flows/items-list.yaml')).toBe(true);
    expect(globToRegExp('a.{ts,tsx}').test('a.tsx')).toBe(true);
  });

  it('escapes regex metacharacters in literals', () => {
    expect(globToRegExp('.claude/**').test('.claude/settings.json')).toBe(true);
    expect(globToRegExp('CLAUDE.md').test('CLAUDEXmd')).toBe(false);
  });
});

describe('assertInsideProject', () => {
  it.each(['/etc/passwd', '../x', '..\\x', 'a/../../x', 'C:\\x', 'C:/x', '\\\\server\\share', '//server/share', ''])(
    'rejects %j',
    (value) => {
      expect(() => assertInsideProject(value, 'glob')).toThrow(/inside the project/);
    },
  );

  it.each(['src/x', 'src/a/../b', 'e2e/flows/items-*.yaml', '.claude/**'])('accepts %j', (value) => {
    expect(() => assertInsideProject(value, 'glob')).not.toThrow();
  });
});

describe('isIgnoredPath', () => {
  it('skips session logs and the icon sources and generated components, not the rest of src/assets', () => {
    expect(isIgnoredPath('.ai/sessions/a.json')).toBe(true);
    expect(isIgnoredPath('src/assets/icons/home.svg')).toBe(true);
    expect(isIgnoredPath('src/assets/generated/icons/Home.tsx')).toBe(true);
    expect(isIgnoredPath('src/assets/generated/icons.registry.ts')).toBe(false);
    expect(isIgnoredPath('src/assets/icons.keep.ts')).toBe(false);
  });

  it('skips the installed Ruby gems, whose code can hold any word', () => {
    expect(isIgnoredPath('vendor/bundle/ruby/3.4.0/gems/demo/lib/demo.rb')).toBe(true);
    expect(isIgnoredPath('vendor/engine/a.ts')).toBe(false);
  });
});
