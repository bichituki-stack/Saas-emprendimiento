import type { Env } from '../types';
import { one, run } from './db';
import { INIT_SQL, PLATFORM_SQL } from './schema-sql';

/**
 * Inicializa el esquema en una base D1 vacía (la que provisiona Freebuff Sites).
 * D1 no acepta varios comandos en un mismo `prepare`, así que las migraciones
 * empaquetadas se dividen en sentencias individuales y se aplican por lotes.
 */
let ready: Promise<void> | null = null;

const REQUIRED_TABLES = ['sales', 'businesses', 'sessions'];

function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let quote: string | null = null;
  let index = 0;

  while (index < sql.length) {
    const char = sql[index];
    const next = sql[index + 1];

    if (quote) {
      current += char;
      if (char === quote) {
        if (next === quote) {
          current += next;
          index += 2;
          continue;
        }
        quote = null;
      }
      index += 1;
      continue;
    }

    if (char === '-' && next === '-') {
      while (index < sql.length && sql[index] !== '\n') index += 1;
      continue;
    }

    if (char === '/' && next === '*') {
      index += 2;
      while (index < sql.length && !(sql[index] === '*' && sql[index + 1] === '/')) index += 1;
      index += 2;
      continue;
    }

    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      index += 1;
      continue;
    }

    if (char === ';') {
      const statement = current.trim();
      if (statement) statements.push(statement);
      current = '';
      index += 1;
      continue;
    }

    current += char;
    index += 1;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

async function missingTables(db: Hyperdrive): Promise<string[]> {
  const row = await one<{ total: number }>(
    db,
    `SELECT COUNT(*) AS total FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name IN ('sales', 'businesses', 'sessions')`,
  );
  return (row?.total ?? 0) === REQUIRED_TABLES.length ? [] : REQUIRED_TABLES;
}

async function runSql(db: Hyperdrive, sql: string): Promise<void> {
  const statements = splitStatements(sql);
  for (const statement of statements) {
    await run(db, statement);
  }
}

async function apply(db: Hyperdrive): Promise<void> {
  if ((await missingTables(db)).length === 0) return;

  for (const sql of [INIT_SQL, PLATFORM_SQL]) {
    try {
      await runSql(db, sql);
    } catch (error) {
      // Otra instancia pudo aplicar el esquema en paralelo: se valida antes de fallar.
      if ((await missingTables(db)).length === 0) return;
      throw error;
    }
  }

  const stillMissing = await missingTables(db);
  if (stillMissing.length > 0) {
    throw new Error(`No se pudo inicializar el esquema: faltan ${stillMissing.join(', ')}.`);
  }
}

export function ensureSchema(env: Env): Promise<void> {
  if (!ready) {
    ready = apply(env.DB).catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}
