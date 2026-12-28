import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import Image from 'next/image';

import mark from '@/app/icon.svg';
import { appName, gitConfig } from './shared';

export function baseOptions(title = appName): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          {/* The name beside it says what the mark is, so it is decorative. */}
          <Image src={mark} alt="" width={24} height={24} unoptimized />
          {title}
        </>
      ),
    },
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
