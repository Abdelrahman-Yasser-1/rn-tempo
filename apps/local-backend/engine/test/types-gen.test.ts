import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { BackendSchema, type BackendInput } from '../src/schema.ts';
import { generateTypes } from '../src/types-gen.ts';
import type { GeneratedTypes } from '../src/shared/admin-api.ts';

import { serve, stopAll, tempDir } from './helpers.ts';

afterEach(async () => {
  await stopAll();
});

const input: BackendInput = {
  name: 'shop',
  collections: [{ name: 'products', fields: [{ name: 'title', type: 'string', required: true }, { name: 'price', type: 'number' }] }],
  contentTypes: [{ name: 'article', fields: [{ name: 'title', type: 'text', required: true }] }],
  endpoints: [
    { id: 'products.list', type: 'crud', collection: 'products', action: 'list', method: 'GET', path: '/products' },
    { id: 'products.create', type: 'crud', collection: 'products', action: 'create', method: 'POST', path: '/products' },
    {
      id: 'pets.add',
      type: 'static',
      method: 'POST',
      path: '/pets/:kind',
      status: 201,
      body: { id: 1, name: 'Rex', tags: ['a'] },
      request: {
        body: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string', description: 'Ends a comment */ here' },
            size: { enum: ['s', 'm'] },
            'odd-key': { type: ['string', 'null'] },
            picks: { type: 'array', items: { oneOf: [{ type: 'string' }, { type: 'integer' }] } },
            meta: { type: 'object', additionalProperties: { type: 'number' } },
          },
        },
        query: { type: 'object', properties: { dry: { type: 'boolean' } } },
      },
    },
    {
      id: 'shapes.add',
      type: 'static',
      method: 'POST',
      path: '/shapes',
      body: {},
      request: { body: { oneOf: [{ type: 'object', required: ['r'], properties: { r: { type: 'number' } } }, { type: 'object', required: ['side'], properties: { side: { type: 'number' } } }] } },
    },
  ],
};

describe('T17.H4 TypeScript types', () => {
  it('has a type per collection, content type and operation, from the same document as the OpenAPI export', () => {
    const text = generateTypes(BackendSchema.parse(input));
    expect(text).toContain('export interface Products {');
    expect(text).toContain('export interface ProductsInput {');
    expect(text).toContain('export interface ContentArticle {');
    expect(text).toContain('export type ProductsCreateRequest = ProductsInput;');
    expect(text).toContain('export type ProductsCreateResponse = Products;');
    expect(text).toContain('export interface ProductsListQuery {');
    expect(text).toContain('export interface PetsAddParams {\n  kind: string;\n}');
    expect(text).toContain('export interface PetsAddQuery {\n  dry?: boolean;\n}');
    expect(text).toContain('  "odd-key"?: string | null;');
    expect(text).toContain('  size?: "s" | "m";');
    expect(text).toContain('  picks?: (string | number)[];');
    expect(text).toContain('    [key: string]: number;');
    expect(text).toContain('/** Ends a comment * / here */');
    expect(text).toContain('export type ShapesAddRequest = {\n  r: number;\n} | {\n  side: number;\n};');
    expect(text).toMatch(/export interface PetsAddResponse \{\n {2}id: number;\n {2}name: string;\n {2}tags: string\[\];\n\}/);
  });

  it('gives a deep schema up as unknown instead of following it forever', () => {
    let deep: Record<string, unknown> = { type: 'string' };
    for (let index = 0; index < 40; index += 1) deep = { type: 'object', properties: { next: deep } };
    const text = generateTypes(BackendSchema.parse({ name: 'deep', endpoints: [{ id: 'deep', type: 'static', method: 'POST', path: '/deep', body: {}, request: { body: deep } }] }));
    expect(text).toContain('next?: unknown;');
    expect(text).not.toContain('next?: string;');
  });

  it('writes a file that TypeScript accepts in strict mode', () => {
    const dir = tempDir();
    const file = join(dir, 'api-types.ts');
    writeFileSync(file, generateTypes(BackendSchema.parse(input)));
    const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
    expect(() => execFileSync(process.execPath, [tsc, '--noEmit', '--strict', '--target', 'es2022', '--skipLibCheck', file], { stdio: 'pipe', cwd: dir })).not.toThrow();
  });

  it('answers GET /__admin/types with the file', async () => {
    const { backend } = await serve(input);
    const answer = await fetch(`http://127.0.0.1:${String(backend.admin.port)}/__admin/types`, { headers: { authorization: `Bearer ${backend.admin.token}` } });
    expect(answer.status).toBe(200);
    const body = (await answer.json()) as GeneratedTypes;
    expect(body.fileName).toBe('api-types.ts');
    expect(body.text).toContain('export interface PetsAddRequest {');
  });
});
