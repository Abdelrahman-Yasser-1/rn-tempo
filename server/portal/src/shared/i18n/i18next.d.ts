import 'i18next';

import type { en } from './en.ts';

declare module 'i18next' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- merging needs an interface
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}
