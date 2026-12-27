/**
 * Where the text of an input starts. Left alone, iOS follows the language of the phone and Android
 * the first letter that was typed, so in Arabic an English name stood at the left and a price at the
 * right.
 */
export function inputAlignment(isRtl: boolean): Readonly<{ textAlign?: 'right' }> {
  return isRtl ? { textAlign: 'right' } : {};
}
