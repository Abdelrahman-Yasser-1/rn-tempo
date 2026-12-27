type Options = Readonly<{ service?: string }>;

/** Lives as long as the page. */
const entries = new Map<string, { username: string; password: string }>();
const keyOf = (options?: Options) => options?.service ?? 'default';

export const ACCESSIBLE = {};
export const ACCESS_CONTROL = {};
export const AUTHENTICATION_TYPE = {};
export const BIOMETRY_TYPE = {};
export const SECURITY_LEVEL = {};
export const STORAGE_TYPE = {};

export function setGenericPassword(username: string, password: string, options?: Options) {
  entries.set(keyOf(options), { username, password });
  return Promise.resolve({ service: keyOf(options), storage: 'memory' });
}
export const getGenericPassword = (options?: Options) =>
  Promise.resolve(entries.get(keyOf(options)) ?? false);
export const hasGenericPassword = (options?: Options) =>
  Promise.resolve(entries.has(keyOf(options)));
export const resetGenericPassword = (options?: Options) =>
  Promise.resolve(entries.delete(keyOf(options)));
export const getSupportedBiometryType = () => Promise.resolve(null);
export const isPasscodeAuthAvailable = () => Promise.resolve(false);
export const canImplyAuthentication = () => Promise.resolve(false);
