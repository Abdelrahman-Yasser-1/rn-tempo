import type { Framework } from '../lib/snippets';
import { guidePages, type GuidePage } from './index';

/** Framework quick starts (T17.J7) are guide pages named `quickstart-<framework id>`, such as `quickstart-flutter`. */
export const QUICK_START_PREFIX = 'quickstart-';

/** The quick start page for a Connect snippet framework, or undefined until that page is written (T17.J8). */
export function quickStartFor(framework: Framework, pages: readonly GuidePage[] = guidePages()): GuidePage | undefined {
  return pages.find((page) => page.id === `${QUICK_START_PREFIX}${framework}`);
}
