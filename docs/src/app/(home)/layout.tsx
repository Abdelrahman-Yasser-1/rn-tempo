import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { SiteFooter } from '@/components/SiteFooter';
import { baseOptions } from '@/lib/layout.shared';
import { product } from '@/lib/shared';

export default function Layout({ children }: LayoutProps<'/'>) {
  return (
    <HomeLayout
      {...baseOptions(product)}
      links={[
        { text: 'Docs', url: '/docs' },
        { text: 'Features', url: '/docs/features' },
        { text: 'Recipes', url: '/docs/recipes' },
      ]}
    >
      {children}
      <SiteFooter />
    </HomeLayout>
  );
}
