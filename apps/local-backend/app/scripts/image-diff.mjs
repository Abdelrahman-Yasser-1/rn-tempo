// A small pixel diff for the design check, with no dependency: decode 8-bit PNG screenshots with `node:zlib`, count
// the pixels that differ, and draw a diff image. Playwright writes plain 8-bit RGB or RGBA PNG files, so those are the
// only kinds read here; anything else throws instead of being compared wrongly.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 2: 3, 6: 4 };

function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const distLeft = Math.abs(estimate - left);
  const distUp = Math.abs(estimate - up);
  const distUpLeft = Math.abs(estimate - upLeft);
  if (distLeft <= distUp && distLeft <= distUpLeft) return left;
  return distUp <= distUpLeft ? up : upLeft;
}

/** Reads a PNG into `{ width, height, data }`, `data` being RGBA bytes. */
export function decodePng(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error('Not a PNG file.');
  }
  let header;
  const parts = [];
  for (let at = 8; at + 8 <= buffer.length;) {
    const length = buffer.readUInt32BE(at);
    const type = buffer.toString('latin1', at + 4, at + 8);
    const body = buffer.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') header = body;
    else if (type === 'IDAT') parts.push(body);
    else if (type === 'IEND') break;
    at += 12 + length;
  }
  if (header === undefined) throw new Error('The PNG has no header.');
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const channels = CHANNELS[header[9]];
  if (header[8] !== 8 || channels === undefined || header[12] !== 0) {
    throw new Error('Only 8-bit RGB and RGBA PNG files that are not interlaced can be compared.');
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  if (raw.length !== (stride + 1) * height) throw new Error('The PNG data has the wrong length.');
  const rows = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const value = raw[y * (stride + 1) + 1 + x];
      const left = x >= channels ? rows[y * stride + x - channels] : 0;
      const up = y > 0 ? rows[(y - 1) * stride + x] : 0;
      const upLeft = y > 0 && x >= channels ? rows[(y - 1) * stride + x - channels] : 0;
      let predicted;
      if (filter === 0) predicted = 0;
      else if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) predicted = paeth(left, up, upLeft);
      else throw new Error(`The PNG uses an unknown filter (${String(filter)}).`);
      rows[y * stride + x] = (value + predicted) & 0xff;
    }
  }
  if (channels === 4) return { width, height, data: rows };
  const data = Buffer.alloc(width * height * 4, 0xff);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    rows.copy(data, pixel * 4, pixel * 3, pixel * 3 + 3);
  }
  return { width, height, data };
}

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
}

/** Writes `{ width, height, data }` (RGBA bytes) as a PNG file. */
export function encodePng({ width, height, data }) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Compares two decoded images. A pixel differs when any of its channels is more than `tolerance` (0 to 255) away from
 * the same channel of the other image. Images of different sizes differ completely. `diff` is the baseline faded, with
 * every differing pixel in red.
 */
export function diffImages(baseline, current, tolerance = 8) {
  if (baseline.width !== current.width || baseline.height !== current.height) {
    return {
      sameSize: false,
      total: Math.max(baseline.width * baseline.height, current.width * current.height),
      differing: Math.max(baseline.width * baseline.height, current.width * current.height),
      diff: null,
    };
  }
  const total = baseline.width * baseline.height;
  const data = Buffer.alloc(total * 4);
  let differing = 0;
  for (let pixel = 0; pixel < total; pixel += 1) {
    const at = pixel * 4;
    let moved = false;
    for (let channel = 0; channel < 4; channel += 1) {
      if (Math.abs(baseline.data[at + channel] - current.data[at + channel]) > tolerance)
        moved = true;
    }
    if (moved) {
      differing += 1;
      data[at] = 255;
      data[at + 3] = 255;
    } else {
      const grey = Math.round(
        (baseline.data[at] + baseline.data[at + 1] + baseline.data[at + 2]) / 3 / 3 + 170,
      );
      data[at] = grey;
      data[at + 1] = grey;
      data[at + 2] = grey;
      data[at + 3] = 255;
    }
  }
  return {
    sameSize: true,
    total,
    differing,
    diff: { width: baseline.width, height: baseline.height, data },
  };
}
