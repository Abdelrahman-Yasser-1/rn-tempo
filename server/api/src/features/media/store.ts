import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { AwsClient } from 'aws4fetch';

import type { Env } from '../../shared/env.ts';

/** Where the bytes of the pictures are. */
export type MediaStore = Readonly<{
  put: (name: string, bytes: Uint8Array<ArrayBuffer>, type: string) => Promise<void>;
  /** `undefined` when there is no such picture. */
  get: (name: string) => Promise<Uint8Array | undefined>;
  /** Does nothing when there is no such picture. */
  remove: (name: string) => Promise<void>;
}>;

function folderStore(folder: string): MediaStore {
  return {
    async put(name, bytes) {
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, name), bytes, { flag: 'wx' });
    },
    async get(name) {
      try {
        return await readFile(path.join(folder, name));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return undefined;
        }
        throw error;
      }
    },
    remove: (name) => rm(path.join(folder, name), { force: true }),
  };
}

/** Works with every service that speaks the S3 protocol. The bucket can stay private. */
function bucketStore(address: URL, keyId: string, secret: string): MediaStore {
  const region = address.searchParams.get('region') ?? 'us-east-1';
  const endpoint = address.searchParams.get('endpoint') ?? `https://s3.${region}.amazonaws.com`;
  const client = new AwsClient({
    accessKeyId: keyId,
    secretAccessKey: secret,
    service: 's3',
    region,
    retries: 2,
  });
  const urlOf = (name: string) => `${endpoint}/${address.host}/${name}`;
  const failed = (what: string, { status }: Response) =>
    new Error(`The bucket answered ${status} to ${what}`);
  return {
    async put(name, bytes, type) {
      const reply = await client.fetch(urlOf(name), {
        method: 'PUT',
        body: bytes,
        headers: { 'Content-Type': type },
      });
      if (!reply.ok) {
        throw failed('an upload', reply);
      }
    },
    async get(name) {
      const reply = await client.fetch(urlOf(name));
      if (reply.status === 404) {
        return undefined;
      }
      if (!reply.ok) {
        throw failed('a download', reply);
      }
      return new Uint8Array(await reply.arrayBuffer());
    },
    async remove(name) {
      const reply = await client.fetch(urlOf(name), { method: 'DELETE' });
      if (!reply.ok && reply.status !== 404) {
        throw failed('a removal', reply);
      }
    },
  };
}

export function createMediaStore({
  MEDIA_URL,
  MEDIA_KEY_ID = '',
  MEDIA_SECRET = '',
}: Pick<Env, 'MEDIA_URL' | 'MEDIA_KEY_ID' | 'MEDIA_SECRET'>): MediaStore {
  return MEDIA_URL.startsWith('s3:')
    ? bucketStore(new URL(MEDIA_URL), MEDIA_KEY_ID, MEDIA_SECRET)
    : folderStore(MEDIA_URL.slice('file:'.length));
}
