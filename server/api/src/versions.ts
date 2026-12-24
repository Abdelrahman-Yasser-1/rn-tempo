import { Router, type RequestHandler } from 'express';

export type ApiVersion = Readonly<{
  router: Router;
  /** Set this when the next version is out. Clients see both dates in every reply. */
  deprecated?: Readonly<{ since: Date; sunset: Date }>;
}>;

/** `Deprecation` is a timestamp (RFC 9745), `Sunset` an HTTP date (RFC 8594). */
function deprecation({ since, sunset }: Readonly<{ since: Date; sunset: Date }>): RequestHandler {
  return (_request, response, next) => {
    response.set({
      Deprecation: `@${Math.floor(since.getTime() / 1000)}`,
      Sunset: sunset.toUTCString(),
    });
    next();
  };
}

/** `/v1`, `/v2` and so on. A version that is not listed falls through to the 404. */
export function versionedRouter(versions: Readonly<Record<string, ApiVersion>>): Router {
  const root = Router();
  for (const [name, version] of Object.entries(versions)) {
    const before = version.deprecated ? [deprecation(version.deprecated)] : [];
    root.use(`/${name}`, ...before, version.router);
  }
  return root;
}
