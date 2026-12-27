/**
 * Fixed values, so nothing of an env file gets into the website. `src/config/parseEnv.ts` has a
 * default for the rest.
 */
export default {
  APP_ENV: 'dev',
  API_BASE_URL: 'http://localhost:8555',
  DEEP_LINK_SCHEME: 'tempo-dev',
};
