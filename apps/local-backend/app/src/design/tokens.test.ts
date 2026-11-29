import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { contrastRatio, relativeLuminance } from './contrast';
import { darkTokens, lightTokens } from './tokens';

const css = readFileSync('src/design/tokens.css', 'utf8');

function declarations(block: string): Record<string, string> {
  return Object.fromEntries(
    Array.from(
      block.matchAll(/--md-([\w-]+)\s*:\s*([^;]+);/g),
      ([, key, value]) => [key ?? '', value?.trim() ?? ''] as const,
    ),
  );
}

const blocks = Array.from(css.matchAll(/:root[^{}]*\{([^{}]*)\}/g), (match) => ({
  selector: match[0].slice(0, match[0].indexOf('{')).trim(),
  tokens: declarations(match[1] ?? ''),
}));

describe('T17.C1 Studio tokens', () => {
  it('AC-1: keeps CSS and JS values identical in light, system dark and explicit dark', () => {
    expect(blocks.map((block) => block.selector)).toEqual([
      ':root',
      ":root:not([data-tone='light'])",
      ":root[data-tone='dark']",
    ]);
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(blocks.map((block) => block.tokens)).toEqual([lightTokens, darkTokens, darkTokens]);
  });

  it('AC-1: provides every light token in both dark declarations', () => {
    const keys = Object.keys(blocks[0]?.tokens ?? {}).sort();
    expect(keys.length).toBeGreaterThan(0);
    for (const block of blocks.slice(1)) {
      expect(Object.keys(block.tokens).sort()).toEqual(keys);
    }
  });

  for (const [theme, tokens] of [
    ['light', lightTokens],
    ['dark', darkTokens],
  ] as const) {
    const pairs = [
      ['ink', 'bg', 4.5],
      ['ink', 'panel', 4.5],
      ['ink', 'inset', 4.5],
      ['sub', 'bg', 4.5],
      ['sub', 'panel', 4.5],
      ['accent', 'bg', 4.5],
      ['on-accent', 'accent', 4.5],
      ['border', 'bg', 3],
      ...(['green', 'amber', 'blue', 'purple', 'red'] as const).flatMap((status) =>
        (['bg', 'panel'] as const).map((surface) => [status, surface, 4.5] as const),
      ),
    ] as const;
    for (const [foreground, background, minimum] of pairs) {
      it(`AC-1: ${theme} ${foreground} on ${background} meets ${minimum}:1`, () => {
        const ratio = contrastRatio(tokens[foreground], tokens[background]);
        expect(
          ratio,
          `${theme} ${foreground} on ${background}: ${ratio.toFixed(4)}:1`,
        ).toBeGreaterThanOrEqual(minimum);
      });
    }
  }
});

describe('WCAG contrast', () => {
  it('AC-1: computes reference luminances, including both sRGB transfer branches', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBe(1);
    expect(relativeLuminance('#ff0000')).toBeCloseTo(0.2126, 6);
    expect(relativeLuminance('#0a0a0a')).toBeCloseTo(0.00303527, 8);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2158605, 7);
  });

  it('AC-1: returns 21 for black/white, 1 for equal colours and is symmetric', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#ffffff', '#000000')).toBe(21);
    expect(contrastRatio('#485e78', '#485e78')).toBe(1);
    expect(contrastRatio('#485e78', '#f8f8f5')).toBeCloseTo(6.2699, 4);
  });

  it('AC-1: rejects unsupported or malformed colours instead of returning a false pass', () => {
    for (const value of ['red', '#fff', '#ffffff00', '#gg0000', '000000']) {
      expect(() => relativeLuminance(value)).toThrow('Expected an opaque six-digit hex colour');
    }
  });
});
