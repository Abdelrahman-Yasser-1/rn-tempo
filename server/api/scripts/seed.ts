import { createDatabase } from '../src/shared/database.ts';
import { loadEnv } from '../src/shared/env.ts';
import { seedDemo } from './seed-demo.ts';

const env = loadEnv(process.env);
await using db = createDatabase(env.DATABASE_URL);
await seedDemo(db, env.APP_ENV);
console.log('Demo data is in the database. Sign in with emilys / emilyspass.');
