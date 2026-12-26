import type { Request, Router } from 'express';

import type { AppDeps } from '../../app.ts';
import { Problem } from '../../shared/problem.ts';
import { readPicture } from '../media/pictures.ts';
import { sendPicture } from '../media/routes.ts';

const FOLDER = '/photos/';
/** `User.image` holds the name of an uploaded photo, or the address of a picture somewhere else. */
const isUploaded = (image: string) => image !== '' && !image.startsWith('https://');

/** The app needs a complete address, and an emulator reaches the API under another one. */
export function withPhotoUrl<U extends Readonly<{ image: string }>>(
  { protocol, host, baseUrl }: Request,
  user: U,
): U {
  return isUploaded(user.image)
    ? { ...user, image: `${protocol}://${host}${baseUrl}${FOLDER}${user.image}` }
    : user;
}

/** Whether an address that a client sent is the photo that the person has already. */
export const isPhotoOf = (user: Readonly<{ image: string }>, address: string): boolean =>
  isUploaded(user.image) && address.endsWith(FOLDER + user.image);

export function createPhotos({ db, media, logger }: Pick<AppDeps, 'db' | 'media' | 'logger'>) {
  /** A file that stays behind cannot be opened: its row is gone. So this never fails a request. */
  async function removeFiles(photos: readonly Readonly<{ name: string }>[]): Promise<void> {
    for (const { name } of photos) {
      try {
        await media.remove(name);
      } catch (error) {
        logger.error({ err: error, photo: name }, 'The file of a removed photo is still there');
      }
    }
  }

  /** Puts a new photo in place of the old one, or only removes it. */
  async function set(userId: number, base64: string | null): Promise<void> {
    const photo = base64 === null ? undefined : readPicture(base64);
    if (photo) {
      await media.put(photo.name, photo.bytes, photo.type);
    }
    try {
      const old = await db.transaction(async (tx) => {
        const { User, ProfilePhoto } = tx.orm.public;
        // First, because it lets a second photo of the same person wait for this one.
        const user = await User.where({ id: userId }).updateFirst({ image: photo?.name ?? '' });
        if (!user) {
          throw new Problem(404, 'Not found');
        }
        const removed = await ProfilePhoto.where({ userId }).deleteAll();
        if (photo) {
          await ProfilePhoto.create({ name: photo.name, type: photo.type, userId });
        }
        return removed;
      });
      await removeFiles(old);
    } catch (error) {
      await removeFiles(photo ? [photo] : []);
      throw error;
    }
  }

  return { set, removeFiles };
}

export type Photos = ReturnType<typeof createPhotos>;

/** Sends pictures, not JSON, so it is not in the contract. Who knows the address can open it. */
export function photoRoutes(router: Router, { db, media }: Pick<AppDeps, 'db' | 'media'>): void {
  router.get(`${FOLDER}:name`, async ({ params: { name } }, response) => {
    response.locals['route'] = '/api/v1/photos/:name';
    const known = await db.orm.public.ProfilePhoto.where({ name }).first();
    const bytes = known ? await media.get(known.name) : undefined;
    if (!known || !bytes) {
      throw new Problem(404, 'Not found');
    }
    sendPicture(response, known.type, bytes);
  });
}
