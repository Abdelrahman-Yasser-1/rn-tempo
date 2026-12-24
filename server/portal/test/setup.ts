import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// The test of the theme runs without a page.
if (typeof document !== 'undefined') {
  await import('../src/shared/i18n/i18n.ts');
}

afterEach(cleanup);
