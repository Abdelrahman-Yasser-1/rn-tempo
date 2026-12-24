import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { createTransport } from 'nodemailer';
import type { Logger } from 'pino';

import type { Env } from './env.ts';

export type Mail = Readonly<{ to: string; subject: string; text: string }>;
export type Mailer = Readonly<{ send: (mail: Mail) => Promise<void> }>;

/**
 * Sends without making the caller wait: how long a mail server takes would say which addresses have
 * an account.
 */
export function sendInBackground(
  { mailer, logger }: Readonly<{ mailer: Mailer; logger: Logger }>,
  mail: Mail,
): void {
  mailer.send(mail).catch((error: unknown) => {
    logger.error({ err: error }, 'mail not sent');
  });
}

const MAIL_DIR = '.mail';

/** Development only: each mail is a file, because a code must never be in the log. */
const fileMailer: Mailer = {
  async send({ to, subject, text }) {
    await mkdir(MAIL_DIR, { recursive: true });
    const name = `${new Date().toISOString().replaceAll(':', '-')}.txt`;
    await writeFile(path.join(MAIL_DIR, name), `To: ${to}\nSubject: ${subject}\n\n${text}\n`);
  },
};

export function createMailer({ MAIL_URL, MAIL_FROM }: Pick<Env, 'MAIL_URL' | 'MAIL_FROM'>): Mailer {
  if (MAIL_URL === undefined) {
    return fileMailer;
  }
  const transport = createTransport(MAIL_URL);
  return {
    async send(mail) {
      await transport.sendMail({ from: MAIL_FROM, ...mail });
    },
  };
}
