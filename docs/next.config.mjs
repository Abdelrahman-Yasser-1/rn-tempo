import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  async redirects() {
    return [{ source: '/docs/cli/create-tempo-app', destination: '/docs/cli/create-app', permanent: true }];
  },
};

export default withMDX(config);
