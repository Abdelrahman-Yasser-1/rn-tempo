import { SERVER_DIR, type Cms } from './server.ts';

/** A command, and a remark where one helps. */
type Step = readonly [command: string, remark?: string];

const BACKEND_STEPS: Readonly<Record<'none' | Cms, readonly Step[]>> = {
  none: [['yarn backend', 'the local backend: leave it running']],
  builtin: [
    ['yarn server setup', 'once'],
    ['yarn server db:local', 'the database: leave it running'],
    ['yarn server seed', 'in a second terminal, once: demo data'],
    ['yarn server dev', 'the API: leave it running'],
  ],
  strapi: [
    ['yarn server setup', 'once'],
    [`(cd ${SERVER_DIR} && docker compose --profile dev up --build)`, 'the API and Strapi: leave it running'],
  ],
};

export type NextStepsOptions = Readonly<{
  name: string;
  /** The environment to run. */
  env: string;
  installed: boolean;
  /** Where the team writes content, or `none` without a server. */
  server: 'none' | Cms;
}>;

/** What to type after `@rn-tempo/create-app`, one command per line, until the app is on the screen. */
export function nextSteps({ name, env, installed, server }: NextStepsOptions): string[] {
  const install: Step[] = [['yarn install'], ...(server === 'none' ? [] : [['yarn server install'] as const]), ['yarn format'], ['yarn pods', 'iOS only']];
  const steps: Step[] = [
    [`cd ${name}`],
    ...(installed ? [] : install),
    ...BACKEND_STEPS[server],
    [`yarn ios:${env}`, `in another terminal, or yarn android:${env}`],
  ];
  // The longest command would push the remarks of all others away.
  const width = Math.max(...steps.map(([command]) => command.length).filter((length) => length < 30));
  return steps.map(([command, remark]) => (remark === undefined ? command : `${command.padEnd(width)}   # ${remark}`));
}
