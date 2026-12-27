import type { ReactNode } from 'react';

import type { Language } from '@services/i18n/languages';
import type { ThemeKey } from '@theme/index';

export type PreviewTileProps = Readonly<{
  /** Without one, the example has the theme of the app. */
  theme?: ThemeKey;
  language: Language;
  /** Says what is different about this tile, such as its theme. */
  caption?: string;
  /** Makes the whole tile a button. The example is then only for looking. Needs a `caption`. */
  onOpen?: () => void;
  /** Gives the example the height of a page, for one that fills the screen. */
  isPage?: boolean;
  children: ReactNode;
  testID?: string;
}>;
