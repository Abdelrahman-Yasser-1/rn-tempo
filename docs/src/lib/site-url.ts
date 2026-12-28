type SiteEnv = Readonly<Record<string, string | undefined>>;

/** The public address of the site, for links in Open Graph tags. Vercel gives the production domain of its project. */
export function siteUrl(env: SiteEnv): URL {
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : 'http://localhost:3000'));
}
