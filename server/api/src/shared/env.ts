import { z } from 'zod';

const schema = z
  .object({
    APP_ENV: z.enum(['dev', 'staging', 'prod']).default('dev'),
    PORT: z.coerce.number().int().min(0).max(65_535).default(4000),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** Signs access tokens and keys the hashes of refresh tokens and one-time codes. */
    AUTH_SECRET: z.string().min(32),
    ACCESS_TOKEN_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    /** Counted from the last refresh. */
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    /** `smtp://user:password@host:587`. In dev, mail is written to `.mail/` when this is not set. */
    MAIL_URL: z.url({ protocol: /^smtps?$/ }).optional(),
    MAIL_FROM: z.string().min(1).default('no-reply@localhost'),
    /** The address of the portal. Without it, and `PORTAL_SECRET`, the API has no admin endpoints. */
    PORTAL_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .refine((value) => URL.parse(value)?.origin === value, 'has no path and no slash at the end')
      .optional(),
    /** Encrypts the second factor of every admin. Changing it means that each one starts again. */
    PORTAL_SECRET: z.string().min(32).optional(),
    /**
     * Where the pictures of the content are: `file:.media`, or a bucket such as
     * `s3://my-bucket?region=eu-central-1&endpoint=https://s3.example.com`.
     */
    MEDIA_URL: z
      .string()
      .regex(/^(?:file:.+|s3:\/\/[\w.-]+(?:\?.+)?)$/, 'starts with file: or s3://')
      .optional(),
    MEDIA_KEY_ID: z.string().optional(),
    MEDIA_SECRET: z.string().optional(),
    /** `strapi`: the team writes content in Strapi, and the portal has no pages for it. */
    CMS_SOURCE: z.enum(['builtin', 'strapi']).default('builtin'),
    /** Where the API finds Strapi. Phones and browsers do not need to reach it. */
    STRAPI_URL: z.url({ protocol: /^https?$/ }).optional(),
    /** Strapi's own `STRAPI_TOKEN`. It can only read. */
    STRAPI_TOKEN: z.string().min(32).optional(),
    /** Where the team opens Strapi. The portal links to it. */
    STRAPI_ADMIN_URL: z.url({ protocol: /^https?$/ }).optional(),
    /** How many proxies stand in front of the API. Wrong values let callers fake their address. */
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  })
  .refine((env) => env.APP_ENV === 'dev' || env.MAIL_URL !== undefined, {
    path: ['MAIL_URL'],
    message: 'is required outside dev, or nobody receives a code',
  })
  .refine((env) => env.PORTAL_ORIGIN === undefined || env.PORTAL_SECRET !== undefined, {
    path: ['PORTAL_SECRET'],
    message: 'is required with PORTAL_ORIGIN',
  })
  .refine((env) => env.PORTAL_SECRET === undefined || env.PORTAL_ORIGIN !== undefined, {
    path: ['PORTAL_ORIGIN'],
    message: 'is required with PORTAL_SECRET',
  })
  .refine((env) => env.APP_ENV === 'dev' || !env.PORTAL_ORIGIN?.startsWith('http:'), {
    path: ['PORTAL_ORIGIN'],
    message: 'needs https outside dev',
  })
  .refine(
    (env) =>
      env.APP_ENV === 'dev' ||
      !env.PORTAL_ORIGIN ||
      env.CMS_SOURCE === 'strapi' ||
      env.MEDIA_URL !== undefined,
    {
      path: ['MEDIA_URL'],
      message: 'is required with the portal outside dev, or its pictures go with the container',
    },
  )
  .refine((env) => !env.MEDIA_URL?.startsWith('s3:') || (env.MEDIA_KEY_ID && env.MEDIA_SECRET), {
    path: ['MEDIA_KEY_ID'],
    message: 'and MEDIA_SECRET are required for a bucket',
  })
  .superRefine((env, context) => {
    for (const name of ['STRAPI_URL', 'STRAPI_TOKEN', 'STRAPI_ADMIN_URL'] as const) {
      if (env.CMS_SOURCE === 'strapi' && env[name] === undefined) {
        context.addIssue({
          code: 'custom',
          path: [name],
          message: 'is required with CMS_SOURCE=strapi',
        });
      }
    }
  })
  .transform((env) => ({ ...env, MEDIA_URL: env.MEDIA_URL ?? 'file:.media' }));

export type Env = z.infer<typeof schema>;

/** Reads and checks the environment. The error names each wrong variable, never its value. */
export function loadEnv(source: Readonly<Record<string, string | undefined>>): Env {
  const given = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = schema.safeParse(given);
  if (result.success) {
    return result.data;
  }
  const lines = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Wrong environment. See .env.example.\n${lines.join('\n')}`);
}
