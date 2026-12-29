// Draws the native start screens, light and dark, from `src/assets/icons-source/start/*.svg`. The
// generator of react-native-bootsplash draws dark ones only with a paid key; the library itself
// shows whatever the phone finds in these places.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import sharp from 'sharp';

const root = fileURLToPath(new URL('../../', import.meta.url));

/** The page of the app in both modes: `background` in `src/theme/tokens.ts`. */
export const PAGE = { light: '#F4F4F5', dark: '#0E0E10' };
/** Width of the logo in points. Its height follows from the drawing. */
export const LOGO_WIDTH = 116;

/** Android puts the logo in the middle of a square of this size, and may cut a circle from it. */
const ANDROID_CANVAS = 288;
const ANDROID_SCALES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const IOS_SCALES = [1, 2, 3];
const CLEAR = '#00000000';

const toJson = (value) => `${JSON.stringify(value, null, 2)}\n`;
const info = { author: 'xcode', version: 1 };
const darkAppearance = [{ appearance: 'luminosity', value: 'dark' }];

async function write(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

async function drawAndroid(svg, mode, res) {
  const night = mode === 'dark' ? '-night' : '';
  for (const [density, scale] of Object.entries(ANDROID_SCALES)) {
    const side = ANDROID_CANVAS * scale;
    const logo = await sharp(svg, { density: 72 * scale * 2 })
      .resize({ width: LOGO_WIDTH * scale })
      .png()
      .toBuffer();
    const canvas = { create: { width: side, height: side, channels: 4, background: CLEAR } };
    const picture = await sharp(canvas)
      .composite([{ input: logo }])
      .png()
      .toBuffer();
    await write(path.join(res, `drawable${night}-${density}/bootsplash_logo.png`), picture);
  }
  await write(
    path.join(res, `values${night}/colors.xml`),
    `<resources>\n    <color name="bootsplash_background">${PAGE[mode]}</color>\n</resources>\n`,
  );
}

const toIosColor = (hex) => {
  const [red, green, blue] = [1, 3, 5].map((start) => `0x${hex.slice(start, start + 2)}`);
  return { 'color-space': 'srgb', components: { red, green, blue, alpha: '1.000' } };
};

async function drawIos(svgs, app) {
  const images = [];
  for (const [mode, svg] of Object.entries(svgs)) {
    for (const scale of IOS_SCALES) {
      const filename = `${mode}@${String(scale)}x.png`;
      const picture = await sharp(svg, { density: 72 * scale * 2 })
        .resize({ width: LOGO_WIDTH * scale })
        .png()
        .toBuffer();
      await write(path.join(app, 'Images.xcassets/BootSplashLogo.imageset', filename), picture);
      const appearances = mode === 'dark' ? { appearances: darkAppearance } : {};
      images.push({ idiom: 'universal', ...appearances, filename, scale: `${String(scale)}x` });
    }
  }
  await write(
    path.join(app, 'Images.xcassets/BootSplashLogo.imageset/Contents.json'),
    toJson({ images, info }),
  );
  await write(
    path.join(app, 'Colors.xcassets/BootSplashBackground.colorset/Contents.json'),
    toJson({
      colors: [
        { idiom: 'universal', color: toIosColor(PAGE.light) },
        { idiom: 'universal', appearances: darkAppearance, color: toIosColor(PAGE.dark) },
      ],
      info,
    }),
  );
}

export async function drawStartScreens(outputDir = root) {
  const read = (mode) => readFile(path.join(root, `src/assets/icons-source/start/${mode}.svg`));
  const svgs = { light: await read('light'), dark: await read('dark') };
  const res = path.join(outputDir, 'android/app/src/main/res');
  await drawAndroid(svgs.light, 'light', res);
  await drawAndroid(svgs.dark, 'dark', res);
  await drawIos(svgs, path.join(outputDir, 'ios/TempoApp'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await drawStartScreens();
}
