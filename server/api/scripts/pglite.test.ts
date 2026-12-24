import { Socket } from 'node:net';

import pg from 'pg';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { startPglite } from './pglite.ts';

let database: Awaited<ReturnType<typeof startPglite>>;
let pool: pg.Pool;

beforeAll(async () => {
  database = await startPglite();
  pool = new pg.Pool({ connectionString: database.url, max: 8 });
});

afterAll(async () => {
  await pool.end();
  await database.stop();
});

/** One query on its own, with a text of its own, as the API sends for a read. */
async function single(value: number): Promise<number> {
  const sql = `SELECT $1::int AS value, 'reader ${value % 5}' AS who`;
  const { rows } = await pool.query<{ value: number }>(sql, [value]);
  return rows[0]?.value ?? NaN;
}

async function transaction(value: number): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ value: number }>('SELECT $1::int + 0 AS value', [value]);
    await client.query('COMMIT');
    return rows[0]?.value ?? NaN;
  } finally {
    client.release();
  }
}

it('gives every connection its own answers while others write', async () => {
  for (let round = 0; round < 100; round += 1) {
    const values = Array.from({ length: 16 }, (_, index) => round * 100 + index);
    const answers = await Promise.all(
      values.map((value) => (value % 2 ? single(value) : transaction(value))),
    );
    expect(answers).toEqual(values);
  }
});

it('ends the transaction of a client that disappears', async () => {
  await pool.query('CREATE TABLE note (text text)');
  const lost = new pg.Client({ connectionString: database.url });
  lost.on('error', () => undefined);
  await lost.connect();
  await lost.query('BEGIN');
  await lost.query("INSERT INTO note VALUES ('lost')");
  // Without a goodbye, as when a process is killed.
  (
    lost as unknown as { connection: { stream: { destroy: () => void } } }
  ).connection.stream.destroy();
  expect((await pool.query('SELECT * FROM note')).rowCount).toBe(0);
});

it('closes the connection without an error when a client says goodbye', async () => {
  const destroy = vi.spyOn(Socket.prototype, 'destroy');
  const client = new pg.Client({ connectionString: database.url });
  await client.connect();
  await client.end();
  await vi.waitFor(() => {
    expect(destroy).toHaveBeenCalled();
  });
  expect(destroy.mock.calls.filter(([error]) => error)).toEqual([]);
  destroy.mockRestore();
});

it('goes on after an error, inside a transaction and outside', async () => {
  await expect(pool.query('SELECT $1::int', ['x'])).rejects.toThrow('invalid input syntax');
  const client = await pool.connect();
  await client.query('BEGIN');
  await expect(client.query('SELECT nothing')).rejects.toThrow('does not exist');
  const others = pool.query('SELECT 1 AS one');
  await client.query('ROLLBACK');
  client.release();
  expect((await others).rows).toEqual([{ one: 1 }]);
});

it('carries an answer that is larger than one packet', async () => {
  const text = 'é'.repeat(300_000);
  const { rows } = await pool.query<{ text: string }>('SELECT $1::text AS text', [text]);
  expect(rows[0]?.text).toBe(text);
});
