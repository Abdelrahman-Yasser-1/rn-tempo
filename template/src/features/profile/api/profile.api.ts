import { UserSchema } from '@features/auth';
import { request } from '@services/http/request';

import type { UpdateProfile } from './schemas';

export function updateProfile(id: number, body: Readonly<UpdateProfile>) {
  return request({ method: 'PUT', url: `/users/${String(id)}`, data: body }, UserSchema);
}
// @tempo-feature:file-picker:start

/** Sends a new photo as base64, or removes the photo with `null`. */
export function setPhoto(data: string | null) {
  return request({ method: 'PUT', url: '/auth/me/photo', data: { data } }, UserSchema);
}
// @tempo-feature:file-picker:end
