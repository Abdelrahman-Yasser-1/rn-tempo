#!/usr/bin/env node
// Dependency-free icon artwork. Geometry and paint are shared by SVG and raster output.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const base = resolve(dirname(fileURLToPath(import.meta.url)), '../app/src-tauri');
const palette = {
  slate: ['#526A85', '#485E78'],
  porcelain: ['#E5EAF0', '#D5DEE7'],
  middle: ['#BCCAD8', '#ACBDCE'],
  low: ['#8FA4B9', '#8299B0'],
  green: '#7FB89A',
  light: '#F8F8F5',
  dark: '#202226',
};
const rect = (x, y, w, h, r, fill, angle = 0, power = 2) =>
  ({ kind: 'rect', x, y, w, h, r, fill, angle, power });
const dot = (x, y, r) => rect(x - r, y - r, r * 2, r * 2, r, palette.green);
const stroke = (points) => ({ kind: 'stroke', points, width: 28, fill: palette.porcelain[0] });
const body = rect(100, 100, 824, 824, 200, palette.slate, 0, 4);
const designs = {
  a: [
    rect(270, 612, 520, 116, 36, palette.low),
    rect(250, 466, 520, 116, 36, palette.middle),
    rect(230, 320, 520, 116, 36, palette.porcelain),
    dot(690, 378, 25),
  ],
  b: [
    rect(260, 260, 504, 504, 108, ['#5D7590', '#536B86']),
    stroke([[440, 380], [412, 380], [392, 404], [392, 476], [368, 512], [392, 548], [392, 620], [412, 644], [440, 644]]),
    stroke([[584, 380], [612, 380], [632, 404], [632, 476], [656, 512], [632, 548], [632, 620], [612, 644], [584, 644]]),
    dot(696, 328, 25),
  ],
  c: [
    rect(298, 408, 480, 330, 56, palette.low, -10),
    rect(270, 336, 480, 330, 56, palette.middle, -10),
    rect(242, 264, 480, 330, 56, palette.porcelain, -10),
  ],
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function paint(fill, t) {
  if (typeof fill === 'string') return [...rgb(fill), 255];
  const a = rgb(fill[0]);
  const b = rgb(fill[1]);
  return a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t))).concat(255);
}
function local(shape, x, y) {
  const angle = -(shape.angle ?? 0) * Math.PI / 180;
  const dx = x - shape.x - shape.w / 2;
  const dy = y - shape.y - shape.h / 2;
  return [dx * Math.cos(angle) - dy * Math.sin(angle), dx * Math.sin(angle) + dy * Math.cos(angle)];
}
function inside(shape, x, y, inset = 0) {
  const [dx, dy] = local(shape, x, y);
  const w = shape.w / 2 - inset;
  const h = shape.h / 2 - inset;
  if (shape.power === 4) return (Math.abs(dx) / w) ** 4 + (Math.abs(dy) / h) ** 4 <= 1;
  const r = Math.max(0, shape.r - inset);
  if (Math.abs(dx) > w || Math.abs(dy) > h) return false;
  return Math.max(0, Math.abs(dx) - w + r) ** 2 + Math.max(0, Math.abs(dy) - h + r) ** 2 <= r * r;
}
function onStroke(shape, x, y) {
  return shape.points.slice(1).some(([bx, by], i) => {
    const [ax, ay] = shape.points[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= (shape.width / 2) ** 2;
  });
}
// Straight-alpha source-over; transparent pixels retain zero RGB.
function over(pixels, index, color, coverage = 1) {
  const alpha = color[3] / 255 * coverage;
  if (!alpha) return;
  const old = pixels[index + 3] / 255;
  const result = alpha + old * (1 - alpha);
  for (let c = 0; c < 3; c++) pixels[index + c] = Math.round((color[c] * alpha + pixels[index + c] * old * (1 - alpha)) / result);
  pixels[index + 3] = Math.round(result * 255);
}
// Three separable box passes approximate the SVG Gaussian, in linear time.
function blur(mask, size, radius) {
  let source = mask;
  for (let pass = 0; pass < 3; pass++) {
    for (const horizontal of [true, false]) {
      const target = new Float32Array(mask.length);
      for (let row = 0; row < size; row++) {
        const at = (column) => horizontal ? row * size + column : column * size + row;
        let sum = 0;
        for (let column = 0; column <= radius; column++) sum += source[at(column)] ?? 0;
        for (let column = 0; column < size; column++) {
          target[at(column)] = sum / (2 * radius + 1);
          if (column - radius >= 0) sum -= source[at(column - radius)];
          if (column + radius + 1 < size) sum += source[at(column + radius + 1)];
        }
      }
      source = target;
    }
  }
  return source;
}
function raster(option, size) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 1024;
  const mask = new Float32Array(size * size);
  const shadow = { ...body, y: body.y + 12 };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    mask[y * size + x] = inside(shadow, (x + 0.5) / scale, (y + 0.5) / scale) ? 1 : 0;
  }
  const blurred = blur(mask, size, Math.max(1, Math.round(12 * scale)));
  for (let i = 0; i < mask.length; i++) over(pixels, i * 4, [32, 34, 38, 38], blurred[i]);
  const samples = size < 256 ? 8 : 3;
  for (const shape of [body, ...designs[option]]) {
    // Conservative rotation-safe bounds avoid sampling the entire canvas per shape.
    const xs = shape.points?.map(([x]) => x) ?? [shape.x, shape.x + shape.w];
    const ys = shape.points?.map(([, y]) => y) ?? [shape.y, shape.y + shape.h];
    const pad = shape.kind === 'stroke' ? shape.width : shape.angle ? 60 : 2;
    const x0 = Math.max(0, Math.floor((Math.min(...xs) - pad) * scale));
    const y0 = Math.max(0, Math.floor((Math.min(...ys) - pad) * scale));
    const x1 = Math.min(size, Math.ceil((Math.max(...xs) + pad) * scale));
    const y1 = Math.min(size, Math.ceil((Math.max(...ys) + pad) * scale));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      let count = 0;
      let highlight = 0;
      for (let sy = 0; sy < samples; sy++) for (let sx = 0; sx < samples; sx++) {
        const px = (x + (sx + 0.5) / samples) / scale;
        const py = (y + (sy + 0.5) / samples) / scale;
        if (shape.kind === 'stroke' ? onStroke(shape, px, py) : inside(shape, px, py)) {
          count++;
          if (shape.kind === 'rect' && !inside(shape, px, py, 1)) highlight++;
        }
      }
      const color = paint(shape.fill, shape.kind === 'rect' ? (local(shape, (x + 0.5) / scale, (y + 0.5) / scale)[1] + shape.h / 2) / shape.h : 0);
      over(pixels, (y * size + x) * 4, color, count / (samples * samples));
      over(pixels, (y * size + x) * 4, [248, 248, 245, 55], highlight / (samples * samples));
    }
  }
  return pixels;
}
function svg(option) {
  const defs = ['<filter id="shadow" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="12"/></filter>'];
  function element(s, fill, inset = 0) {
    if (s.kind === 'stroke') return `<polyline points="${s.points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${fill}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const transform = s.angle ? ` transform="rotate(${s.angle} ${s.x + s.w / 2} ${s.y + s.h / 2})"` : '';
    if (s.power === 4) {
      const points = Array.from({ length: 256 }, (_, i) => {
        const a = i * Math.PI / 128;
        return [s.x + s.w / 2 + (s.w / 2 - inset) * Math.sign(Math.cos(a)) * Math.sqrt(Math.abs(Math.cos(a))), s.y + s.h / 2 + (s.h / 2 - inset) * Math.sign(Math.sin(a)) * Math.sqrt(Math.abs(Math.sin(a)))].map((v) => v.toFixed(3)).join(',');
      });
      return `<path d="M${points.join(' L')} Z" fill="${fill}"/>`;
    }
    return `<rect x="${s.x + inset}" y="${s.y + inset}" width="${s.w - inset * 2}" height="${s.h - inset * 2}" rx="${Math.max(0, s.r - inset)}" fill="${fill}"${transform}/>`;
  }
  const elements = [element({ ...body, y: body.y + 12 }, '#202226').replace('/>', ' opacity="0.15" filter="url(#shadow)"/>')];
  [body, ...designs[option]].forEach((s, i) => {
    let fill = s.fill;
    if (Array.isArray(fill)) {
      defs.push(`<linearGradient id="g${i}" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="${fill[0]}"/><stop offset="1" stop-color="${fill[1]}"/></linearGradient>`);
      fill = `url(#g${i})`;
    }
    elements.push(element(s, fill));
    if (s.kind === 'rect') {
      defs.push(`<mask id="rim${i}">${element(s, '#ffffff')}${element(s, '#000000', 1)}</mask>`);
      elements.push(`<g mask="url(#rim${i})" opacity="0.216">${element(s, '#F8F8F5')}</g>`);
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">\n<defs>${defs.join('')}</defs>\n${elements.join('\n')}\n</svg>\n`;
}
// PNG uses unfiltered RGBA scanlines, a single zlib stream, and standard CRC-32.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type);
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([header, name, data, crc]);
}
function png(pixels, size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// Validate the encoded bytes, rather than just the render buffer, on every write.
function selfTest(bytes, size, transparent) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16), size);
  assert.equal(bytes.readUInt32BE(20), size);
  assert.deepEqual([...bytes.subarray(24, 29)], [8, 6, 0, 0, 0]);
  const data = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    assert.equal(crc32(bytes.subarray(offset + 4, offset + 8 + length)), bytes.readUInt32BE(offset + 8 + length));
    if (bytes.toString('ascii', offset + 4, offset + 8) === 'IDAT') data.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  const raw = inflateSync(Buffer.concat(data));
  assert.equal(raw.length, size * (size * 4 + 1));
  assert.equal(raw[Math.floor(size / 2) * (size * 4 + 1) + 1 + Math.floor(size / 2) * 4 + 3], 255);
  if (transparent) assert.equal(raw[4], 0);
}
function save(out, name, pixels, size, transparent = true) {
  const bytes = png(pixels, size);
  selfTest(bytes, size, transparent);
  writeFileSync(join(out, name), bytes);
  return bytes;
}
function sheet(previews) {
  const size = 1536;
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const color = rgb(x % 768 < 384 ? palette.light : palette.dark);
    pixels.set([...color, 255], (y * size + x) * 4);
  }
  const place = (icon, width, left, top) => {
    for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      over(pixels, ((top + y) * size + left + x) * 4, icon.subarray(i, i + 4));
    }
  };
  // Reading order: A, B, C, then A at actual 16/32/128 px. Each cell: light | dark.
  ['a', 'b', 'c'].forEach((option, i) => {
    const x = (i % 2) * 768;
    const y = Math.floor(i / 2) * 768;
    const icon = raster(option, 360);
    place(icon, 360, x + 12, y + 204);
    place(icon, 360, x + 396, y + 204);
  });
  for (const [size, icon] of previews) for (const left of [768, 1152]) {
    const top = size === 16 ? 920 : size === 32 ? 1000 : 1100;
    place(icon, size, left + Math.floor((384 - size) / 2), top);
  }
  return pixels;
}
function main(args) {
  assert.ok(args.length === 0 || (args.length === 2 && args[0] === '--out' && args[1] && !args[1].startsWith('--')), 'usage: make-icon.mjs [--out <dir>]');
  const out = args.length ? resolve(args[1]) : join(base, 'icon-options');
  mkdirSync(join(out, 'previews'), { recursive: true });
  let primary;
  for (const option of ['a', 'b', 'c']) {
    writeFileSync(join(out, `app-icon-${option}.svg`), svg(option));
    const bytes = save(out, `app-icon-${option}.png`, raster(option, 1024), 1024);
    if (option === 'a') primary = bytes;
  }
  const previews = [16, 32, 128].map((size) => [size, raster('a', size)]);
  for (const [size, pixels] of previews) save(join(out, 'previews'), `app-icon-a-${size}.png`, pixels, size);
  save(out, 'contact-sheet.png', sheet(previews), 1536, false);
  // Custom output is isolated: tests and experiments never replace the installed source.
  if (!args.length) {
    const source = readFileSync(join(base, 'app-icon.png'));
    const width = source.readUInt32BE(16);
    const height = source.readUInt32BE(20);
    assert.equal(width, height, 'source icon must be square');
    if (width === 1024) writeFileSync(join(base, 'app-icon.png'), primary);
    else save(base, 'app-icon.png', raster('a', width), width);
  }
  process.stdout.write(`Rendered three icon options, previews and contact sheet in ${out}\n`);
}
main(process.argv.slice(2));
