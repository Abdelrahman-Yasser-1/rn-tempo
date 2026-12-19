import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';

import { decodePng, diffImages, encodePng } from './image-diff.mjs';

function solid(width, height, [r, g, b]) {
  const data = Buffer.alloc(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    data.set([r, g, b, 255], pixel * 4);
  }
  return { width, height, data };
}

test('AC-M10: a PNG file decodes to the pixels it was written from', () => {
  const image = solid(5, 3, [10, 20, 30]);
  image.data.set([200, 100, 50, 255], 7 * 4);
  const back = decodePng(encodePng(image));
  assert.equal(back.width, 5);
  assert.equal(back.height, 3);
  assert.deepEqual(back.data, image.data);
});

function pngChunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
}

test('AC-M10: every PNG row filter is undone', () => {
  // A 2 x 5 RGB image, one row for each filter type 0 to 4 (none, sub, up, average, Paeth), worked out by hand.
  const rows = [
    [0, 10, 20, 30, 40, 50, 60],
    [1, 10, 20, 30, 5, 5, 5],
    [2, 1, 1, 1, 2, 2, 2],
    [3, 4, 4, 4, 6, 6, 6],
    [4, 9, 9, 9, 3, 3, 3],
  ];
  const header = Buffer.alloc(13);
  header.writeUInt32BE(2, 0);
  header.writeUInt32BE(5, 4);
  header[8] = 8;
  header[9] = 2;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.from(rows.flat()))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  const { data } = decodePng(png);
  const pixels = [];
  for (let at = 0; at < data.length; at += 4) pixels.push([...data.subarray(at, at + 4)]);
  assert.deepEqual(pixels, [
    [10, 20, 30, 255],
    [40, 50, 60, 255],
    [10, 20, 30, 255],
    [15, 25, 35, 255],
    [11, 21, 31, 255],
    [17, 27, 37, 255],
    [9, 14, 19, 255],
    [19, 26, 34, 255],
    [18, 23, 28, 255],
    [22, 29, 37, 255],
  ]);
});

test('AC-M10: identical images have no differing pixel', () => {
  const result = diffImages(solid(4, 4, [1, 2, 3]), solid(4, 4, [1, 2, 3]));
  assert.equal(result.differing, 0);
  assert.equal(result.total, 16);
});

test('AC-M10: a change within the tolerance is ignored and a larger one counts', () => {
  const base = solid(10, 10, [100, 100, 100]);
  const near = solid(10, 10, [100, 100, 100]);
  near.data.set([104, 100, 100, 255], 0);
  assert.equal(diffImages(base, near, 8).differing, 0);
  near.data.set([140, 100, 100, 255], 0);
  const result = diffImages(base, near, 8);
  assert.equal(result.differing, 1);
  assert.deepEqual([...result.diff.data.subarray(0, 4)], [255, 0, 0, 255]);
});

test('AC-M10: images of different sizes differ completely', () => {
  const result = diffImages(solid(2, 2, [0, 0, 0]), solid(3, 2, [0, 0, 0]));
  assert.equal(result.sameSize, false);
  assert.equal(result.differing, 6);
});

test('AC-M10: a file that is not a supported PNG is refused', () => {
  assert.throws(() => decodePng(Buffer.from('not a png at all')), /Not a PNG/);
});
