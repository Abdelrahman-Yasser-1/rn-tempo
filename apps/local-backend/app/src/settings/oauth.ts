import type { Definition } from '../api/types';

/** The looks the mock can take (`engine/src/schema.ts`, OAUTH_PROVIDERS): they pick the claim names of the ID token. */
export const OAUTH_LOOKS = ['google', 'apple', 'github', 'generic'] as const;
export type OauthLook = (typeof OAUTH_LOOKS)[number];
export const LOOK_LABELS: Record<OauthLook, string> = { google: 'Google', apple: 'Apple', github: 'GitHub', generic: 'Generic' };

/** The mock provider as `backend.json` keeps it (`engine/src/schema.ts`, OauthSchema). */
export interface OauthDef {
  enabled?: boolean;
  provider?: OauthLook;
  clients?: { clientId: string; name?: string; redirectUris: string[] }[];
}

/** One registered app as the draft keeps it. `saved` is the client id it has in `backend.json`, `null` for a new one. */
export interface OauthClientForm {
  saved: string | null;
  clientId: string;
  redirects: string[];
}

/** The OAuth sign-in mock (S4) as the save bar keeps it. It goes out in the same `PUT /definition` as the rest. */
export interface OauthForm {
  /** Whether `backend.json` has an `oauth` key at all, so an untouched backend stays without one. */
  present: boolean;
  enabled: boolean;
  look: OauthLook;
  clients: OauthClientForm[];
}

export type OauthProblems = Partial<Record<'oauthClients', string>>;

const CLIENT_ID = /^[A-Za-z0-9][A-Za-z0-9._~-]{0,99}$/;
const MAX_CLIENTS = 50;
const MAX_REDIRECTS = 20;

const oauthOf = (definition: Definition): OauthDef | undefined => (typeof definition.oauth === 'object' && definition.oauth !== null ? definition.oauth : undefined);

export function oauthFormFrom(definition: Definition): OauthForm {
  const oauth = oauthOf(definition);
  return {
    present: oauth !== undefined,
    enabled: oauth?.enabled === true,
    look: oauth?.provider ?? 'google',
    clients: (oauth?.clients ?? []).map((client) => ({ saved: client.clientId, clientId: client.clientId, redirects: [...client.redirectUris] })),
  };
}

/** The same rule the engine applies to a redirect URI: an absolute URL (an app scheme is fine) with no fragment, user name or `*`. */
export function redirectOk(value: string): boolean {
  if (value.length > 2000 || value.includes('*')) return false;
  try {
    const url = new URL(value);
    return url.hash === '' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

/** The first thing about the clients the engine would refuse, said plainly. Only while the mock has clients. */
export function oauthProblems(form: OauthForm): OauthProblems {
  const seen = new Set<string>();
  if (form.clients.length > MAX_CLIENTS) return { oauthClients: `At most ${String(MAX_CLIENTS)} clients.` };
  for (const [index, client] of form.clients.entries()) {
    const id = client.clientId.trim();
    const name = id === '' ? `Client ${String(index + 1)}` : id;
    if (!CLIENT_ID.test(id)) return { oauthClients: id === '' ? `${name} needs a client id.` : `${id} is not a client id. It holds letters, digits and "._~-" (at most 100).` };
    if (seen.has(id)) return { oauthClients: `Two clients are called ${id}. Each client id is used once.` };
    seen.add(id);
    const redirects = client.redirects.map((uri) => uri.trim());
    if (redirects.length === 0) return { oauthClients: `${name} needs at least one redirect URI.` };
    if (redirects.length > MAX_REDIRECTS) return { oauthClients: `${name} has more than ${String(MAX_REDIRECTS)} redirect URIs.` };
    const bad = redirects.find((uri) => !redirectOk(uri));
    if (bad !== undefined) return { oauthClients: `${bad === '' ? `An empty redirect URI of ${name}` : bad} is not a redirect URI. Write an absolute address such as myapp://callback, with no # part.` };
  }
  return {};
}

const sameClients = (a: readonly OauthClientForm[], b: readonly OauthClientForm[]) =>
  a.length === b.length &&
  a.every((client, index) => {
    const other = b[index];
    return other !== undefined && client.clientId.trim() === other.clientId.trim() && client.redirects.length === other.redirects.length && client.redirects.every((uri, at) => uri.trim() === other.redirects[at]?.trim());
  });

/** What changed, in the words the save bar names. */
export function oauthChanges(base: OauthForm, form: OauthForm): string[] {
  const changed: string[] = [];
  if (form.enabled !== base.enabled) changed.push('OAuth mock');
  if (form.look !== base.look) changed.push('OAuth look');
  if (!sameClients(base.clients, form.clients)) changed.push('OAuth clients');
  return changed;
}

/**
 * The definition with the mock's settings from the form. A backend that never had an `oauth` key keeps none while the
 * form is still the default. A client keeps the keys this page doesn't show (its `name`) while its id stays the same.
 */
export function applyOauth(definition: Definition, form: OauthForm): Definition {
  const untouched = !form.present && !form.enabled && form.look === 'google' && form.clients.length === 0;
  if (untouched) return definition;
  const before = oauthOf(definition) ?? {};
  const previous = new Map((before.clients ?? []).map((client) => [client.clientId, client]));
  return {
    ...definition,
    oauth: {
      ...before,
      enabled: form.enabled,
      provider: form.look,
      clients: form.clients.map((client) => ({
        ...(client.saved === null ? {} : previous.get(client.saved)),
        clientId: client.clientId.trim(),
        redirectUris: client.redirects.map((uri) => uri.trim()),
      })),
    },
  };
}
