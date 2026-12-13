import { closeSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { generateCode } from '../src/runner/codegen.ts';
import { parseCurl, toCurl } from '../src/runner/curl.ts';
import { MAX_BODY_FILE, RunnerFiles } from '../src/runner/files.ts';
import { CODE_TARGETS, parseRunnerRequest, type RunnerRequest } from '../src/runner/request.ts';
import { encodeBody, FILES_LOCAL_ONLY, sendOverNetwork } from '../src/runner/send.ts';
import { SecretStore } from '../src/secrets.ts';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);

function folder(): { files: RunnerFiles; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), 'runner-body-files-'));
  mkdirSync(join(dir, '.data'));
  mkdirSync(join(dir, 'fixtures'));
  writeFileSync(join(dir, 'fixtures', 'lamp.png'), PNG);
  writeFileSync(join(dir, 'fixtures', 'notes.bin'), Buffer.from([0, 1, 2, 3, 255]));
  return { dir, files: new RunnerFiles({ dir, dataDir: join(dir, '.data'), secrets: new SecretStore(join(dir, '.data')), baseUrl: () => '' }) };
}

let server: Server | undefined;
afterEach(async () => {
  await new Promise<void>((resolve) => (server === undefined ? resolve() : server.close(() => resolve())));
  server = undefined;
});

/** A server that answers with what it was sent: the Content-Type and the body, base64. */
async function echo(): Promise<string> {
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      response.setHeader('content-type', 'application/json');
      response.end(JSON.stringify({ type: request.headers['content-type'], body: Buffer.concat(chunks).toString('base64') }));
    });
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${String((server?.address() as AddressInfo).port)}/upload`;
}

describe('files a request sends', () => {
  it('reads a file inside the backend folder', () => {
    const { files } = folder();
    expect(files.bodyFile('fixtures/lamp.png')).toEqual({ bytes: PNG, name: 'lamp.png' });
  });

  it('refuses paths outside the folder, hidden files, links, folders and files over 25 MB', () => {
    const { files, dir } = folder();
    writeFileSync(join(dir, '.env'), 'TOKEN=1');
    writeFileSync(join(dir, '.data', 'secrets.json'), '{}');
    symlinkSync(join(dir, 'fixtures', 'lamp.png'), join(dir, 'fixtures', 'link.png'));
    const big = openSync(join(dir, 'fixtures', 'big.bin'), 'w');
    ftruncateSync(big, MAX_BODY_FILE + 1);
    closeSync(big);
    expect(() => files.bodyFile('../outside.txt')).toThrow('not a path inside the backend folder');
    expect(() => files.bodyFile('/etc/passwd')).toThrow('not a path inside the backend folder');
    expect(() => files.bodyFile('fixtures\\lamp.png')).toThrow('not a path inside the backend folder');
    expect(() => files.bodyFile('.env')).toThrow('hidden');
    expect(() => files.bodyFile('.data/secrets.json')).toThrow('hidden');
    expect(() => files.bodyFile('fixtures/link.png')).toThrow('link');
    expect(() => files.bodyFile('fixtures')).toThrow('is not a file');
    expect(() => files.bodyFile('fixtures/missing.png')).toThrow('There is no file');
    expect(() => files.bodyFile('fixtures/big.bin')).toThrow('larger than 25 MB');
  });

  it('sends a binary body with the type of its bytes, or the type the request gives', () => {
    const { files } = folder();
    const png = encodeBody({ method: 'PUT', url: 'http://x.test', headers: [], body: { kind: 'file', file: 'fixtures/lamp.png' } }, files.bodyFiles);
    expect(png.bytes).toEqual(PNG);
    expect(png.headers).toEqual([{ name: 'Content-Type', value: 'image/png' }]);
    const given = encodeBody({ method: 'PUT', url: 'http://x.test', headers: [{ name: 'content-type', value: 'application/x-thing' }], body: { kind: 'file', file: 'fixtures/notes.bin' } }, files.bodyFiles);
    expect(given.headers).toEqual([{ name: 'content-type', value: 'application/x-thing' }]);
  });

  it('puts a form file field in the multipart body with its name and type', () => {
    const { files } = folder();
    const encoded = encodeBody(
      { method: 'POST', url: 'http://x.test', headers: [], body: { kind: 'form', fields: [{ name: 'title', value: 'Lamp' }, { name: 'photo', file: 'fixtures/lamp.png' }] } },
      files.bodyFiles,
    );
    const text = encoded.bytes?.toString('latin1') ?? '';
    expect(text).toContain('Content-Disposition: form-data; name="title"\r\n\r\nLamp\r\n');
    expect(text).toContain('Content-Disposition: form-data; name="photo"; filename="lamp.png"\r\nContent-Type: image/png\r\n\r\n');
    expect(encoded.bytes?.includes(PNG)).toBe(true);
  });

  it('refuses a file where files are not read (a team server)', () => {
    expect(() => encodeBody({ method: 'PUT', url: 'http://x.test', headers: [], body: { kind: 'file', file: 'fixtures/lamp.png' } })).toThrow(FILES_LOCAL_ONLY);
    expect(() => encodeBody({ method: 'POST', url: 'http://x.test', headers: [], body: { kind: 'form', fields: [{ name: 'photo', file: 'a.png' }] } })).toThrow(FILES_LOCAL_ONLY);
  });

  it('sends the file over the network', async () => {
    const { files } = folder();
    const url = await echo();
    const response = await sendOverNetwork({ method: 'POST', url, headers: [], body: { kind: 'file', file: 'fixtures/notes.bin' } }, {}, { allowPrivate: true, requireHttps: false }, undefined, files.bodyFiles);
    const echoed = JSON.parse(response.body) as { type: string; body: string };
    expect(echoed).toEqual({ type: 'application/octet-stream', body: Buffer.from([0, 1, 2, 3, 255]).toString('base64') });
  });

  it('takes a file body in a request, and reads and writes it as cURL', () => {
    const parsed = parseRunnerRequest({ method: 'put', url: 'http://x.test', headers: [], body: { kind: 'file', file: 'fixtures/lamp.png' } });
    expect(parsed).toMatchObject({ ok: true, request: { method: 'PUT', body: { kind: 'file', file: 'fixtures/lamp.png' } } });
    expect(() => encodeBody({ method: 'PUT', url: 'http://x.test', headers: [], body: { kind: 'file', file: ' ' } })).toThrow('Write the path of the file');
    const fromCurl = parseCurl(`curl -X PUT https://x.test/upload -H 'Content-Type: image/png' --data-binary @fixtures/lamp.png`);
    expect(fromCurl.request.body).toEqual({ kind: 'file', file: 'fixtures/lamp.png' });
    expect(fromCurl.warnings[0]).toContain('fixtures/lamp.png');
    expect(toCurl(fromCurl.request)).toContain('--data-binary @fixtures/lamp.png');
    expect(parseCurl(toCurl(fromCurl.request)).request).toEqual(fromCurl.request);
    expect(parseCurl(`curl https://x.test -d a=1 --data-binary @x.bin`).request.body).toMatchObject({ kind: 'text' });
  });

  it('writes the file body in every language', () => {
    const request: RunnerRequest = { method: 'PUT', url: 'https://x.test/upload', headers: [{ name: 'Content-Type', value: 'image/png' }], body: { kind: 'file', file: 'fixtures/lamp.png' } };
    for (const target of CODE_TARGETS) expect(generateCode(request, target).code, target).toContain('fixtures/lamp.png');
    expect(generateCode(request, 'python').code).toContain('data=open("fixtures/lamp.png", "rb")');
    expect(generateCode(request, 'kotlin').code).toContain('File("fixtures/lamp.png").asRequestBody("image/png".toMediaType())');
    expect(generateCode(request, 'dart').code).toMatch(/^import 'dart:io';\nimport 'package:http\/http.dart' as http;/);
  });
});
