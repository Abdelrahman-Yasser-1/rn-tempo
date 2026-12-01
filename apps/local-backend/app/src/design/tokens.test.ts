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

describe('T17.C7 Harbor tokens', () => {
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

  it('AC-1: exposes the approved Harbor palette and selection materials', () => {
    const shared = {
      track: 'color-mix(in srgb, var(--md-ink) 9%, transparent)',
      'on-sel': '#ffffff',
      font: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif",
      mono: "ui-monospace, 'SF Mono', Menlo, monospace",
      'type-large-title-size': '26px',
      'type-title-size': '17px',
      'type-headline-size': '14px',
      'type-body-size': '13px',
    };
    expect(lightTokens).toMatchObject({
      ...shared,
      bg: '#f2f5f8',
      panel: '#f9fbfc',
      inset: '#edf1f5',
      raised: '#ffffff',
      line: '#d8e0e8',
      border: '#8593a3',
      ink: '#1b2733',
      sub: '#526070',
      accent: '#2d5f8e',
      'on-accent': '#ffffff',
      wash: '#e2ebf4',
      sel: '#2d5f8e',
      sidebar: 'rgba(232, 238, 245, 0.72)',
      green: '#2b7049',
      amber: '#8a5e0b',
      red: '#b03a2e',
    });
    expect(darkTokens).toMatchObject({
      ...shared,
      bg: '#151b22',
      panel: '#1b232c',
      inset: '#18202a',
      raised: '#222c37',
      line: '#2f3a46',
      border: '#6a7888',
      ink: '#e2e8ee',
      sub: '#9caab8',
      accent: '#8eb8e2',
      'on-accent': '#12202e',
      wash: '#23344a',
      sel: '#2f5f8e',
      sidebar: 'rgba(28, 40, 56, 0.62)',
      green: '#7fcb9c',
      amber: '#e3b866',
      red: '#f0948a',
    });
    for (const tokens of [lightTokens, darkTokens]) {
      expect(tokens).not.toHaveProperty('blue');
      expect(tokens).not.toHaveProperty('purple');
      for (const method of ['get', 'post', 'put', 'patch', 'other'] as const) {
        expect(tokens[`method-${method}`]).toBe(tokens.sub);
      }
      expect(tokens['method-delete']).toBe(tokens.red);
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
      ['accent', 'panel', 4.5],
      ['accent', 'wash', 4.5],
      ['on-sel', 'sel', 4.5],
      ['on-accent', 'accent', 4.5],
      ['border', 'panel', 3],
      ...(['green', 'amber', 'red'] as const).flatMap((status) =>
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
    expect(contrastRatio('#2d5f8e', '#2d5f8e')).toBe(1);
    expect(contrastRatio('#ff0000', '#ffffff')).toBeCloseTo(3.9985, 4);
  });

  it('AC-1: rejects unsupported or malformed colours instead of returning a false pass', () => {
    for (const value of ['red', '#fff', '#ffffff00', '#gg0000', '000000']) {
      expect(() => relativeLuminance(value)).toThrow('Expected an opaque six-digit hex colour');
    }
  });
});
