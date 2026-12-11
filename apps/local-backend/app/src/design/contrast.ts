/** WCAG relative luminance for an opaque #rrggbb sRGB colour. */
export function relativeLuminance(hex: string): number {
  if (!/^#[\da-f]{6}$/i.test(hex)) {
    throw new Error('Expected an opaque six-digit hex colour');
  }
  const linear = (offset: number): number => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

/** WCAG contrast ratio (1–21), independent of foreground/background order. */
export function contrastRatio(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** Paints an `rgba(r, g, b, a)` colour over an opaque #rrggbb backdrop; opaque hex passes through. */
export function composite(colour: string, backdrop: string): string {
  relativeLuminance(backdrop);
  if (/^#[\da-f]{6}$/i.test(colour)) return colour.toLowerCase();
  const match = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*(0|1|0?\.\d+)\s*\)$/.exec(colour);
  if (!match) throw new Error('Expected #rrggbb or rgba(r, g, b, a)');
  const alpha = Number(match[4]);
  const channels = [match[1], match[2], match[3]].map((value, index) => {
    const under = Number.parseInt(backdrop.slice(1 + index * 2, 3 + index * 2), 16);
    const mixed = Math.round(alpha * Number(value) + (1 - alpha) * under);
    return mixed.toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}
