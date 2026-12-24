import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { getSection, parseSession, readCurrent, serializeSession, setSection } from '../lib.mjs';
import { REDACTED, redact } from '../redact.mjs';
import { appendPrompt, formatPrompt, startSession, stopSession, trailersFor } from '../session.mjs';

// Built at runtime so secret scanners don't flag the test fixture itself.
const FAKE_AWS_KEY = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('');

const here = path.dirname(fileURLToPath(import.meta.url));
const sh = (cwd, cmd, args) => execFileSync(cmd, args, { cwd, encoding: 'utf8' }).trim();

/** Runs an entry script the way a hook (JSON on stdin) or a person (empty stdin) does. */
function runScript(name, args = [], { input = '', env = {} } = {}) {
  const result = spawnSync(process.execPath, [path.join(here, '..', name), ...args], {
    encoding: 'utf8',
    input,
    env: { ...process.env, ...env },
  });
  assert.equal(result.status, 0, result.stderr);
  return result;
}

const readLog = (dir, current) => parseSession(readFileSync(path.join(dir, current.file), 'utf8'));

function tempRepo() {
  const dir = mkdtempSync(path.join(tmpdir(), 'ai-log-'));
  sh(dir, 'git', ['init', '-q', '-b', 'main']);
  sh(dir, 'git', ['config', 'user.name', 'Test User']);
  sh(dir, 'git', ['config', 'user.email', 'test@example.com']);
  sh(dir, 'git', ['commit', '-q', '--allow-empty', '-m', 'chore(repo): init']);
  process.env.AI_LOG_ROOT = dir;
  return dir;
}

describe('redact', () => {
  it('masks tokens, keys and emails', () => {
    const input = [
      'token=abc123',
      'Authorization: Bearer xyz.abc',
      'jwt eyJhbGciOi.eyJzdWIiOi.SflKxwRJSM',
      `aws ${FAKE_AWS_KEY}`,
      'mail me at jane.doe@acme.io',
      'api_key: sk-abcdefghijklmnopqrstuvwxyz',
    ].join('\n');
    const out = redact(input);
    assert.match(out, /token=\[REDACTED\]/);
    for (const secret of [
      'abc123',
      'xyz.abc',
      'eyJhbGciOi',
      FAKE_AWS_KEY,
      'jane.doe@acme.io',
      'sk-abcdef',
    ]) {
      assert.ok(!out.includes(secret), `leaked ${secret}`);
    }
  });

  it('masks private key blocks and applies extra patterns', () => {
    const key = '-----BEGIN RSA PRIVATE KEY-----\nMIIE\nabc\n-----END RSA PRIVATE KEY-----';
    assert.equal(redact(key), REDACTED);
    assert.equal(
      redact('host internal.acme.local', [/internal\.acme\.local/g]),
      `host ${REDACTED}`,
    );
  });

  it('leaves ordinary text alone', () => {
    assert.equal(
      redact('Add OTP resend countdown to the login screen'),
      'Add OTP resend countdown to the login screen',
    );
  });
});

describe('session document', () => {
  it('round-trips frontmatter', () => {
    const doc = {
      meta: {
        id: 'x',
        tool: 'claude-code',
        model: 'm',
        spec: null,
        commits: ['a1', 'b2'],
        files: [],
      },
      body: '\n## Prompts\n',
    };
    const parsed = parseSession(serializeSession(doc));
    assert.equal(parsed.meta.tool, 'claude-code');
    assert.equal(parsed.meta.spec, null);
    assert.deepEqual(parsed.meta.commits, ['a1', 'b2']);
  });

  it('replaces a section without touching the others', () => {
    let body = '\n## Prompts\none\n\n## Summary\nold\n\n## Follow-ups\n- keep\n';
    body = setSection(body, 'Summary', 'new');
    assert.equal(getSection(body, 'Summary'), 'new');
    assert.equal(getSection(body, 'Prompts'), 'one');
    assert.equal(getSection(body, 'Follow-ups'), '- keep');
  });
});

describe('prompt modes', () => {
  const long = 'x'.repeat(200);
  it('full keeps the whole redacted prompt', () =>
    assert.equal(formatPrompt(long, 'full', []), long));
  it('summary truncates to 140 chars', () =>
    assert.equal(formatPrompt(long, 'summary', []), `${'x'.repeat(140)}…`));
  it('off writes a placeholder', () =>
    assert.equal(formatPrompt(long, 'off', []), '(prompt not logged)'));
});

describe('session lifecycle', () => {
  let dir;
  beforeEach(() => {
    dir = tempRepo();
  });

  it('starts, resumes by session id, logs prompts and stops', () => {
    const first = startSession({ tool: 'claude-code', model: 'claude-x', sessionId: 'abcdef123' });
    const again = startSession({ tool: 'claude-code', model: 'claude-x', sessionId: 'abcdef123' });
    assert.equal(again.file, first.file);

    appendPrompt('first prompt with password=hunter2', {
      tool: 'claude-code',
      model: 'claude-x',
      sessionId: 'abcdef123',
    });
    appendPrompt('second prompt', {
      tool: 'claude-code',
      model: 'claude-x',
      sessionId: 'abcdef123',
    });

    writeFileSync(path.join(dir, 'a.txt'), 'hello');
    sh(dir, 'git', ['add', 'a.txt']);
    sh(dir, 'git', ['commit', '-q', '-m', 'feat(app): add a']);
    stopSession({ summary: 'Did the thing' });

    const doc = parseSession(readFileSync(path.join(dir, first.file), 'utf8'));
    assert.equal(doc.meta.commits.length, 1);
    assert.deepEqual(doc.meta.files, ['a.txt']);
    assert.match(doc.body, /### 1 · .*\nfirst prompt with password=\[REDACTED\]/);
    assert.match(doc.body, /### 2 · .*\nsecond prompt/);
    assert.equal(getSection(doc.body, 'Summary'), 'Did the thing');
  });

  it('starts a new log for a different session id', () => {
    const a = startSession({ tool: 'claude-code', sessionId: 'aaaaaa1' });
    const b = startSession({ tool: 'claude-code', sessionId: 'bbbbbb2' });
    assert.notEqual(a.file, b.file);
    assert.equal(readCurrent().sessionId, 'bbbbbb2');
  });
});

describe('privacy', () => {
  let dir;
  beforeEach(() => {
    dir = tempRepo();
  });

  const setMode = (logPrompts) =>
    writeFileSync(path.join(dir, '.tempo.json'), JSON.stringify({ ai: { logPrompts } }));

  function transcript(text) {
    const file = path.join(dir, 'transcript.jsonl');
    writeFileSync(file, JSON.stringify({ type: 'assistant', message: { content: text } }));
    return file;
  }

  it('off keeps the last reply out of the log, but not a summary written on purpose', () => {
    const current = startSession({ sessionId: 'abcdef1' });
    setMode('off');
    stopSession({ transcriptPath: transcript('the last reply') });
    assert.equal(getSection(readLog(dir, current).body, 'Summary'), '');
    stopSession({ summary: 'on purpose', transcriptPath: transcript('the last reply') });
    assert.equal(getSection(readLog(dir, current).body, 'Summary'), 'on purpose');
    setMode('full');
    stopSession({ transcriptPath: transcript('the last reply') });
    assert.equal(getSection(readLog(dir, current).body, 'Summary'), 'the last reply');
  });

  it('reports and skips an invalid pattern, and applies the others', () => {
    mkdirSync(path.join(dir, '.ai'), { recursive: true });
    writeFileSync(
      path.join(dir, '.ai', 'redact.json'),
      JSON.stringify({ patterns: ['CUST-\\d+', '(', 'acme\\.local'] }),
    );
    const { stdout, stderr } = runScript('prompt.mjs', ['call CUST-42 at acme.local']);
    assert.match(readLog(dir, readCurrent()).body, /call \[REDACTED\] at \[REDACTED\]/);
    assert.match(stderr, /redact\.json: skipped pattern 2: .*Invalid regular expression/);
    // Claude Code adds the stdout of this hook to the conversation.
    assert.equal(stdout, '');
  });

  it('reports a redact.json that cannot be read, and keeps the built-in patterns', () => {
    mkdirSync(path.join(dir, '.ai'), { recursive: true });
    for (const text of ['{ "patterns": [', '{ "patterns": "CUST" }', 'null']) {
      writeFileSync(path.join(dir, '.ai', 'redact.json'), text);
      const { stderr } = runScript('prompt.mjs', ['token=abc123']);
      assert.match(stderr, /redact\.json: no custom pattern is applied/);
      assert.match(readLog(dir, readCurrent()).body, /token=\[REDACTED\]/);
    }
  });
});

describe('model', () => {
  it('an explicit --model wins over ANTHROPIC_MODEL', () => {
    const env = { ANTHROPIC_MODEL: 'claude-env' };
    for (const [script, args] of [
      ['session-start.mjs', ['--tool', 'cursor']],
      ['prompt.mjs', ['hello', '--tool', 'cursor']],
    ]) {
      tempRepo();
      runScript(script, [...args, '--model', 'gpt-x'], { env });
      assert.equal(readCurrent().model, 'gpt-x');
      tempRepo();
      runScript(script, args, { env });
      assert.equal(readCurrent().model, 'claude-env');
    }
  });
});

describe('trailers', () => {
  beforeEach(() => tempRepo());

  it('builds trailers only for fresh sessions', () => {
    const current = startSession({ tool: 'cursor', model: 'gpt-x', spec: 'specs/auth' });
    assert.deepEqual(trailersFor(current), [`AI-Assisted: cursor/gpt-x`, 'Spec: specs/auth']);
    const stale = { ...current, startedAt: new Date(Date.now() - 13 * 3600_000).toISOString() };
    assert.deepEqual(trailersFor(stale), []);
  });

  it('add-trailers is idempotent', () => {
    const dir = process.env.AI_LOG_ROOT;
    startSession({ tool: 'cursor', model: 'gpt-x' });
    const msg = path.join(dir, 'MSG');
    writeFileSync(msg, 'feat(app): something\n');
    const script = path.join(here, '..', 'add-trailers.mjs');
    const run = () => sh(dir, process.execPath, [script, msg, 'message']);
    run();
    run();
    const text = readFileSync(msg, 'utf8');
    assert.equal((text.match(/AI-Assisted:/g) ?? []).length, 1);
    assert.doesNotMatch(text, /AI-Session:/);
    assert.match(text, /AI-Assisted: cursor\/gpt-x/);
  });

  it('stop when a person ends the session, and the log stays', () => {
    const dir = process.env.AI_LOG_ROOT;
    const current = startSession({ tool: 'cursor', model: 'gpt-x' });
    runScript('session-stop.mjs', ['--summary', 'Done']);
    assert.deepEqual(trailersFor(readCurrent()), []);
    assert.equal(getSection(readLog(dir, current).body, 'Summary'), 'Done');
    const msg = path.join(dir, 'MSG');
    writeFileSync(msg, 'feat(app): by hand\n');
    runScript('add-trailers.mjs', [msg, 'message']);
    assert.equal(readFileSync(msg, 'utf8'), 'feat(app): by hand\n');
  });

  it('go on after the Claude Code Stop hook, which runs after every answer', () => {
    startSession({ tool: 'claude-code', model: 'claude-x', sessionId: 'abcdef1' });
    runScript('session-stop.mjs', [], { input: JSON.stringify({ session_id: 'abcdef1' }) });
    assert.deepEqual(trailersFor(readCurrent()), ['AI-Assisted: claude-code/claude-x']);
  });

  it('respects AI_TRACKING=off', () => {
    const current = startSession({ tool: 'cursor', model: 'gpt-x' });
    process.env.AI_TRACKING = 'off';
    try {
      assert.deepEqual(trailersFor(current), []);
    } finally {
      delete process.env.AI_TRACKING;
    }
  });
});
