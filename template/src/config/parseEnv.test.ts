import { EnvError, parseEnv } from './parseEnv';

const VALID = {
  APP_ENV: 'dev',
  API_BASE_URL: 'https://api.example.com',
  DEEP_LINK_SCHEME: 'tempo',
};

describe('parseEnv', () => {
  test('parses a valid config and coerces values', () => {
    const env = parseEnv({
      ...VALID,
      API_TIMEOUT_MS: '5000',
      PUSH_ENABLED: 'true',
      LOG_LEVEL: 'debug',
    });

    expect(env.APP_ENV).toBe('dev');
    expect(env.API_TIMEOUT_MS).toBe(5000);
    expect(env.PUSH_ENABLED).toBe(true);
    expect(env.LOG_LEVEL).toBe('debug');
  });

  test('ignores a leftover API_MOCKING line from an older .env file', () => {
    const env = parseEnv({ ...VALID, API_MOCKING: 'true' });

    expect(env).not.toHaveProperty('API_MOCKING');
  });

  test('applies defaults for optional values', () => {
    expect(parseEnv(VALID)).toMatchObject({
      API_TIMEOUT_MS: 15000,
      SSL_PINNING_ENABLED: false,
      SSL_PINS: [],
      DEVICE_INTEGRITY_ENABLED: false,
      STORYBOOK_ENABLED: false,
      FIREBASE_ENABLED: false,
      PUSH_ENABLED: false,
      CRASH_REPORTING_ENABLED: false,
      CRASH_REPORTER: 'none',
      DEEP_LINK_HOST: '',
      APP_CONFIG_PATH: '/app-config',
      LOG_LEVEL: 'info',
    });
  });

  test('throws an EnvError naming the bad URL', () => {
    let caught: unknown;
    try {
      parseEnv({ ...VALID, API_BASE_URL: 'not a url' });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(EnvError);
    expect(caught).toMatchObject({ name: 'EnvError' });
    expect((caught as EnvError).issues.map((issue) => issue.path)).toEqual([['API_BASE_URL']]);
    expect((caught as EnvError).message).toContain('API_BASE_URL');
  });

  test('requires at least 2 pins when pinning is enabled', () => {
    expect(() => parseEnv({ ...VALID, SSL_PINNING_ENABLED: 'true', SSL_PINS: 'a' })).toThrow(
      /At least 2 pins required/,
    );
    expect(parseEnv({ ...VALID, SSL_PINNING_ENABLED: 'true', SSL_PINS: 'a, b' }).SSL_PINS).toEqual([
      'a',
      'b',
    ]);
  });

  describe('addresses', () => {
    const OWN = {
      PRIVACY_POLICY_URL: 'https://tempo.app/privacy',
      TERMS_URL: 'https://tempo.app/terms',
      SUPPORT_EMAIL: 'help@tempo.app',
    };

    test('of the legal pages and support fall back to examples, so an older env file still works', () => {
      expect(parseEnv(VALID)).toMatchObject({
        PRIVACY_POLICY_URL: 'https://example.com/privacy',
        TERMS_URL: 'https://example.com/terms',
        SUPPORT_EMAIL: 'support@example.com',
      });
    });

    test('a prod build accepts its own addresses', () => {
      expect(parseEnv({ ...VALID, ...OWN, APP_ENV: 'prod' })).toMatchObject(OWN);
    });

    test.each(Object.keys(OWN))('a prod build without its own %s does not start', (key) => {
      const others = Object.fromEntries(Object.entries(OWN).filter(([name]) => name !== key));

      expect(() => parseEnv({ ...VALID, ...others, APP_ENV: 'prod' })).toThrow(
        new RegExp(`Set your own address[^]*${key}`),
      );
    });

    test('a prod build does not start with the local backend, and dev and staging do', () => {
      const local = { ...VALID, ...OWN, API_BASE_URL: 'http://localhost:8555' };

      expect(() => parseEnv({ ...local, APP_ENV: 'prod' })).toThrow(/https[\s\S]*API_BASE_URL/);
      expect(parseEnv({ ...local, APP_ENV: 'staging' }).API_BASE_URL).toBe(local.API_BASE_URL);
      expect(parseEnv(local).API_BASE_URL).toBe(local.API_BASE_URL);
    });

    test.each(Object.entries({ PRIVACY_POLICY_URL: 'tempo.app', SUPPORT_EMAIL: 'nobody' }))(
      'a broken %s is refused everywhere',
      (key, value) => {
        expect(() => parseEnv({ ...VALID, [key]: value })).toThrow(new RegExp(key));
      },
    );
  });

  test('rejects missing required keys and unknown environments', () => {
    expect(() => parseEnv({})).toThrow(EnvError);
    // Not a name `tempo env add` can create, so this holds in a project with more environments.
    expect(() => parseEnv({ ...VALID, APP_ENV: 'not-an-env' })).toThrow(/APP_ENV/);
  });
});
// @tempo-feature:cms:start
describe('CMS environment', () => {
  test('AC-C-1: defaults to Tempo and uses API_BASE_URL for missing or empty overrides', () => {
    expect(parseEnv(VALID)).toMatchObject({
      CMS_PROVIDER: 'tempo',
      CMS_BASE_URL: VALID.API_BASE_URL,
    });
    expect(
      parseEnv({
        ...VALID,
        CMS_BASE_URL: '',
        CMS_PROJECT_ID: '',
        CMS_DATASET: '',
        CMS_API_VERSION: '',
      }),
    ).toMatchObject({
      CMS_BASE_URL: VALID.API_BASE_URL,
      CMS_PROJECT_ID: undefined,
      CMS_DATASET: undefined,
      CMS_API_VERSION: undefined,
    });
  });

  test('AC-C-1: accepts public Sanity settings and a separate CMS URL', () => {
    const config = {
      CMS_PROVIDER: 'sanity',
      CMS_BASE_URL: 'https://cms.example.com',
      CMS_PROJECT_ID: 'project',
      CMS_DATASET: 'public',
      CMS_API_VERSION: '2026-01-01',
    };
    expect(parseEnv({ ...VALID, ...config })).toMatchObject(config);
  });

  test('AC-C-1: rejects unsupported providers and malformed base URLs', () => {
    expect(() => parseEnv({ ...VALID, CMS_PROVIDER: 'other' })).toThrow(/CMS_PROVIDER/);
    expect(() => parseEnv({ ...VALID, CMS_BASE_URL: 'bad' })).toThrow(/CMS_BASE_URL/);
  });
});
// @tempo-feature:cms:end
