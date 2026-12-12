/** What one admin call answered: the status and the parsed JSON body (undefined when there was none). */
export interface AdminAnswer {
  status: number;
  body: unknown;
}

/** Calls the backend's admin API (`/__admin/...`). The MCP tools use nothing else, so they follow its rules. */
export type AdminClient = (method: string, path: string, body?: unknown) => Promise<AdminAnswer>;

/** An admin client over HTTP: the backend's own admin listener on 127.0.0.1 with its token. */
export function httpAdminClient(base: string, token: string): AdminClient {
  return async (method, path, body) => {
    const response = await fetch(`${base}/__admin${path}`, {
      method,
      headers: { 'x-tempo-token': token, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: 'error',
    });
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = text === '' ? undefined : (JSON.parse(text) as unknown);
    } catch {
      parsed = text;
    }
    return { status: response.status, body: parsed };
  };
}
