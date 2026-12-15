import { once } from 'node:events';
import { IncomingMessage, ServerResponse, type IncomingHttpHeaders } from 'node:http';
import { Socket } from 'node:net';
import { PassThrough } from 'node:stream';
import { createPublicHandler } from '../src/server.ts';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createAdminServer } from '../src/admin.ts';
import { Engine, type EngineOptions } from '../src/engine.ts';
import { openBackend } from '../src/folder.ts';
import { Manager } from '../src/manager.ts';
import type { BackendInput } from '../src/schema.ts';
import type { RequestCtx } from '../src/http.ts';
import { tempDir } from './helpers.ts';

export function context(path: string, method = 'GET', body?: unknown): RequestCtx {
  return { path, method, url: path, query: new URLSearchParams(), headers: {}, bodyText: body === undefined ? '' : JSON.stringify(body), ip: '127.0.0.1' };
}

export function fixture(definition: BackendInput, options: EngineOptions = {}, dir = tempDir()) {
  writeFileSync(join(dir, 'backend.json'), JSON.stringify(definition));
  const engine = Engine.start(openBackend(dir), options);
  const manager = new Manager(engine, { watch: false });
  const admin = createAdminServer(manager);
  return { engine, dir, manager, call: async (path: string, method = 'GET', body?: unknown) => {
    const route = admin.routes.find((candidate) => candidate.pattern === path && candidate.method === method);
    if (route === undefined) throw new Error(`No admin route ${method} ${path}`);
    return route.handler(context(path, method, body), {});
  } };
}

/** Runs the real public HTTP handler with Node request/response streams, without binding a port. */
export async function publicRequest(engine: Engine, path: string, headers: IncomingHttpHeaders = {}, method = 'GET') {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  req.url = path;
  req.method = method;
  req.headers = headers;
  const res = new ServerResponse(req);
  const output = new PassThrough();
  let wire = '';
  output.on('data', (chunk: Buffer) => { wire += chunk.toString(); });
  res.assignSocket(output as unknown as Socket);
  const finished = once(res, 'finish');
  createPublicHandler(engine, () => false)(req, res);
  req.push(null);
  await finished;
  return { status: res.statusCode, headers: res.getHeaders(), wire };
}
