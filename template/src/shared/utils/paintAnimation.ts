const HEX_COLOR = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/i;
const PAINTS = new Set(['fl', 'st']);
const FULL = 255;

/** Lottie writes a colour as four numbers from 0 to 1. */
function toLottieColor(color: string | undefined): number[] | undefined {
  const { red, green, blue } = HEX_COLOR.exec(color ?? '')?.groups ?? {};
  return red === undefined || green === undefined || blue === undefined
    ? undefined
    : [...[red, green, blue].map((part) => Number.parseInt(part, 16) / FULL), 1];
}

/**
 * A copy of a Lottie file in the colours of the theme. A fill (`fl`) or stroke (`st`) gets the
 * colour it is named after (`nm`), such as `primary`; any other name keeps the colour of the file.
 */
export function paintAnimation<TFile>(
  file: TFile,
  colors: Readonly<Record<string, string>>,
): TFile {
  const paint = (_key: string, value: unknown): unknown => {
    if (typeof value !== 'object' || value === null || !('ty' in value) || !('nm' in value)) {
      return value;
    }
    const color = PAINTS.has(String(value.ty))
      ? toLottieColor(colors[String(value.nm)])
      : undefined;
    return color === undefined ? value : { ...value, c: { a: 0, k: color } };
  };
  return JSON.parse(JSON.stringify(file, paint)) as TFile;
}
