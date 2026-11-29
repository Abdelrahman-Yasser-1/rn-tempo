import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { expect, it } from 'vitest';

// Catches invalid encoding, lost transparency, missing variants and unstable renders.
it('AC-1: renders deterministic, text-free RGBA icon options and size previews', () => {
  const dir = mkdtempSync(join(tmpdir(), 'app-icons-'));
  const script = resolve(import.meta.dirname, '../../scripts/make-icon.mjs');
  try {
    for (const run of ['first', 'second']) {
      const result = spawnSync(process.execPath, [script, '--out', join(dir, run)], { encoding: 'utf8' });
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
    }
    const first = join(dir, 'first');
    for (const file of readdirSync(first, { recursive: true })) {
      if (typeof file === 'string' && /\.(png|svg)$/.test(file)) {
        expect(readFileSync(join(first, file))).toEqual(readFileSync(join(dir, 'second', file)));
      }
    }
    for (const option of ['a', 'b', 'c']) {
      const png = readFileSync(join(first, `app-icon-${option}.png`));
      expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(png.readUInt32BE(16)).toBe(1024);
      expect(png.readUInt32BE(20)).toBe(1024);
      expect([...png.subarray(24, 29)]).toEqual([8, 6, 0, 0, 0]);
      const chunks: Buffer[] = [];
      let ended = false;
      for (let offset = 8; offset < png.length;) {
        const length = png.readUInt32BE(offset);
        const type = png.toString('ascii', offset + 4, offset + 8);
        if (type === 'IDAT') chunks.push(png.subarray(offset + 8, offset + 8 + length));
        if (type === 'IEND') ended = true;
        offset += length + 12;
      }
      expect(ended).toBe(true);
      const raw = inflateSync(Buffer.concat(chunks));
      expect(raw.length).toBe(1024 * (1024 * 4 + 1));
      // The encoder deliberately uses PNG filter 0 on each row.
      for (let y = 0; y < 1024; y++) expect(raw[y * 4097]).toBe(0);
      expect(raw[4]).toBe(0);
      expect(raw[512 * 4097 + 1 + 512 * 4 + 3]).toBe(255);
      expect(readFileSync(join(first, `app-icon-${option}.svg`), 'utf8')).not.toMatch(/<\s*(?:[\w-]+:)?text\b/i);
    }
    for (const size of [16, 32, 128]) {
      const png = readFileSync(join(first, 'previews', `app-icon-a-${size}.png`));
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
    }
    expect(readFileSync(join(first, 'contact-sheet.png')).readUInt32BE(16)).toBe(1536);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);
