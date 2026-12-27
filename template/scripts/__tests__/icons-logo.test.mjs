import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { it } from 'node:test';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const root = fileURLToPath(new URL('../../', import.meta.url));
// The generator puts a hash of the picture in the name.
const images = 'ios/TempoApp/Images.xcassets';
const startScreens = readdirSync(path.join(root, images)).filter((name) =>
  name.startsWith('BootSplashLogo-'),
);
const GREEN = [0x09, 0x2a, 0x1e, 0xff];

/** One point of a picture, given in parts of its width and height. */
async function colorAt(file, x, y) {
  const { width, height } = await sharp(file).metadata();
  const left = Math.floor(width * x);
  const top = Math.floor(height * y);
  const point = sharp(file).ensureAlpha().extract({ left, top, width: 1, height: 1 });
  return [...(await point.raw().toBuffer())];
}

for (const file of [
  'src/assets/icons-source/splash-logo.png',
  'assets/bootsplash/logo@4x.png',
  ...startScreens.map((set) => {
    const hash = set.slice('BootSplashLogo-'.length, -'.imageset'.length);
    return `${images}/${set}/logo-${hash}@3x.png`;
  }),
]) {
  it(`AC-10: ${path.basename(file)} is the icon of the app, with round corners`, async () => {
    const [, , , cornerAlpha] = await colorAt(path.join(root, file), 0, 0);
    assert.equal(cornerAlpha, 0);
    assert.deepEqual(await colorAt(path.join(root, file), 0.1, 0.5), GREEN);
  });
}

it('AC-10: the start screen of Android has it in the middle of its canvas', async () => {
  const file = path.join(root, 'android/app/src/main/res/drawable-xxxhdpi/bootsplash_logo.png');
  // 120 of the 288 points of the canvas are the logo.
  assert.deepEqual(await colorAt(file, 0.5 - 0.4 * (120 / 288), 0.5), GREEN);
});

it('AC-10: an iPhone has one logo for its start screen', () => {
  assert.equal(startScreens.length, 1);
});
