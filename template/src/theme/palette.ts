// Saudi (DGA) palette primitives. Components never read these directly except through
// `theme.palette` for variant styling; everything else uses the semantic tokens in tokens.ts.
// Gold 50-400 and 800-900 and the 300/400/800 status shades are standard Untitled-UI-style fills
// because the MOS scale was partial. The known MOS bugs are fixed: `warning500` is a real amber.

export const palette = {
  sa: {
    25: '#F7FDF9',
    50: '#F3FCF6',
    100: '#DFF6E7',
    200: '#B8EACB',
    300: '#88D8AD',
    400: '#54C08A',
    500: '#25935F',
    600: '#1B8354',
    700: '#166A45',
    800: '#14573A',
    900: '#104631',
    950: '#092A1E',
  },
  // Without any blue, so that every brand palette can share them. 1000 is the ink of the app.
  gray: {
    25: '#FCFCFC',
    50: '#F4F4F5',
    100: '#ECECEE',
    200: '#E9E9EC',
    300: '#D9D9DE',
    400: '#A9A9B2',
    500: '#74747D',
    600: '#5F5F67',
    700: '#3A3A40',
    800: '#2B2B30',
    850: '#26262B',
    900: '#1A1A1D',
    950: '#0E0E10',
    1000: '#151517',
  },
  gold: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    200: '#FDE68A',
    300: '#FCD34D',
    400: '#FBBF24',
    500: '#F5BD02',
    600: '#DBA102',
    700: '#B87B02',
    800: '#92400E',
    900: '#78350F',
  },
  lavender: { 400: '#A57BBA', 500: '#80519F', 600: '#6D428F', 700: '#532D75' },
  error: {
    50: '#FEF3F2',
    100: '#FEE4E2',
    300: '#FDA29B',
    400: '#F97066',
    500: '#F04438',
    600: '#D92D20',
    700: '#B42318',
    800: '#912018',
    900: '#7A271A',
    950: '#55160C',
  },
  warning: {
    50: '#FFFAEB',
    100: '#FEF0C7',
    300: '#FEC84B',
    400: '#FDB022',
    500: '#F79009',
    600: '#DC6803',
    700: '#B54708',
    800: '#93370D',
  },
  info: {
    50: '#EFF8FF',
    100: '#D1E9FF',
    300: '#84CAFF',
    400: '#53B1FD',
    500: '#2E90FA',
    600: '#1570EF',
    700: '#175CD3',
    800: '#1849A9',
  },
  success: {
    50: '#ECFDF3',
    100: '#DCFAE6',
    300: '#75E0A7',
    400: '#47CD89',
    500: '#17B26A',
    600: '#079455',
    700: '#067647',
    800: '#085D3A',
  },
  // Brand palettes. `ink` is for buttons and text, `accent` for small things, `spark` is the second
  // colour of the logo, `container` a pale ground, and the hero goes from its light to its dark corner.
  brands: {
    sapphire: {
      ink: '#14254F',
      spark: '#8FD3F7',
      light: {
        accent: '#3B6FE8',
        link: '#244CAB',
        container: '#E3E9F7',
        heroFrom: '#2A4BA6',
        heroTo: '#0F1B3C',
      },
      dark: {
        accent: '#8FB2FF',
        container: '#26335A',
        hero: '#1D2E5C',
        heroFrom: '#3557B0',
        heroTo: '#16234A',
      },
    },
    amber: {
      ink: '#3A2413',
      spark: '#F6D08A',
      light: {
        accent: '#C9791F',
        link: '#8A4B10',
        container: '#F5E9DA',
        heroFrom: '#74481F',
        heroTo: '#29180B',
      },
      dark: {
        accent: '#F0B060',
        container: '#47331F',
        hero: '#4A2F1A',
        heroFrom: '#7D5129',
        heroTo: '#362112',
      },
    },
    orchid: {
      ink: '#33193F',
      spark: '#F5B5CB',
      light: {
        accent: '#A955C4',
        link: '#7D3892',
        container: '#F2E6F5',
        heroFrom: '#6B3585',
        heroTo: '#26112F',
      },
      dark: {
        accent: '#D9A2EA',
        container: '#432C4F',
        hero: '#46265A',
        heroFrom: '#744292',
        heroTo: '#341B44',
      },
    },
  },
  // The hero of the default palette, from its light to its dark corner.
  hero: { light: ['#2C4438', '#131315'], dark: ['#34493F', '#1E1E22'] },
  // Soft grounds for pictures: the light in the middle, then the ground.
  tints: {
    rose: { light: ['#FCF5F6', '#F7E3E6'], dark: ['#56363D', '#3B2429'] },
    violet: { light: ['#F8F7FD', '#E7E4F6'], dark: ['#46416B', '#2A2742'] },
    green: { light: ['#F6FBF8', '#DFEDE4'], dark: ['#35574A', '#1D3529'] },
    amber: { light: ['#FEF9EE', '#FBEBC8'], dark: ['#5C4B27', '#3D3118'] },
  },
  white: '#FFFFFF',
  black: '#000000',
} as const;

export type Palette = typeof palette;

type BrandHalf = { accent: string; container: string; heroFrom: string; heroTo: string };

/** What a palette brings. Everything else is the same in all of them. */
export type Brand = {
  ink: string;
  spark: string;
  light: BrandHalf & { link: string };
  dark: BrandHalf & { hero: string };
};
