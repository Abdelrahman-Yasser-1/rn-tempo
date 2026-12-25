import '@testing-library/jest-dom/vitest';

import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// The answers come from a real API and database. One second, the default, is short on a busy machine.
configure({ asyncUtilTimeout: 5_000 });

// The test of the theme runs without a page.
if (typeof document !== 'undefined') {
  await import('../src/shared/i18n/i18n.ts');
  // jsdom has no modal dialogs. This is as much of them as the tests can see.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
}

afterEach(cleanup);
