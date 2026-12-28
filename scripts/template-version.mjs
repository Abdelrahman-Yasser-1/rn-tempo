// A release of the template is the Git tag `v<version>`, where <version> is that of `@rn-tempo/create-app`: the CLI
// downloads the tag with its own number. Changesets knows only the packages, so this script does the rest.
//   node scripts/template-version.mjs sync   writes the version to template/.tempo.json (yarn version:packages)
//   node scripts/template-version.mjs tag    creates the Git tag on this machine (yarn release)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const cliVersion = (root) => readJson(path.join(root, 'packages/cli/package.json')).version;

/** Gives the template the version of the CLI. Returns that version. */
export function syncTemplate(root) {
  const version = cliVersion(root);
  const file = path.join(root, 'template/.tempo.json');
  const next = { ...readJson(file), templateVersion: version, createdWith: `@rn-tempo/create-app@${version}` };
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
  return version;
}

/** Tags the current commit. Refuses when the template has another version, because projects would record it. */
export function tagTemplate(root) {
  const version = cliVersion(root);
  const { templateVersion } = readJson(path.join(root, 'template/.tempo.json'));
  if (templateVersion !== version) {
    throw new Error(`The CLI is ${version}, the template ${templateVersion}. Run yarn version:packages first.`);
  }
  execFileSync('git', ['tag', '--annotate', `v${version}`, '--message', `RN-TEMPO ${version}`], { cwd: root });
  return `v${version}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(import.meta.dirname, '..');
  const action = { sync: syncTemplate, tag: tagTemplate }[process.argv[2]];
  if (!action) {
    console.error('Usage: node scripts/template-version.mjs <sync|tag>');
    process.exit(1);
  }
  console.log(`Template: ${action(root)}`);
}
