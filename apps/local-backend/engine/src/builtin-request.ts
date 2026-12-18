import type { Json } from './shared/json.ts';
import type { Backend, Endpoint } from './schema.ts';

type JsonObject = { [key: string]: Json };

/** What a built-in endpoint expects in its JSON request body: the schema, whether it is needed, and an example that works. */
export interface BuiltinRequest {
  /** JSON Schema of the body: the field names and types, and which are required. */
  body: JsonObject;
  bodyRequired: boolean;
  /** A body to send as it is: the first seed user's login for `auth` login. */
  example: Json;
}

const str: JsonObject = { type: 'string' };
const obj = (properties: JsonObject, required: string[]): JsonObject => ({ type: 'object', properties, required });

/** The first seed user, or the made-up login a backend without seed users shows. */
function loginOf(definition: Pick<Backend, 'auth'>): { username: string; password: string; email: string } {
  const user = definition.auth.seedUsers[0];
  const username = user?.username ?? 'username';
  return { username, password: user?.password ?? 'password', email: user?.email ?? `${username}@example.com` };
}

/**
 * The request body of a built-in endpoint (`auth`, `users`, `graphql`), or `undefined` when it takes none or is not JSON (`upload`).
 * The same schema feeds the OpenAPI document, `/__docs`, Try it and the Request tab, so they cannot disagree.
 */
export function builtinRequestOf(endpoint: Endpoint, definition: Pick<Backend, 'auth'>, secrets: 'redact' | 'include' = 'redact'): BuiltinRequest | undefined {
  const login = loginOf(definition);
  // The public OpenAPI document and `/__docs` show placeholders: only the admin API (Try it) gets the seed password and OTP code.
  const password = secrets === 'include' ? login.password : '<password>';
  const otpCode = secrets === 'include' ? definition.auth.otpCode : '<code>';
  switch (endpoint.type) {
    case 'auth':
      switch (endpoint.action) {
        case 'login':
          return { body: obj({ username: str, password: str, expiresInMins: { type: 'integer', exclusiveMinimum: 0 } }, ['username', 'password']), bodyRequired: true, example: { username: login.username, password } };
        case 'refresh':
          return { body: obj({ refreshToken: str, expiresInMins: { type: 'integer', exclusiveMinimum: 0 } }, ['refreshToken']), bodyRequired: true, example: { refreshToken: 'the refreshToken from the login answer' } };
        case 'register':
          return { body: obj({ username: str, password: str, email: str, firstName: str, lastName: str }, ['username', 'password']), bodyRequired: true, example: { username: 'newuser', password: 'newpass123', email: 'newuser@example.com' } };
        case 'updateMe':
          return { body: obj({ firstName: str, lastName: str, email: str }, []), bodyRequired: false, example: { firstName: 'Ada', lastName: 'Rivera' } };
        case 'forgotPassword':
          return { body: obj({ email: str }, ['email']), bodyRequired: true, example: { email: login.email } };
        case 'otpVerify':
          return { body: obj({ target: str, code: str, purpose: str }, ['target', 'code']), bodyRequired: true, example: { target: login.email, code: otpCode } };
        case 'otpResend':
          return { body: obj({ target: str, purpose: str }, ['target']), bodyRequired: true, example: { target: login.email } };
        case 'me':
        case 'logout':
          return undefined;
      }
      return undefined;
    case 'users':
      if (endpoint.action === 'get') return undefined;
      return endpoint.action === 'add'
        ? { body: obj({ username: str, email: str, firstName: str, lastName: str }, ['username']), bodyRequired: true, example: { username: 'addeduser', email: 'addeduser@example.com', firstName: 'Added', lastName: 'User' } }
        : { body: obj({ username: str, email: str, firstName: str, lastName: str }, []), bodyRequired: false, example: { firstName: 'Ada', lastName: 'Rivera' } };
    case 'graphql':
      return { body: obj({ query: str, variables: { type: 'object', additionalProperties: true }, operationName: str }, ['query']), bodyRequired: true, example: { query: '{ __typename }' } };
    default:
      return undefined;
  }
}
