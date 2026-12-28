import { describe, expect, it } from 'vitest';
import { siteUrl } from './site-url';

describe('siteUrl', () => {
  it('uses the address that was set by hand first', () => {
    const env = { NEXT_PUBLIC_SITE_URL: 'https://docs.example.com', VERCEL_PROJECT_PRODUCTION_URL: 'site.vercel.app' };
    expect(siteUrl(env).href).toBe('https://docs.example.com/');
  });

  it('follows the production domain of the Vercel project, so a new domain needs no change here', () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'site.vercel.app' }).href).toBe('https://site.vercel.app/');
  });

  it('is the dev server without either, also when a value is empty', () => {
    expect(siteUrl({}).href).toBe('http://localhost:3000/');
    expect(siteUrl({ NEXT_PUBLIC_SITE_URL: '', VERCEL_PROJECT_PRODUCTION_URL: '' }).href).toBe('http://localhost:3000/');
  });
});
