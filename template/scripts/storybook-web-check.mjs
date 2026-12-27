#!/usr/bin/env node
// Opens every story of the built Storybook website in Chrome and fails when one throws.
//   yarn storybook:web:build && yarn storybook:web:check [folder]
// Drives Chrome through its own debugging protocol, so no browser package is needed.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TABS = 4;
const STORY_TIMEOUT_MS = 15_000;
const CHROMES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`,
];
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

/** The Chrome to use: `CHROME_PATH`, or the first usual place that has one. */
export function findChrome(env = process.env, exists = existsSync) {
  const found = [env.CHROME_PATH, ...CHROMES].find((file) => file && exists(file));
  if (!found) {
    throw new Error('No Chrome found. Install it, or set CHROME_PATH to its program file.');
  }
  return found;
}

/** The stories in the `index.json` of a built Storybook. One with the tag `throws` has to fail. */
export function storiesOf(index) {
  return Object.values(index.entries)
    .filter((entry) => entry.type === 'story')
    .map(({ id, tags = [] }) => ({ id, throws: tags.includes('throws') }));
}

/** The file for a request, or undefined when it is outside the folder. */
export function fileFor(folder, url) {
  const { pathname } = new URL(url, 'http://localhost');
  const file = path.join(folder, decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
  return file.startsWith(folder + path.sep) ? file : undefined;
}

async function serve(folder) {
  const server = createServer(async (request, response) => {
    try {
      const file = fileFor(folder, request.url);
      const body = await readFile(file ?? '');
      const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
      response.writeHead(200, { 'content-type': type }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  return server;
}

/** Starts Chrome without a window, with a profile of its own that is deleted at the end. */
async function openChrome() {
  const profile = await mkdtemp(path.join(tmpdir(), 'storybook-check-'));
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`];
  // The container of a CI job has no sandbox for Chrome. It opens only our own files.
  const chrome = spawn(findChrome(), process.env.CI ? [...args, '--no-sandbox'] : args);
  const address = await new Promise((resolve, reject) => {
    let output = '';
    chrome.on('error', reject);
    chrome.on('exit', () => {
      reject(new Error(`Chrome did not start:\n${output}`));
    });
    chrome.stderr.on('data', (chunk) => {
      output += chunk;
      const match = /DevTools listening on (\S+)/.exec(output);
      if (match) {
        resolve(match[1]);
      }
    });
  });
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const close = async () => {
    const isGone = new Promise((resolve) => {
      chrome.on('exit', resolve);
    });
    socket.close();
    chrome.kill();
    await isGone;
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { socket, close };
}

/** Sends commands and hands out events, for all tabs over one connection. */
function connect(socket) {
  let lastId = 0;
  const waiting = new Map();
  const listeners = new Map();
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(data);
    if (id === undefined) {
      listeners.get(sessionId)?.(method, params);
    } else {
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      if (error) {
        reject(new Error(error.message));
      } else {
        resolve(result);
      }
    }
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      lastId += 1;
      waiting.set(lastId, { resolve, reject });
      socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
    });
  return { send, listen: (sessionId, listener) => listeners.set(sessionId, listener) };
}

// Null until Storybook has drawn the story and run everything that belongs to it.
const OUTCOME = `(() => {
  const { classList } = document.body ?? {};
  if (classList?.contains('sb-show-errordisplay')) {
    return document.querySelector('#error-message')?.textContent || 'Storybook shows an error';
  }
  if (classList?.contains('sb-show-nopreview')) return 'Storybook does not know this story';
  const { __STORYBOOK_PREVIEW__: storybook } = globalThis;
  return storybook?.currentRender?.phase === 'finished' ? '' : null;
})()`;

const pause = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** A tab that opens one story after another, and gives what went wrong with each. */
async function openTab({ send, listen }, origin) {
  // With one cache for all tabs, a tab that moves on cancels a file that another one waits for.
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  let thrown = [];
  listen(sessionId, (method, params) => {
    // The page is gone. What it still said, such as a cancelled download, is not about the next one.
    if (method === 'Runtime.executionContextsCleared') {
      thrown = [];
    }
    if (method === 'Runtime.exceptionThrown') {
      const { exception, text } = params.exceptionDetails;
      thrown.push(exception?.description ?? text);
    }
    // A tile catches the error of its example and shows it, and React writes it to the console.
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      thrown.push(params.args.map((arg) => arg.description ?? String(arg.value)).join(' '));
    }
  });
  await send('Runtime.enable', {}, sessionId);

  return async (id) => {
    await send('Page.navigate', { url: 'about:blank' }, sessionId);
    await send(
      'Page.navigate',
      { url: `${origin}/iframe.html?id=${id}&viewMode=story` },
      sessionId,
    );
    const end = Date.now() + STORY_TIMEOUT_MS;
    while (Date.now() < end) {
      const { result } = await send('Runtime.evaluate', { expression: OUTCOME }, sessionId);
      if (typeof result.value === 'string') {
        // What an effect throws comes a moment after the first picture.
        await pause(100);
        return result.value || thrown[0];
      }
      await pause(50);
    }
    return thrown[0] ?? 'It did not show in time';
  };
}

async function main() {
  const folder = path.resolve(process.argv[2] ?? 'storybook-static');
  const stories = storiesOf(JSON.parse(await readFile(path.join(folder, 'index.json'), 'utf8')));
  const total = stories.length;
  const server = await serve(folder);
  const { socket, close } = await openChrome();
  const problems = [];
  try {
    const connection = connect(socket);
    const origin = `http://127.0.0.1:${server.address().port}`;
    const work = async () => {
      const show = await openTab(connection, origin);
      for (let story = stories.shift(); story; story = stories.shift()) {
        const { id, throws } = story;
        const problem = await show(id);
        if (throws && !problem) {
          problems.push(`${id}\n    It has the tag 'throws', and nothing was thrown`);
        } else if (problem && !throws) {
          problems.push(`${id}\n    ${problem.split('\n').slice(0, 3).join('\n    ')}`);
        }
      }
    };
    await Promise.all(Array.from({ length: TABS }, work));
  } finally {
    await close();
    server.close();
  }
  if (total === 0) {
    throw new Error(`${folder} has no stories.`);
  }
  if (problems.length > 0) {
    throw new Error(`${problems.length} of ${total} stories fail:\n  ${problems.join('\n  ')}`);
  }
  console.log(`All ${total} stories open without an error.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
