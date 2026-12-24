import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { portsToForward, readyDevices } from '../android-reverse.mjs';

const SCRIPT = fileURLToPath(new URL('../android-reverse.mjs', import.meta.url));

describe('portsToForward', () => {
  it('forwards Metro, and every backend on this computer once', () => {
    const local = 'API_BASE_URL=http://localhost:8555\n';
    const server = 'A=1\nAPI_BASE_URL=http://127.0.0.1:4000/api/v1\n';
    assert.deepEqual(portsToForward([local, server, local]), [8081, 8555, 4000]);
  });

  it('forwards only Metro when the backends are somewhere else', () => {
    const team = 'API_BASE_URL=https://api.example.com:8555\n';
    const lan = '# API_BASE_URL=http://localhost:8555\nAPI_BASE_URL=http://192.168.1.20:8555';
    assert.deepEqual(portsToForward([team, lan]), [8081]);
    assert.deepEqual(portsToForward([]), [8081]);
  });
});

describe('readyDevices', () => {
  it('leaves out devices that are starting or did not allow this computer', () => {
    const answer =
      'List of devices attached\nemulator-5554\tdevice\nR58M\tunauthorized\nemulator-5556\toffline\nR59N\tdevice\n\n';
    assert.deepEqual(readyDevices(answer), ['emulator-5554', 'R59N']);
  });
});

describe('the command, with a fake adb', () => {
  let dir;
  const log = () => (existsSync(join(dir, 'log')) ? readFileSync(join(dir, 'log'), 'utf8') : '');
  const run = (devices, ...args) => {
    const adb = `#!/bin/sh\n[ "$1" = devices ] && printf '${devices}' && exit 0\necho "$@" >> ${dir}/log\n`;
    writeFileSync(join(dir, 'platform-tools', 'adb'), adb, { mode: 0o755 });
    return spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      cwd: dir,
      env: { ...process.env, ANDROID_HOME: dir, ENVFILE: '' },
    });
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'reverse-'));
    mkdirSync(join(dir, 'platform-tools'));
    writeFileSync(join(dir, '.env.qa'), 'API_BASE_URL=http://localhost:8555\n');
    // Neither of these is a build: a list of the keys, and the copy that the iOS build makes.
    writeFileSync(join(dir, '.env.example'), 'API_BASE_URL=http://localhost:1\n');
    writeFileSync(join(dir, '.env'), 'API_BASE_URL=http://localhost:2\n');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('forwards every port on every device', () => {
    const { status, stdout } = run('A\\tdevice\\nB\\tdevice\\n');

    assert.equal(status, 0);
    assert.match(stdout, /A: localhost:8081 and localhost:8555 are this computer now/);
    assert.deepEqual(log().trim().split('\n'), [
      '-s A reverse tcp:8081 tcp:8081',
      '-s A reverse tcp:8555 tcp:8555',
      '-s B reverse tcp:8081 tcp:8081',
      '-s B reverse tcp:8555 tcp:8555',
    ]);
  });

  it('says so when there is no device', () => {
    const { status, stderr } = run('');

    assert.equal(status, 1);
    assert.match(stderr, /No Android device is ready/);
  });

  it('runs a command with its own options, then forwards: the command can start the device', () => {
    const show = 'console.log(process.argv.slice(1).join(" "))';
    const { status, stdout } = run(
      'A\\tdevice\\n',
      '--exec',
      process.execPath,
      '-e',
      show,
      '--',
      '--device',
      'A',
    );

    assert.equal(status, 0);
    assert.match(stdout, /--device A/);
    assert.match(log(), /-s A reverse tcp:8555 tcp:8555/);
  });

  it('stops when the command fails', () => {
    const { status } = run('A\\tdevice\\n', '--exec', process.execPath, '-e', 'process.exit(3)');

    assert.equal(status, 3);
    assert.equal(log(), '');
  });
});
