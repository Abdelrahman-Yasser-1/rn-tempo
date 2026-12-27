import { Platform } from 'react-native';

/** Icon sizes in points: `xs` 12, `sm` 16, `md` 20, `lg` 24, `xl` 32. */
export const ICON_SIZES = { xs: 12, sm: 16, md: 20, lg: 24, xl: 32 } as const;

export type IconSize = keyof typeof ICON_SIZES;

/** The coloured shape behind the icon of a row: small on an iPhone, large on Android. */
export const TILE_SIZE = Platform.OS === 'ios' ? 30 : 40;
