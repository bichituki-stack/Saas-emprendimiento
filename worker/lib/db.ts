import { createConnection } from 'mysql2/promise';

export type SqlValue = string | number | null;

export interface SqlStatement {
  sql: string;
  params: SqlValue[];
}

function connectionConfig(db: Hyperdrive) {
  return {
    host: db.host,
    user: db.user,
    password: db.password,
    database: db.database,
    port: db.port,
    disableEval: true,
  };
}

async function withConnection<T>(db: Hyperdrive, fn: (conn: any) => Promise<T>): Promise<T> {
  const conn = await createConnection(connectionConfig(db));
  try {
    return await fn(conn);
  } finally {
    await conn.end();
  }
}

export async function all<T>(db: Hyperdrive, sql: string, ...params: SqlValue[]): Promise<T[]> {
  return withConnection(db, async (conn) => {
    const [rows] = await conn.query(sql, params);
    return Array.isArray(rows) ? (rows as T[]) : [];
  });
}

export async function one<T>(db: Hyperdrive, sql: string, ...params: SqlValue[]): Promise<T | null> {
  const rows = await all<T>(db, sql, ...params);
  return rows[0] ?? null;
}

export async function scalar(db: Hyperdrive, sql: string, ...params: SqlValue[]): Promise<number> {
  const row = await one<Record<string, unknown>>(db, sql, ...params);
  if (!row) return 0;
  const value = Object.values(row)[0];
  return typeof value === 'number' ? value : Number(value ?? 0) || 0;
}

export async function run(db: Hyperdrive, sql: string, ...params: SqlValue[]): Promise<void> {
  await withConnection(db, async (conn) => {
    await conn.query(sql, params);
  });
}

export function stmt(sql: string, ...params: SqlValue[]): SqlStatement {
  return { sql, params };
}

export async function batch(db: Hyperdrive, statements: SqlStatement[]): Promise<void> {
  if (statements.length === 0) return;
  await withConnection(db, async (conn) => {
    await conn.beginTransaction();
    try {
      for (const statement of statements) {
        await conn.query(statement.sql, statement.params);
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    }
  });
}

export function isUniqueViolation(error: unknown): boolean {
  const anyError = error as { code?: string | number; errno?: number; message?: string };
  if (anyError?.code === 'ER_DUP_ENTRY' || anyError?.errno === 1062) return true;
  const message = error instanceof Error ? error.message : String(error);
  return /Duplicate entry/i.test(message) || /ER_DUP_ENTRY/i.test(message);
}
