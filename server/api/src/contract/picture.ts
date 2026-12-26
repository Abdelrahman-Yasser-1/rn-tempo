import { z } from 'zod';

/** Five megabytes, which are a third more in base64. */
const MAX_BASE64 = Math.ceil((5 * 1024 * 1024) / 3) * 4;

/** Room for the picture and the JSON around it. */
export const PICTURE_BODY_LIMIT = '7mb';

export const pictureData = z
  .string()
  .min(1)
  .max(MAX_BASE64)
  .meta({ description: 'The bytes in base64' });
