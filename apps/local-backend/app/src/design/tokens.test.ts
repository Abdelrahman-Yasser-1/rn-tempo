import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { composite, contrastRatio, relativeLuminance } from './contrast';
import { type DesignTokens, darkTokens, lightTokens } from './tokens';

const css = readFileSync('src/design/tokens.css', 'utf8');
const design = JSON.parse(
  readFileSync('../../../specs/ws17-backend-app-v2/designs/5-night-yard-tokens.json', 'utf8'),
) as { color: { dark: Record<string, string>; light: Record<string, string> } };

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

/** Reads a design colour in the CSS syntax the token files use. */
function normalise(value: string): string {
  const rgba = /^rgba\((\d+),(\d+),(\d+),(\.\d+|\d)\)$/.exec(value.replace(/\s/g, ''));
  if (!rgba) return value.toLowerCase();
  return `rgba(${rgba[1] ?? ''}, ${rgba[2] ?? ''}, ${rgba[3] ?? ''}, ${String(Number(rgba[4]))})`;
}

const harborOnly = [
  'bg', 'inset', 'raised', 'border', 'sub', 'accent', 'wash', 'green', 'amber', 'red', 'shadow',
  'on-accent', 'sel', 'on-sel', 'track', 'sidebar', 'font', 'separator', 'separator-width',
  'focus-ring', 'focus-offset', 'method-get', 'method-delete', 'space-8', 'radius-4',
  'type-body-size', 'weight-600',
];

describe('T17.C12 Night Yard tokens', () => {
  it('AC-1: keeps CSS and JS values identical, dark by default and light on data-tone', () => {
    expect(blocks.map((block) => block.selector)).toEqual([':root', ":root[data-tone='light']"]);
    expect(blocks.map((block) => block.tokens)).toEqual([darkTokens, lightTokens]);
    expect(css).not.toContain('prefers-color-scheme');
    expect(css).toMatch(/:root \{\s*color-scheme: dark;/);
  });

  it('AC-1: gives both themes the same token names', () => {
    expect(Object.keys(lightTokens).sort()).toEqual(Object.keys(darkTokens).sort());
  });

  it('AC-2: takes every dark colour from the design file unchanged, except faint, raised for AA text (UX-21)', () => {
    for (const [name, value] of Object.entries(design.color.dark)) {
      if (name === 'faint') continue;
      expect(darkTokens[name as keyof DesignTokens], name).toBe(normalise(value));
    }
  });

  it('AC-2: takes the light mapping from the design file, with amber darkened to pass AA on the page', () => {
    for (const [name, value] of Object.entries(design.color.light)) {
      if (name === 'live' || name === 'faint') continue;
      expect(lightTokens[name as keyof DesignTokens], name).toBe(normalise(value));
    }
    expect(design.color.light.live).toBe('#A86200');
    expect(lightTokens.live).toBe('#a05d00');
  });

  it('AC-3: deletes the Harbor-only tokens', () => {
    for (const tokens of [darkTokens, lightTokens]) {
      for (const name of harborOnly) expect(tokens).not.toHaveProperty(name);
    }
    expect(css).not.toMatch(/Harbor|4-signal\b/);
  });

  for (const [theme, tokens] of [
    ['dark', darkTokens],
    ['light', lightTokens],
  ] as const) {
    const tint = (name: keyof DesignTokens) => composite(tokens[name], tokens.panel);
    const pairs: (readonly [keyof DesignTokens, string, string, number])[] = [
      ...(['ink', 'panel', 'elev', 'elev2', 'input'] as const).map(
        (surface) => ['chalk', surface, tokens[surface], 4.5] as const,
      ),
      ...(['ink', 'panel', 'elev'] as const).map(
        (surface) => ['dim', surface, tokens[surface], 4.5] as const,
      ),
      ['live', 'ink', tokens.ink, 4.5],
      ['on-live', 'live', tokens.live, 4.5],
      ...(['live', 'machine', 'healthy', 'failed', 'mock'] as const).flatMap((status) => [
        [status, 'panel', tokens.panel, 4.5] as const,
        [status, `${status}-dim on panel`, tint(`${status}-dim`), 4.5] as const,
      ]),
      // Faint is text too (hit counts, list counts): AA on the lightest dark surface (UX-21).
      ...(['ink', 'panel', 'elev', 'elev2'] as const).map(
        (surface) => ['faint', surface, tokens[surface], 4.5] as const,
      ),
      ['control-border', 'ink', tokens.ink, 3],
      ['control-border', 'panel', tokens.panel, 3],
    ];
    for (const [foreground, label, background, minimum] of pairs) {
      it(`AC-4: ${theme} ${foreground} on ${label} meets ${String(minimum)}:1`, () => {
        const ratio = contrastRatio(tokens[foreground], background);
        expect(
          ratio,
          `${theme} ${foreground} on ${label}: ${ratio.toFixed(4)}:1`,
        ).toBeGreaterThanOrEqual(minimum);
      });
    }
  }
});

describe('WCAG contrast', () => {
  it('AC-4: computes reference luminances, including both sRGB transfer branches', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBe(1);
    expect(relativeLuminance('#ff0000')).toBeCloseTo(0.2126, 6);
    expect(relativeLuminance('#0a0a0a')).toBeCloseTo(0.00303527, 8);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2158605, 7);
  });

  it('AC-4: returns 21 for black/white, 1 for equal colours and is symmetric', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#ffffff', '#000000')).toBe(21);
    expect(contrastRatio('#2d5f8e', '#2d5f8e')).toBe(1);
    expect(contrastRatio('#ff0000', '#ffffff')).toBeCloseTo(3.9985, 4);
  });

  it('AC-4: rejects unsupported or malformed colours instead of returning a false pass', () => {
    for (const value of ['red', '#fff', '#ffffff00', '#gg0000', '000000']) {
      expect(() => relativeLuminance(value)).toThrow('Expected an opaque six-digit hex colour');
    }
  });

  it('AC-4: paints a translucent tint over its backdrop before measuring it', () => {
    expect(composite('#AbCdEf', '#000000')).toBe('#abcdef');
    expect(composite('rgba(255, 255, 255, 0.5)', '#000000')).toBe('#808080');
    expect(() => composite('hsl(0 0% 0%)', '#000000')).toThrow(
      'Expected #rrggbb or rgba(r, g, b, a)',
    );
    expect(() => composite('rgba(0, 0, 0, 0.5)', 'black')).toThrow(
      'Expected an opaque six-digit hex colour',
    );
  });
});
