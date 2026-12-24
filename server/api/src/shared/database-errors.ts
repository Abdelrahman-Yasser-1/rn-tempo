import { SqlConnectionError, SqlQueryError } from '@prisma/orm-family-sql/errors';

const UNIQUE_VIOLATION = '23505';
/** The server answers, but not for us: the database does not exist, or has no free connection. */
const NOT_AVAILABLE = new Set(['3D000', '53300']);

/** The name of the unique index that a write ran into, or `undefined` for any other error. */
export function violatedUnique(error: unknown): string | undefined {
  return SqlQueryError.is(error) && error.sqlState === UNIQUE_VIOLATION
    ? error.constraint
    : undefined;
}

export function isDatabaseDown(error: unknown): boolean {
  return (
    SqlConnectionError.is(error) ||
    (SqlQueryError.is(error) && error.sqlState !== undefined && NOT_AVAILABLE.has(error.sqlState))
  );
}
