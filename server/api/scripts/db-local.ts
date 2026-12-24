import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { migrate, startPglite } from './pglite.ts';

const { values } = parseArgs({ options: { port: { type: 'string', default: '5432' } } });
const dataDir = fileURLToPath(new URL('../.data/postgres', import.meta.url));

await mkdir(dataDir, { recursive: true });
const database = await startPglite({ dataDir, port: Number(values.port) });
await migrate(database.url);
console.log(`PostgreSQL is ready, with the migrations applied:\n  ${database.url}`);
console.log(
  'The data is in api/.data/postgres. Delete that folder to start again. Ctrl+C stops it.',
);

process.once('SIGINT', () => {
  void database.stop().then(() => process.exit(0));
});
process.once('SIGTERM', () => {
  void database.stop().then(() => process.exit(0));
});
