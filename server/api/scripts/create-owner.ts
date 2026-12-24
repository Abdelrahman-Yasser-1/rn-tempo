import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

import { createOwner, ownerInput } from '../src/features/admins/owner.ts';
import { createSecondFactor } from '../src/features/admins/second-factor.ts';
import { createDatabase } from '../src/shared/database.ts';
import { loadEnv } from '../src/shared/env.ts';

const env = loadEnv(process.env);
if (env.PORTAL_ORIGIN === undefined || env.PORTAL_SECRET === undefined) {
  console.error('Set PORTAL_ORIGIN and PORTAL_SECRET first. See .env.example.');
  process.exit(1);
}
if (!process.stdin.isTTY) {
  console.error('This asks questions, so it needs a terminal. With Docker, use `docker run -it`.');
  process.exit(1);
}

let isHidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!isHidden) {
      process.stdout.write(chunk as Buffer);
    }
    done();
  },
});
const terminal = createInterface({ input: process.stdin, output, terminal: true });

async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  isHidden = true;
  const answer = await terminal.question('');
  isHidden = false;
  process.stdout.write('\n');
  return answer;
}

console.log('An owner may do everything in the portal, and invites everyone else.\n');
const answers = ownerInput.safeParse({
  email: await terminal.question('Email: '),
  name: await terminal.question('Name: '),
  password: await askHidden('Password (12 characters or more, not shown): '),
});
if (!answers.success) {
  for (const { path, message } of answers.error.issues) {
    console.error(`${path.join('.')}: ${message}`);
  }
  process.exit(1);
}

await using db = createDatabase(env.DATABASE_URL);
const factor = createSecondFactor(env.PORTAL_SECRET, new URL(env.PORTAL_ORIGIN).host);
const result = await createOwner(
  { db, factor, clock: () => new Date() },
  answers.data,
  ({ key }) => {
    console.log('\nAdd an account to your authenticator app and type this key:\n');
    console.log(`  ${key.replace(/(.{4})(?=.)/g, '$1 ')}\n`);
    return terminal.question('The six numbers that the app shows: ');
  },
);
terminal.close();

const messages = {
  created: 'The owner is saved.',
  replaced: 'The account has a new password and second factor, and is an owner.',
  'wrong code': 'The numbers are wrong, so nothing was saved. Check the clock of your phone.',
};
console.log(messages[result]);
if (result === 'wrong code') {
  process.exitCode = 1;
} else {
  console.log(`Sign in at ${env.PORTAL_ORIGIN} with the next numbers, in about 30 seconds.`);
}
