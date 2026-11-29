#!/usr/bin/env node
// Static extraction guard: scan source/config/script text, including comments.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const skipped = new Set([
  'node_modules',
  'target',
  'dist',
  'dist-web',
  'dist-sea',
  'dashboard',
  '.data',
  'coverage',
  'binaries',
  'gen',
  '.git',
  '.kit-stage',
]);
const assets = new Set([
  '.md',
  '.mdx',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.icns',
  '.woff',
  '.woff2',
  '.ttf',
  '.zip',
  '.dmg',
  '.pdf',
]);
const ownPackages = new Set(['@rn-tempo/local-backend', '@rn-tempo/local-backend-app']);
const exemptionFile = 'boundary.exemptions.json';
const outside = (root, path) => {
  const rel = relative(root, path);
  return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel);
};

function* files(root, dir = root) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (skipped.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(root, path);
    else if (entry.isFile() || entry.isSymbolicLink()) {
      if (!assets.has(extname(entry.name))) yield path;
    }
  }
}

function violations(root, file, line) {
  const reasons = new Set();
  for (const match of line.matchAll(/@rn-tempo\/([a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*)/g)) {
    if (!ownPackages.has(match[0])) reasons.add('monorepo package');
  }
  // Relative literals also cover include!, require, extends, shell cd and path builders.
  for (const match of line.matchAll(/(?:\.\.?\/)+(?:[\w.@/-]+)?/g)) {
    if (outside(root, resolve(dirname(file), match[0]))) reasons.add('escaping relative path');
  }
  // Absolute host repository paths are forbidden; runtime API routes and /tmp remain valid.
  const repo = dirname(dirname(root));
  for (const match of line.matchAll(/\/[^\s'"`<>]+/g)) {
    if (repo !== sep && match[0].startsWith(`${repo}/`) && outside(root, match[0]))
      reasons.add('absolute repository path');
  }
  if (/(?:^|[^\w./-])(?:template|packages)\/(?=[\w.]|['"`\s])/.test(line))
    reasons.add('monorepo directory');
  // Bare script paths can name this tool's own scripts; traversal is checked above.
  for (const match of line.matchAll(/(?:^|[^\w./-])(scripts\/[\w./-]+)/g)) {
    if (
      ![dirname(file), root, join(root, 'engine'), join(root, 'app')].some((base) =>
        existsSync(resolve(base, match[1])),
      )
    )
      reasons.add('unresolved monorepo script path');
  }
  if (/\b(?:link|workspace):(?:\.{1,2}\/)/.test(line)) {
    for (const match of line.matchAll(/(?:link|workspace):([^\s'",}]+)/g)) {
      if (outside(root, resolve(dirname(file), match[1]))) reasons.add('external package link');
    }
  }
  // Docker resolves COPY/context against its build context, rather than the source file.
  if (
    /docker build .*\bapps\/local-backend\//.test(line) ||
    /\byarn workspaces focus\b/.test(line) ||
    /(?:^|\s)(?:WORKDIR \/repo|COPY \. \.|context: \.\.\/\.\.)/.test(line) ||
    /(?:\/repo\/|\bcd apps\/local-backend\/|dockerfile: apps\/local-backend\/)/.test(line) ||
    /[.]yarn\b|yarn[.]lock|[.]dockerignore/.test(line)
  )
    reasons.add('repository build context');
  return [...reasons];
}

function check(root) {
  const path = join(root, exemptionFile);
  const exemptions = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  if (
    !Array.isArray(exemptions) ||
    exemptions.some(
      (item) =>
        !item ||
        ['file', 'match', 'reason'].some(
          (key) => typeof item[key] !== 'string' || !item[key].trim(),
        ) ||
        isAbsolute(item.file) ||
        outside(root, resolve(root, item.file)),
    )
  ) {
    throw new Error(
      'exemptions must be an array of { file, match, reason } with local file paths and nonempty strings',
    );
  }
  const used = new Set();
  const errors = [];
  for (const file of files(root)) {
    const name = relative(root, file).split(sep).join('/');
    if (name === exemptionFile) continue;
    if (outside(root, realpathSync(file))) {
      errors.push(`${name}:1: symlink escapes boundary`);
      continue;
    }
    const content = readFileSync(file, 'utf8');
    if (content.includes('\0')) continue;
    content.split(/\r?\n/).forEach((line, index) => {
      const reasons = violations(root, file, line);
      if (!reasons.length) return;
      const matches = exemptions
        .map((item, id) => ({ item, id }))
        .filter(({ item }) => item.file === name && line.includes(item.match));
      if (matches.length) matches.forEach(({ id }) => used.add(id));
      else errors.push(`${name}:${index + 1}: ${reasons.join(', ')}: ${line.trim()}`);
    });
  }
  exemptions.forEach((item, id) => {
    if (!used.has(id))
      errors.push(`${exemptionFile}:${id + 1}: stale exemption: ${item.file}: ${item.match}`);
  });
  return errors;
}

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--root'))
    throw new Error('usage: check-boundary.mjs [--root <local-backend-dir>]');
  const root = realpathSync(
    resolve(args[1] ?? join(dirname(fileURLToPath(import.meta.url)), '..')),
  );
  const errors = check(root);
  if (errors.length) {
    process.stderr.write(`${errors.join('\n')}\n`);
    process.exitCode = 1;
  } else process.stdout.write('Boundary check passed.\n');
} catch (error) {
  process.stderr.write(`Boundary check failed: ${error.message}\n`);
  process.exitCode = 1;
}
