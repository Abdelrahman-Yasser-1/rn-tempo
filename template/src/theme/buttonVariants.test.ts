import path from 'node:path';

import { transformFileSync } from '@babel/core';

import {
  getButtonContentColor,
  getButtonVariantColors,
  type ButtonVariant,
} from './buttonVariants';
import { contrast } from './testContrast';
import { appThemes } from './themes';

const AA = 4.5;
const VARIANTS: ButtonVariant[] = [
  'primary',
  'neutral',
  'secondary',
  'outline',
  'onColor',
  'outlineOnColor',
  'subtle',
  'ghost',
  'danger',
  'dangerOutline',
  'dangerSubtle',
  'dangerGhost',
  'link',
];

describe.each(Object.entries(appThemes))('AC-2: button variant contrast (%s)', (_name, theme) => {
  const variants = getButtonVariantColors(theme);

  // Transparent fills sit on the page; `outlineOnColor` is meant for a hero.
  const surface = (variant: ButtonVariant, fill: string): string => {
    if (fill !== 'transparent') {
      return fill;
    }
    return variant === 'outlineOnColor' ? theme.colors.hero : theme.colors.background;
  };

  test('only a link has the colour of the palette', () => {
    const colored = VARIANTS.filter(
      (variant) => getButtonContentColor(theme, variant) === theme.colors.link,
    );
    expect(colored).toEqual(['link']);
  });

  test.each(VARIANTS.filter((variant) => variant !== 'link'))(
    'AC-3: %s looks different while pressed',
    (variant) => {
      const { background, pressedBackground } = variants[variant];
      const resting = surface(variant, background);
      expect(contrast(resting, surface(variant, pressedBackground))).toBeGreaterThan(1.08);
    },
  );

  test.each(VARIANTS)('%s content meets AA on its background', (variant) => {
    const content = getButtonContentColor(theme, variant);
    const ratio = contrast(content, surface(variant, variants[variant].background));
    expect(ratio).toBeGreaterThanOrEqual(AA);
  });

  test.each(VARIANTS)('%s content meets AA on its pressed background', (variant) => {
    const { pressedBackground } = variants[variant];
    const content = getButtonContentColor(theme, variant);
    // Transparent pressed fills fall back to the resting surface, already covered above.
    const ratio = contrast(content, surface(variant, pressedBackground));
    expect(ratio).toBeGreaterThanOrEqual(AA);
  });
});

const BUTTONS = '../shared/components';

/** The styles that Unistyles paints again when the theme changes: it marks them at build time. */
function repainted(file: string): string[] {
  const output = transformFileSync(path.join(__dirname, BUTTONS, file), {
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript'] },
    plugins: [[require.resolve('react-native-unistyles/plugin'), { root: 'src' }]],
  });
  const [, ...styles] = (output?.code ?? '').split(/^ {2}(?=\w+: \{$)/mu);
  return styles
    .filter((style) => style.includes('uni__dependencies'))
    .map((style) => style.slice(0, style.indexOf(':')));
}

describe('AC-2: colours of another theme', () => {
  beforeEach(() => {
    // The plugin does nothing in tests, and prints a hint about its place in Unistyles 4.
    // eslint-disable-next-line rn-tempo/restricted-syntax -- the plugin reads it, not the app
    jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'production' });
    jest.spyOn(console, 'warn').mockImplementation();
    jest.spyOn(console, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['Button/styles.ts', ['container', 'pressed', 'disabled']],
    ['IconButton/styles.ts', ['container', 'disabled']],
  ])('reach every state of %s', (file, states) => {
    expect(repainted(file)).toEqual(expect.arrayContaining(states));
  });
});
