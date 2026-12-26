import { randomBytes } from 'node:crypto';

import { imageSize } from 'image-size';

import { Problem } from '../../shared/problem.ts';

const TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
} as const;
type Extension = keyof typeof TYPES;

const isExtension = (text: string | undefined): text is Extension =>
  text !== undefined && Object.hasOwn(TYPES, text);

/** A phone stores an upright photo on its side. From this number on, width and height are swapped. */
const FIRST_ON_ITS_SIDE = 5;

/** What the bytes are, whatever the sender calls them. */
function inspect(bytes: Uint8Array): { extension: Extension; width: number; height: number } {
  try {
    const { type, width, height, orientation = 1 } = imageSize(bytes);
    if (isExtension(type) && width > 0 && height > 0) {
      return orientation >= FIRST_ON_ITS_SIDE
        ? { extension: type, width: height, height: width }
        : { extension: type, width, height };
    }
  } catch {
    // Not a picture, or a broken one.
  }
  throw new Problem(400, 'The request is not valid', {
    errors: [{ path: 'data', message: 'Use a PNG, JPEG, WebP or GIF picture' }],
  });
}

/** Reads a picture from base64, and gives it a name that nobody can guess. */
export function readPicture(base64: string) {
  const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
  const { extension, width, height } = inspect(bytes);
  const name = `${randomBytes(16).toString('hex')}.${extension}`;
  return { bytes, name, type: TYPES[extension], width, height };
}
