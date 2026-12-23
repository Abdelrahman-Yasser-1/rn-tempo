// Builds the Android app the flows run against (`yarn e2e:build`): the dev flavor in release mode, talking to
// the local backend. E2E_API_URL overrides http://localhost:8555. For iOS, see README.md.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_API_URL = 'http://localhost:8555';

/** `.env.dev` with another API address; every other key stays as the app ships it. */
export function withApiUrl(env, url) {
  if (!/^API_BASE_URL=/m.test(env)) {
    throw new Error('.env.dev has no API_BASE_URL line');
  }
  return env.replace(/^API_BASE_URL=.*$/m, () => `API_BASE_URL=${url}`);
}

/** The Gradle arguments. Emulators on Apple silicon are arm64, others x86_64; more ABIs only cost time. */
export function gradleArgs(arch = process.arch) {
  const abi = arch === 'arm64' ? 'arm64-v8a' : 'x86_64';
  return ['assembleDevRelease', `-PreactNativeArchitectures=${abi}`];
}

function main() {
  const dir = mkdtempSync(join(tmpdir(), 'tempo-e2e-'));
  const envFile = join(dir, '.env.e2e');
  try {
    const url = process.env.E2E_API_URL ?? DEFAULT_API_URL;
    writeFileSync(envFile, withApiUrl(readFileSync('.env.dev', 'utf8'), url));
    console.log(`Building for ${url}`);
    const { status } = spawnSync(resolve('android/gradlew'), gradleArgs(), {
      cwd: 'android',
      stdio: 'inherit',
      env: { ...process.env, ENVFILE: envFile },
    });
    process.exitCode = status ?? 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
