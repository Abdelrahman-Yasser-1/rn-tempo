import { RootProvider } from 'fumadocs-ui/provider/next';
import './global.css';
import { IBM_Plex_Sans } from 'next/font/google';
import type { Metadata } from 'next';
import { appName } from '@/lib/shared';
import { siteUrl } from '@/lib/site-url';

/** The typeface of the app. */
const plex = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: { default: appName, template: `%s | ${appName}` },
  description:
    'A React Native template with sign-in, settings, notifications and five languages already built.',
  metadataBase: siteUrl(process.env),
};

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={plex.className} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen">
        <RootProvider>{children}</RootProvider>
      </body>
    </html>
  );
}
