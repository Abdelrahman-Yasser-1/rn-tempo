// On an Android device `localhost` is the device itself. This forwards the ports of Metro and of the backends in the
// env files, so there `localhost` is this computer too.
//
//   yarn android:reverse                               forward now, for example after a device restarted
//   node scripts/android-reverse.mjs --exec <command>  run the command, then forward: it can start the emulator
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const METRO_PORT = 8081;

/** Metro, and the port of each `API_BASE_URL` that is this computer. */
export function portsToForward(envs) {
  const backends = envs.flatMap((env) => {
    const port = /^API_BASE_URL=https?:\/\/(?:localhost|127\.0\.0\.1):(\d+)/m.exec(env)?.[1];
    return port === undefined ? [] : [Number(port)];
  });
  return [...new Set([METRO_PORT, ...backends])];
}

/** The env files that a build can use: `.env.<env>`, and the one in `ENVFILE`. */
function readEnvs() {
  const names = readdirSync('.').filter((name) => /^\.env\.(?!example$)[\w-]+$/.test(name));
  const chosen = process.env.ENVFILE ? [process.env.ENVFILE] : [];
  return [...names, ...chosen].map((name) => readFileSync(name, 'utf8'));
}

/** The devices in the answer of `adb devices` that take commands. */
export function readyDevices(answer) {
  return [...answer.matchAll(/^(\S+)\tdevice\r?$/gm)].map(([, serial]) => serial);
}

function adb(...args) {
  // The same place as React Native looks in.
  const command = process.env.ANDROID_HOME
    ? join(process.env.ANDROID_HOME, 'platform-tools', 'adb')
    : 'adb';
  return spawnSync(command, args, { encoding: 'utf8' });
}

/** Whether every port works on at least one device. */
function forward() {
  const ports = portsToForward(readEnvs());
  const devices = readyDevices(adb('devices').stdout ?? '');
  const reached = devices.filter((serial) =>
    ports.every((port) => {
      const { status } = adb('-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`);
      return status === 0;
    }),
  );
  for (const serial of reached) {
    const addresses = ports.map((port) => `localhost:${port}`).join(' and ');
    console.log(`${serial}: ${addresses} are this computer now`);
  }
  return reached.length > 0;
}

function main() {
  const execAt = process.argv.indexOf('--exec');
  if (execAt !== -1) {
    const [command, ...args] = process.argv.slice(execAt + 1);
    const { status } = spawnSync(command, args, { stdio: 'inherit' });
    if (status !== 0) {
      process.exit(status ?? 1);
    }
  }
  if (!forward()) {
    console.error(
      'No Android device is ready. Start an emulator or connect a phone, then run `yarn android:reverse`.',
    );
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
