import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const { Pool } = pg;

/**
 * Convert `?` SQLite-style placeholders (outside single-quoted literals) into `$1, $2, ...` for Postgres.
 * @param {string} sql
 * @returns {string}
 */
export function toPostgresSql(sql) {
  let out = '';
  let paramIndex = 1;
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
    } else if (ch === '?' && !inSingleQuote) {
      out += `$${paramIndex}`;
      paramIndex += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function createSqliteExecutor(sqliteDb) {
  return {
    isPostgres: false,
    async get(sql, params = []) {
      return sqliteDb.prepare(sql).get(...params);
    },
    async all(sql, params = []) {
      return sqliteDb.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      const info = sqliteDb.prepare(sql).run(...params);
      return {
        lastInsertRowid: info.lastInsertRowid !== undefined ? Number(info.lastInsertRowid) : null,
        changes: Number(info.changes ?? 0),
      };
    },
    async exec(sql) {
      sqliteDb.exec(sql);
    },
  };
}

function createPgExecutor(queryable) {
  return {
    isPostgres: true,
    async get(sql, params = []) {
      const res = await queryable.query(toPostgresSql(sql), params);
      return res.rows[0];
    },
    async all(sql, params = []) {
      const res = await queryable.query(toPostgresSql(sql), params);
      return res.rows;
    },
    async run(sql, params = []) {
      const res = await queryable.query(toPostgresSql(sql), params);
      return {
        lastInsertRowid: res.rows?.[0]?.id !== undefined ? Number(res.rows[0].id) : null,
        changes: Number(res.rowCount ?? 0),
      };
    },
    async exec(sql) {
      await queryable.query(sql);
    },
  };
}

/**
 * Open either a Postgres Pool (when DATABASE_URL / POSTGRES_URL is set) or a local SQLite database.
 * @param {string} sqlitePath
 */
export async function openDatabase(sqlitePath) {
  const connectionString =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    '';

  if (connectionString) {
    const useSsl =
      !/localhost|127\.0\.0\.1/i.test(connectionString) || /sslmode=require/i.test(connectionString);
    const pool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX || 5),
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    });

    const base = createPgExecutor(pool);
    return {
      ...base,
      async transaction(fn) {
        const client = await pool.connect();
        const tx = createPgExecutor(client);
        try {
          await client.query('BEGIN');
          const result = await fn(tx);
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      async close() {
        await pool.end();
      },
    };
  }

  if (process.env.VERCEL === '1') {
    throw new Error(
      'Missing DATABASE_URL or POSTGRES_URL on Vercel. Connect Neon Postgres in Vercel Dashboard -> Storage, then redeploy.'
    );
  }

  const dir = path.dirname(sqlitePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const sqliteDb = new DatabaseSync(sqlitePath);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');

  const base = createSqliteExecutor(sqliteDb);
  return {
    ...base,
    async transaction(fn) {
      sqliteDb.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(base);
        sqliteDb.exec('COMMIT');
        return result;
      } catch (err) {
        sqliteDb.exec('ROLLBACK');
        throw err;
      }
    },
    async close() {
      sqliteDb.close();
    },
  };
}
