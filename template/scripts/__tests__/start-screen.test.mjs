import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { it } from 'node:test';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

import { LOGO_WIDTH, PAGE } from '../native/start-screen.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const res = 'android/app/src/main/res';
const logoSet = 'ios/TempoApp/Images.xcassets/BootSplashLogo.imageset';

/** One step of the greys in `palette.ts`. */
const gray = (step) =>
  new RegExp(`gray: \\{[^}]*\\b${step}: '(#\\w+)'`).exec(read('src/theme/palette.ts'))[1];

/** The middle of the letter: ink on the light page, white on the dark one. */
async function letterOf(file, isCanvas) {
  const { width, height } = await sharp(path.join(root, file)).metadata();
  const logo = isCanvas ? (width * LOGO_WIDTH) / 288 : width;
  // In the drawing the stem of the letter is at 27 of 13 to 50, one part of 37 for each unit.
  const left = Math.floor((width - logo) / 2 + logo * ((29 - 13) / 37));
  const top = Math.floor(height / 2);
  const point = sharp(path.join(root, file))
    .ensureAlpha()
    .extract({ left, top, width: 1, height: 1 });
  return [...(await point.raw().toBuffer())];
}

const INK = [0x15, 0x15, 0x17, 0xff];
const WHITE = [0xff, 0xff, 0xff, 0xff];

it('AC-8: the start screens have the page colour of the app, light and dark', () => {
  assert.equal(PAGE.light, gray(50));
  assert.equal(PAGE.dark, gray(950));
  assert.match(read(`${res}/values/colors.xml`), new RegExp(PAGE.light));
  assert.match(read(`${res}/values-night/colors.xml`), new RegExp(PAGE.dark));
  const { colors } = JSON.parse(
    read('ios/TempoApp/Colors.xcassets/BootSplashBackground.colorset/Contents.json'),
  );
  const hex = ({ color }) =>
    `#${['red', 'green', 'blue'].map((part) => color.components[part].slice(2)).join('')}`;
  assert.deepEqual(colors.map(hex), [PAGE.light, PAGE.dark]);
});

for (const [file, isCanvas, color] of [
  [`${res}/drawable-xxxhdpi/bootsplash_logo.png`, true, INK],
  [`${res}/drawable-night-xxxhdpi/bootsplash_logo.png`, true, WHITE],
  [`${logoSet}/light@3x.png`, false, INK],
  [`${logoSet}/dark@3x.png`, false, WHITE],
]) {
  it(`AC-8: ${file.replace(/^.*res\/|^.*xcassets\//, '')} is the logo alone`, async () => {
    assert.deepEqual(await letterOf(file, isCanvas), color);
    const corner = sharp(path.join(root, file))
      .ensureAlpha()
      .extract({ left: 0, top: 0, width: 1, height: 1 });
    assert.equal((await corner.raw().toBuffer())[3], 0);
  });
}

it('AC-8: the storyboard of the iPhone shows them', () => {
  const storyboard = read('ios/TempoApp/BootSplash.storyboard');
  assert.match(storyboard, /image="BootSplashLogo"/);
  assert.match(storyboard, /name="BootSplashBackground"/);
  assert.ok(existsSync(path.join(root, logoSet, 'Contents.json')));
});

it('AC-8: the logo is the drawing of the app icon', () => {
  const icon = read('src/assets/icons-source/svg/default.svg');
  for (const mode of ['light', 'dark']) {
    const paths = [...read(`src/assets/icons-source/start/${mode}.svg`).matchAll(/ d="([^"]+)"/g)];
    assert.equal(paths.length, 2);
    for (const [, shape] of paths) {
      assert.ok(icon.includes(shape));
    }
  }
});
