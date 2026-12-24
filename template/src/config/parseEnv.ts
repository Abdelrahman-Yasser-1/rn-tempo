import { z } from 'zod';

import { CRASH_REPORTER_NAMES } from './crashReporters';

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
// @tempo-feature:cms:start
const optionalCmsSetting = z
  .string()
  .optional()
  .transform((value) => (value === '' ? undefined : value));
// @tempo-feature:cms:end

// Works for development. A prod build needs its own, see `superRefine` below.
const EXAMPLE_ADDRESS = /\bexample\.(?:com|net|org)\b/;
const LEGAL_KEYS = ['PRIVACY_POLICY_URL', 'TERMS_URL', 'SUPPORT_EMAIL'] as const;

const EnvSchema = z
  .object({
    APP_ENV: z.enum(['dev', 'staging', 'prod']),
    API_BASE_URL: z.url(),
    // @tempo-feature:cms:start
    CMS_PROVIDER: z.enum(['tempo', 'sanity']).default('tempo'),
    CMS_BASE_URL: optionalCmsSetting.pipe(z.url().optional()),
    CMS_PROJECT_ID: optionalCmsSetting,
    CMS_DATASET: optionalCmsSetting,
    CMS_API_VERSION: optionalCmsSetting,
    // @tempo-feature:cms:end
    API_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
    SSL_PINNING_ENABLED: bool.default(false),
    SSL_PINS: z
      .string()
      .default('')
      .transform((s) =>
        s
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean),
      ),
    DEVICE_INTEGRITY_ENABLED: bool.default(false),
    STORYBOOK_ENABLED: bool.default(false),
    DEEP_LINK_SCHEME: z.string().min(1),
    DEEP_LINK_HOST: z.string().default(''),
    APP_CONFIG_PATH: z.string().default('/app-config'),
    PRIVACY_POLICY_URL: z.url().default('https://example.com/privacy'),
    TERMS_URL: z.url().default('https://example.com/terms'),
    SUPPORT_EMAIL: z.email().default('support@example.com'),
    FIREBASE_ENABLED: bool.default(false),
    PUSH_ENABLED: bool.default(false),
    CRASH_REPORTING_ENABLED: bool.default(false),
    CRASH_REPORTER: z.enum(CRASH_REPORTER_NAMES).default('none'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
  })
  // @tempo-feature:cms:start
  .transform((env) => ({
    ...env,
    CMS_BASE_URL: env.CMS_BASE_URL ?? env.API_BASE_URL,
  }))
  // @tempo-feature:cms:end
  .superRefine((env, ctx) => {
    if (env.SSL_PINNING_ENABLED && env.SSL_PINS.length < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['SSL_PINS'],
        message: 'At least 2 pins required when SSL_PINNING_ENABLED=true',
      });
    }
    const appEnv: AppEnv = env.APP_ENV;
    if (appEnv === 'prod' && !env.API_BASE_URL.startsWith('https://')) {
      ctx.addIssue({
        code: 'custom',
        path: ['API_BASE_URL'],
        message: 'Set the https address of your API for prod',
      });
    }
    for (const key of LEGAL_KEYS) {
      if (appEnv === 'prod' && EXAMPLE_ADDRESS.test(env[key])) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'Set your own address for prod' });
      }
    }
  });

export type Env = Omit<z.infer<typeof EnvSchema>, 'APP_ENV'> & { APP_ENV: AppEnv };

/** Thrown by `parseEnv` for a misconfigured build; `issues` are the Zod issues behind the message. */
export class EnvError extends Error {
  readonly issues: readonly z.core.$ZodIssue[];

  /** Builds the message from the Zod error with `z.prettifyError`. */
  constructor(error: z.ZodError) {
    super(`Invalid environment configuration:\n${z.prettifyError(error)}`);
    this.name = 'EnvError';
    this.issues = error.issues;
  }
}

/** Validates raw config values (strings from `react-native-config`) into a typed `Env`; throws `EnvError`. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    throw new EnvError(parsed.error);
  }
  return parsed.data;
}

/**
 * The environments of this project, plus the three of the template. Its code compares with those names, and that
 * must compile in a project that removed one. `EnvSchema` still rejects a removed environment at startup.
 */
type AppEnv = z.infer<typeof EnvSchema>['APP_ENV'] | 'dev' | 'staging' | 'prod';
