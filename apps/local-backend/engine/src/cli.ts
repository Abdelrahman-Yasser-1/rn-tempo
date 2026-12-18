#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { BRAND } from './brand.ts';
import { createCerts, lanAddress, realRunner } from './shared/certs.ts';

import { FolderTrust } from './folder-trust.ts';
import { startBackend } from './app.ts';
import { checkContract, formatReport, parseOpenApi } from './contract.ts';
import { formatImport, importFromCli } from './import/cli-import.ts';
import { exportFromCli } from './export/cli-export.ts';
import { expectFromFiles } from './expect-cli.ts';
import { runFromCli } from './run-cli.ts';
import { formatRunReport, junitReport } from './runner/collection.ts';
import { formatExpectationReport } from './shared/expectations.ts';
import { exportSnapshot, importSnapshot } from './snapshot.ts';
import { generateTypes } from './types-gen.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { readDefinitionText, createBackend, presetDefinition, PRESETS, prepareDataDir, type Preset } from './folder.ts';
import { nextFreePort, portFree } from './free-port.ts';
import { DefinitionError } from './schema.ts';
import { trustAndroid, trustIos, trustMac } from './trust.ts';
import { BackendRegistry } from './hub-backends.ts';
import { ownerCommand, serverCommand, type ServerArgs } from './team-cli.ts';
import { defaultBackendsDir, startWeb } from './web.ts';
import { parseProfile, parseToolList, type McpProfile } from './mcp/permissions.ts';
import { runMcpStdio } from './mcp/stdio.ts';
import { MCP_TOOLS } from './mcp/tools.ts';

const USAGE = `${BRAND.packages.cliUsageName}: serve a ${BRAND.product.name} folder

  ${BRAND.packages.cliUsageName} create <dir> [--name <name>] [--preset empty|crud-starter|products|tempo-template|shop-demo] [--port <n>]
  ${BRAND.packages.cliUsageName} certs  <dir>            create an HTTPS certificate with mkcert (never changes a trust store)
  ${BRAND.packages.cliUsageName} check  <dir> --openapi <file> [--json]   compare the backend with an OpenAPI file (exit 1 on differences)
  ${BRAND.packages.cliUsageName} types  <dir> [--out <file>]   TypeScript types for an app that calls the backend (stdout, or the file)
  ${BRAND.packages.cliUsageName} expect <dir> --file <expectations.json> [--since <iso>] [--json]   check the requests the backend logged against expected ones (exit 1 when one fails)
  ${BRAND.packages.cliUsageName} import <dir> --from <file|url> [--name <name>] [--preview]   create or update a backend from an OpenAPI 3.x or Swagger 2.0 file, a Postman, Insomnia or Bruno collection, a Mockoon environment, a HAR file or cURL commands (--openapi works too)
  ${BRAND.packages.cliUsageName} export <dir> --to openapi|postman [--out <file>] [--base-url <url>]   write the backend as an OpenAPI document or a Postman collection (stdout without --out)
  ${BRAND.packages.cliUsageName} run    <dir> <collection> [--env <name>] [--var name=value]... [--base-url <url>] [--junit <file>] [--json]
                              run a collection's saved requests in order (exit 1 when one fails: no answer or a status of 400 or more);
                              --env defaults to Local, whose baseUrl is the address serve uses unless --base-url says otherwise
  ${BRAND.packages.cliUsageName} snapshot export <dir> <file.zip>
  ${BRAND.packages.cliUsageName} snapshot import <file.zip> <dir> [--no-certs]   into a new or empty folder
  ${BRAND.packages.cliUsageName} trust  mac | ios [--device <udid>] | android [--serial <id>]   add the mkcert CA to a trust store (explicit)
  ${BRAND.packages.cliUsageName} web    [--backends-dir <dir>] [--admin-port <n>] [--no-open]   the dashboard in a browser, for several backends
  ${BRAND.packages.cliUsageName} server [--data-dir <dir>] [--backends-dir <dir>] [--port <n>] [--trust-proxy [private|<cidr,...>]] [--audit-days <n>] [--public-origin <origin>] [--allow-private-import-urls]
                              the team server: accounts, roles, API keys and an audit log, for Docker behind Caddy
  ${BRAND.packages.cliUsageName} server owner create --email <email> [--name <name>] [--password-stdin]
  ${BRAND.packages.cliUsageName} server owner reset-password --email <email> [--password-stdin] [--reset-totp]
  ${BRAND.packages.cliUsageName} mcp    [<dir>] [--backend <name>] [--profile read-only|standard|full] [--disable-tools <a,b>]
                              MCP over stdio for an AI agent: attaches to a running backend, or serves <dir> itself
  ${BRAND.packages.cliUsageName} serve  <dir> [--port <n>] [--http] [--admin-port <n>] [--no-watch] [--parent-stdin] [--test-mode] [--seed <text>] [--mcp-port <n>] [--no-mcp]
                              [--mcp-profile read-only|standard|full] [--mcp-disable-tools <a,b>]

With no command (for example \`npx ${BRAND.packages.engine}\`) the engine runs \`web\`: it prints a one-time login code, opens
http://127.0.0.1:<port>/login and serves the dashboard on 127.0.0.1 only. Backends live in --backends-dir
(default ~/.tempo-local-backend/backends).

--test-mode turns every delay, throttle and timeout off (and fixes {{now}} and the random values); a request can opt back in
with the header x-tempo-test-delays: 1.
--seed <text> makes random choices (random delays, {{random.int}}, {{fake.*}} and a random response rotation) repeat.

serve prints one JSON line on stdout when it is ready, with the admin port and its token.
That line is the only place the token appears. serve also opens the MCP endpoint on 127.0.0.1 (--no-mcp turns it off);
clients need the token in ~/.tempo-local-backend/mcp/token.

MCP profiles: read-only (the default) reads; standard also makes changes that a snapshot undoes; full also deletes,
sets handler code and calls hosts outside the backend. An automatic snapshot is saved before each batch of changes.
mcp --profile, attached to a running backend, can only narrow what that backend allows.
`;

const err = (line: string): void => void process.stderr.write(`${line}\n`);

/** `--profile` and `--disable-tools`, checked: an unknown tool name is a typo, not a no-op. */
function mcpLimits(profile: string | undefined, disable: string | undefined): { profile?: McpProfile; disableTools?: string[] } {
  const known = new Set(MCP_TOOLS.map((tool) => tool.name));
  const names = disable === undefined ? [] : parseToolList(disable);
  const unknown = names.filter((name) => !known.has(name));
  if (unknown.length > 0) throw new DefinitionError(`Unknown MCP tool${unknown.length === 1 ? '' : 's'}: ${unknown.join(', ')}. Tools: ${[...known].join(', ')}.`);
  return { ...(profile === undefined ? {} : { profile: parseProfile(profile) }), ...(names.length === 0 ? {} : { disableTools: names }) };
}

async function serve(dir: string, values: { port?: string | undefined; http?: boolean | undefined; 'admin-port'?: string | undefined; 'no-watch'?: boolean | undefined; 'parent-stdin'?: boolean | undefined; 'require-trust'?: boolean | undefined; 'test-mode'?: boolean | undefined; seed?: string | undefined; 'mcp-port'?: string | undefined; 'no-mcp'?: boolean | undefined; 'mcp-profile'?: string | undefined; 'mcp-disable-tools'?: string | undefined }): Promise<void> {
  const mcpPort = values['mcp-port'] === undefined ? undefined : Number(values['mcp-port']);
  if (mcpPort !== undefined && !(Number.isInteger(mcpPort) && mcpPort >= 0 && mcpPort <= 65_535)) throw new DefinitionError('--mcp-port must be a number from 0 to 65535.');
  const running = await startBackend(dir, {
    requireTrust: values['require-trust'] === true,
    ...(values['no-mcp'] === true ? {} : { mcp: { ...(mcpPort === undefined ? {} : { port: mcpPort }), ...mcpLimits(values['mcp-profile'], values['mcp-disable-tools']) } }),
    ...(values.port === undefined ? {} : { port: Number(values.port) }),
    ...(values.http === true ? { https: false } : {}),
    ...(values['admin-port'] === undefined ? {} : { adminPort: Number(values['admin-port']) }),
    ...(values['no-watch'] === true ? { watch: false } : {}),
    ...(values['test-mode'] === true ? { testMode: true } : {}),
    ...(values.seed === undefined ? {} : { seed: values.seed }),
  }).catch(async (error: unknown) => {
    if ((error as { code?: string }).code !== 'EADDRINUSE') throw error;
    // A port in use is the common first-run failure: say which port is free, in words and as one JSON line the app reads.
    const tried = values.port === undefined ? readDefinitionText(join(resolve(dir), 'backend.json')).definition.port : Number(values.port);
    const suggestedPort = await nextFreePort(tried + 1).catch(() => undefined);
    process.stdout.write(`${JSON.stringify({ event: 'error', code: 'EADDRINUSE', port: tried, ...(suggestedPort === undefined ? {} : { suggestedPort }) })}\n`);
    throw new DefinitionError(`Port ${String(tried)} is already in use.${suggestedPort === undefined ? '' : ` Port ${String(suggestedPort)} is free: start with --port ${String(suggestedPort)}.`}`);
  });
  if (running.notice !== undefined) err(running.notice);
  err(`${running.engine.definition.name}: ${running.scheme}://localhost:${running.port}  (docs at /__docs)`);
  process.stdout.write(
    `${JSON.stringify({
      event: 'ready',
      name: running.engine.definition.name,
      scheme: running.scheme,
      port: running.port,
      admin: running.admin,
      ...(running.mcp === undefined ? {} : { mcp: running.mcp }),
      ...(running.notice === undefined ? {} : { notice: running.notice }),
    })}\n`,
  );
  const stop = (): void => void running.stop().then(() => process.exit(0));
  // The desktop app keeps our stdin open; when it dies the pipe closes and the engine stops instead of lingering.
  if (values['parent-stdin'] === true) {
    process.stdin.on('end', stop);
    process.stdin.on('close', stop);
    process.stdin.resume();
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

/** Opens an address in the default browser. Best effort: when it fails the printed address still works. */
function openBrowser(url: string): void {
  const [command, args]: [string, string[]] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try {
    const child = spawn(command, args, { stdio: 'ignore', detached: true });
    child.on('error', () => undefined);
    child.unref();
  } catch {
    // No browser to open.
  }
}

async function web(values: { 'backends-dir'?: string | undefined; 'admin-port'?: string | undefined; 'no-open'?: boolean | undefined }): Promise<void> {
  const backendsDir = resolve(values['backends-dir'] ?? defaultBackendsDir());
  const adminPort = values['admin-port'] === undefined ? undefined : Number(values['admin-port']);
  if (adminPort !== undefined && !(Number.isInteger(adminPort) && adminPort >= 0 && adminPort <= 65_535)) throw new DefinitionError('--admin-port must be a number from 0 to 65535.');
  const registry = new BackendRegistry(backendsDir);
  const running = await startWeb({ host: registry, ...(adminPort === undefined ? {} : { adminPort }) });
  const say = (line = ''): void => void process.stdout.write(`${line}\n`);
  say(BRAND.product.webTitle);
  say(`  Dashboard:   ${running.url}`);
  say(`  Login code:  ${running.loginCode}   (works once, valid for 10 minutes; paste it on the page)`);
  say(`  Backends in: ${backendsDir}`);
  say('  The dashboard listens on 127.0.0.1 only. Stop with Ctrl+C.');
  if (values['no-open'] !== true) openBrowser(running.url);
  const stop = (): void => void Promise.all([running.stop(), registry.stopAll()]).then(() => process.exit(0));
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

/** `mcp`: stdout carries the protocol only, so every message for a person goes to stderr. */
async function mcp(dir: string | undefined, values: { backend?: string | undefined; profile?: string | undefined; 'disable-tools'?: string | undefined }): Promise<void> {
  // A named agent's token comes from the environment, so it never shows in a process list.
  const agentToken = process.env.TEMPO_MCP_TOKEN;
  const session = await runMcpStdio({
    ...(agentToken === undefined || agentToken === '' ? {} : { token: agentToken }),
    ...(dir === undefined ? {} : { dir: resolve(dir) }),
    ...(values.backend === undefined ? {} : { backend: values.backend }),
    ...mcpLimits(values.profile, values['disable-tools']),
  });
  err(`${BRAND.packages.cliUsageName} mcp: ${session.mode === 'attach' ? 'attached to' : 'serving'} ${session.name}`);
  const stop = (): void => void session.close().then(() => process.exit(0));
  process.stdin.once('end', stop);
  process.stdin.once('close', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

/** `--trust-proxy` alone means `--trust-proxy private` (the loopback and private ranges: a proxy on the Docker network). */
function withProxyDefault(args: string[]): string[] {
  return args.flatMap((arg, index) => (arg === '--trust-proxy' && (args[index + 1] === undefined || args[index + 1]?.startsWith('-') === true) ? [arg, 'private'] : [arg]));
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    args: withProxyDefault(process.argv.slice(2)),
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      preset: { type: 'string' },
      port: { type: 'string' },
      'admin-port': { type: 'string' },
      openapi: { type: 'string' },
      out: { type: 'string' },
      from: { type: 'string' },
      file: { type: 'string' },
      since: { type: 'string' },
      env: { type: 'string' },
      var: { type: 'string', multiple: true },
      'base-url': { type: 'string' },
      to: { type: 'string' },
      junit: { type: 'string' },
      json: { type: 'boolean' },
      preview: { type: 'boolean' },
      'allow-private-import-urls': { type: 'boolean' },
      'no-certs': { type: 'boolean' },
      http: { type: 'boolean' },
      'no-watch': { type: 'boolean' },
      'parent-stdin': { type: 'boolean' },
      'require-trust': { type: 'boolean' },
      'test-mode': { type: 'boolean' },
      seed: { type: 'string' },
      'backends-dir': { type: 'string' },
      'no-open': { type: 'boolean' },
      'data-dir': { type: 'string' },
      host: { type: 'string' },
      'trust-proxy': { type: 'string' },
      'audit-days': { type: 'string' },
      'public-origin': { type: 'string' },
      email: { type: 'string' },
      'password-stdin': { type: 'boolean' },
      'reset-totp': { type: 'boolean' },
      device: { type: 'string' },
      serial: { type: 'string' },
      backend: { type: 'string' },
      'mcp-port': { type: 'string' },
      'no-mcp': { type: 'boolean' },
      'mcp-profile': { type: 'string' },
      'mcp-disable-tools': { type: 'string' },
      profile: { type: 'string' },
      'disable-tools': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [command = 'web', dir] = positionals;
  if (values.help !== true && command === 'web') return web(values);
  if (values.help !== true && command === 'mcp') return mcp(dir, values);
  if (values.help !== true && command === 'server') return dir === 'owner' ? ownerCommand(positionals[2], values as ServerArgs) : serverCommand(values as ServerArgs);
  if (values.help === true || dir === undefined) {
    process.stdout.write(USAGE);
    process.exit(values.help === true ? 0 : 1);
  }
  const root = resolve(dir);
  switch (command) {
    case 'create': {
      const preset = values.preset ?? 'empty';
      if (!(PRESETS as readonly string[]).includes(preset)) throw new DefinitionError(`Unknown preset "${preset}". Use ${PRESETS.join(' or ')}.`);
      const port = values.port === undefined ? undefined : Number(values.port);
      if (port !== undefined && !(Number.isInteger(port) && port >= 1 && port <= 65_535)) throw new DefinitionError('--port must be a number from 1 to 65535.');
      const name = values.name ?? root.split('/').pop() ?? 'backend';
      // Without --port the preset's own port is kept when it is free; when something listens on it, the next free one is used.
      const presetPort = presetDefinition(name, preset as Preset).port ?? 8443;
      const chosen = port ?? (await portFree(presetPort) ? presetPort : await nextFreePort(presetPort + 1));
      createBackend(root, { name, preset: preset as Preset, port: chosen });
      new FolderTrust(root).set(true);
      err(`Created ${join(root, 'backend.json')}`);
      if (chosen !== presetPort && port === undefined) err(`Port ${String(presetPort)} is already in use, so ${name} uses port ${String(chosen)}.`);
      process.stdout.write(`${JSON.stringify({ event: 'created', path: join(root, 'backend.json'), port: chosen, ...(chosen !== presetPort && port === undefined ? { requestedPort: presetPort } : {}) })}\n`);
      return;
    }
    case 'certs': {
      const outDir = join(prepareDataDir(root), 'certs');
      createCerts({ outDir, extraHosts: [], install: false, lan: lanAddress() }, realRunner, () => undefined);
      err(`Certificate written to ${outDir}. The local CA is in \`mkcert -CAROOT\`; nothing was added to a trust store.`);
      return;
    }
    case 'check': {
      if (values.openapi === undefined) throw new DefinitionError('check needs --openapi <file>.');
      let text: string;
      try {
        text = readFileSync(resolve(values.openapi), 'utf8');
      } catch {
        throw new DefinitionError(`Cannot read ${values.openapi}.`);
      }
      const report = checkContract(readDefinitionText(join(root, 'backend.json')).definition, parseOpenApi(text, values.openapi));
      process.stdout.write(values.json === true ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report));
      process.exit(report.ok ? 0 : 1);
      return;
    }
    case 'types': {
      const text = generateTypes(readDefinitionText(join(root, 'backend.json')).definition);
      if (values.out === undefined) process.stdout.write(text);
      else {
        writeFileSync(resolve(values.out), text);
        process.stdout.write(`Wrote ${values.out}.\n`);
      }
      return;
    }
    case 'expect': {
      if (values.file === undefined) throw new DefinitionError('expect needs --file <expectations.json>.');
      const report = expectFromFiles(root, values.file, values.since);
      if (report.skipped > 0) err(`${String(report.skipped)} lines of the request files could not be read and were left out.`);
      process.stdout.write(values.json === true ? `${JSON.stringify({ ok: report.ok, results: report.results }, null, 2)}\n` : `${String(report.checked)} logged requests read.\n${formatExpectationReport(report)}`);
      process.exit(report.ok ? 0 : 1);
      return;
    }
    case 'import': {
      const source = values.from ?? values.openapi;
      if (source === undefined) throw new DefinitionError('import needs --from <file|url>.');
      const preview = values.preview === true;
      const result = await importFromCli(root, source, { preview, ...(values.name === undefined ? {} : { name: values.name }) });
      process.stdout.write(formatImport(result, preview));
      if (!preview) err(`${result.created ? 'Created' : 'Updated'} ${join(root, 'backend.json')}`);
      return;
    }
    case 'export': {
      const output = exportFromCli(root, { to: values.to, baseUrl: values['base-url'] });
      if (values.out === undefined) process.stdout.write(output);
      else {
        writeFileSync(resolve(values.out), output);
        err(`Wrote ${resolve(values.out)}`);
      }
      return;
    }
    case 'run': {
      // `run <dir> <collection>`: here the collection is the second positional.
      const collection = positionals[2];
      if (collection === undefined) throw new DefinitionError('run needs a collection, like `run <dir> Shop` or `run <dir> "Shop/Orders"`.');
      const report = await runFromCli(root, collection, { environment: values.env, vars: values.var, baseUrl: values['base-url'] });
      if (values.junit !== undefined) writeFileSync(resolve(values.junit), junitReport(report));
      process.stdout.write(values.json === true ? `${JSON.stringify(report, null, 2)}\n` : formatRunReport(report));
      process.exit(report.failed === 0 && report.passed > 0 ? 0 : 1); // a run of only skipped live requests checked nothing
      return;
    }
    case 'snapshot': {
      // `snapshot export <dir> <file>` and `snapshot import <file> <dir>`: here `dir` is the sub-command.
      const [, sub, one, two] = positionals;
      if (sub === 'export' && one !== undefined && two !== undefined) {
        await exportSnapshot({ dir: resolve(one) }, resolve(two));
        err(`Snapshot written to ${resolve(two)} (no secrets or certificates are in it).`);
        return;
      }
      if (sub === 'import' && one !== undefined && two !== undefined) {
        const target = resolve(two);
        const result = await importSnapshot(resolve(one), target);
        err(`Imported ${String(result.files)} files into ${target}.`);
        err('The backend gets a new JWT secret when it is served (old tokens stop working) and has no sign-in sessions.');
        if (values['no-certs'] !== true) {
          try {
            createCerts({ outDir: join(prepareDataDir(target), 'certs'), extraHosts: [], install: false, lan: lanAddress() }, realRunner, () => undefined);
            err('New certificate written to .data/certs (nothing was added to a trust store).');
          } catch (error) {
            err(`No certificate was made (${error instanceof Error ? error.message.split('\n')[0] : 'mkcert failed'}). Run \`certs\` later.`);
          }
        }
        return;
      }
      process.stdout.write(USAGE);
      process.exit(1);
      return;
    }
    case 'trust': {
      // `trust <mac|ios|android>`: here `dir` is the sub-command. Each one changes a trust store only when named.
      const say = (line = ''): void => void process.stdout.write(`${line}\n`);
      if (dir === 'mac') trustMac(realRunner, say);
      else if (dir === 'ios') trustIos(realRunner, say, values.device);
      else if (dir === 'android') trustAndroid(realRunner, say, values.serial);
      else {
        process.stdout.write(USAGE);
        process.exit(1);
      }
      return;
    }
    case 'serve':
      return serve(root, values);
    default:
      process.stdout.write(USAGE);
      process.exit(1);
  }
}

main().catch((error: unknown) => {
  err(`${BRAND.packages.cliUsageName}: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
