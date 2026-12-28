// Dry-run production bundles for iOS and Android: proves Metro can resolve and transform the whole app.
// It also checks that dev-only code stays out of them. Slow, so it is not part of `yarn verify`; Renovate CI and dependency upgrades run it.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLATFORMS = ['ios', 'android'];

/** Source paths that exist only behind a `__DEV__` guard and must never ship. */
export const DEV_ONLY_SOURCES = [
  'src/features/debug/components/ApiSourceControls/',
  // @tempo-feature:storybook:start
  'src/features/component-preview/utils/storyFiles.ts',
  'node_modules/storybook/',
  'node_modules/@storybook/',
  // @tempo-feature:storybook:end
];

/** The examples of components, wherever they are. */
const STORY_FILE = '.stories.tsx';

/** Parses `--platform ios|android` and `--reset-cache`. Throws on anything else. */
export function parseArgs(argv) {
  const options = { platforms: [...PLATFORMS], resetCache: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--reset-cache') {
      options.resetCache = true;
    } else if (arg === '--platform') {
      const value = argv[index + 1];
      if (!PLATFORMS.includes(value)) {
        throw new Error(`--platform must be one of: ${PLATFORMS.join(', ')}`);
      }
      options.platforms = [value];
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

/** The `yarn` arguments that bundle one platform into `outDir`. */
export function buildArgs(platform, outDir, resetCache) {
  return [
    'react-native',
    'bundle',
    '--platform',
    platform,
    '--dev',
    'false',
    '--entry-file',
    'index.js',
    '--bundle-output',
    join(outDir, `${platform}.bundle`),
    '--sourcemap-output',
    join(outDir, `${platform}.map`),
    ...(resetCache ? ['--reset-cache'] : []),
  ];
}

/** `3.2 MB`. */
export function formatSize(bytes) {
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Every file in a source map, which Metro writes either flat or split into sections. */
function listSources(sourceMap) {
  const maps = sourceMap.sections?.map((section) => section.map) ?? [sourceMap];
  return maps.flatMap((map) => map.sources ?? []).filter((source) => typeof source === 'string');
}

/**
 * The dev-only files a source map lists: any result means a `__DEV__` guard no longer works.
 * Throws when the app itself is not in the map, because then the answer would mean nothing.
 */
export function findDevOnlySources(sourceMap, devOnly = DEV_ONLY_SOURCES) {
  const sources = listSources(sourceMap);
  if (!sources.some((source) => source.endsWith('src/app/App.tsx'))) {
    throw new Error('src/app/App.tsx is not in the source map, so its sources cannot be checked.');
  }
  return sources.filter(
    (source) => source.endsWith(STORY_FILE) || devOnly.some((path) => source.includes(path)),
  );
}

/** Single spawn point; yarn is resolved from PATH on purpose. */
function exec(command, args, options) {
  return spawnSync(command, args, options);
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const outDir = mkdtempSync(join(tmpdir(), 'tempo-bundle-'));
  let failed = false;
  try {
    for (const platform of options.platforms) {
      console.log(`\n> bundling ${platform}`);
      const result = exec('yarn', buildArgs(platform, outDir, options.resetCache), {
        stdio: 'inherit',
      });
      if (result.status !== 0) {
        console.error(`Bundle failed for ${platform}.`);
        failed = true;
        break;
      }
      const sourceMap = JSON.parse(readFileSync(join(outDir, `${platform}.map`), 'utf8'));
      const leaked = findDevOnlySources(sourceMap);
      if (leaked.length > 0) {
        console.error(`Dev-only code is in the ${platform} release bundle:\n${leaked.join('\n')}`);
        failed = true;
        break;
      }
      const size = formatSize(statSync(join(outDir, `${platform}.bundle`)).size);
      console.log(`${platform} bundle: ${size}`);
    }
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
