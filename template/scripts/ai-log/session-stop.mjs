#!/usr/bin/env node
// Updates the active session log: end time, commits, files and summary.
// Claude Code: Stop hook (JSON on stdin with transcript_path). Other tools: `yarn ai:stop --summary "<text>"`.
import { rmSync } from 'node:fs';
import { parseArgs, paths, readStdinJson } from './lib.mjs';
import { stopSession } from './session.mjs';

const args = parseArgs(process.argv.slice(2));
const input = await readStdinJson();
const current = stopSession({
  summary: typeof args.summary === 'string' ? args.summary : '',
  transcriptPath: input?.transcript_path ?? null,
});
// The Stop hook runs after every answer, so only a person's `yarn ai:stop` ends the session and its commit trailers.
if (!input && current) {
  rmSync(paths().currentFile, { force: true });
  console.log(`AI session ended: ${current.file}`);
}
