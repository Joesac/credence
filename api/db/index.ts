import mysql, { type Pool } from 'mysql2/promise';
import { drizzle, type MySql2Database } from 'drizzle-orm/mysql2';
import * as schema from './schema';

let _db: MySql2Database<typeof schema> | null = null;
let _pool: Pool | null = null;

function createPool(connectionString: string): Pool {
  const pool = mysql.createPool({
    uri: connectionString,
    // Keep the connection's clock and character set predictable. cPanel's
    // server default is often latin1, and its timezone is the host's local
    // time — both must not leak into synced data.
    charset: 'utf8mb4',
    timezone: 'Z',
    waitForConnections: true,
    connectionLimit: Number(process.env.DATABASE_POOL_SIZE ?? 5),
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    // Keep the driver defaults: DECIMAL arrives as a string (matching the
    // previous Postgres numeric behaviour) and COUNT(*) as a JS number.
  });

  // `timezone: 'Z'` only controls how mysql2 encodes/decodes Date objects;
  // SQL functions such as NOW() still follow the session time zone. Pin the
  // session to UTC so every DATETIME and every server-side clock agree.
  //
  // The `connection` event is emitted by the underlying callback-style pool,
  // so its connection uses callback queries even though this is the promise
  // wrapper. Use the callback form (not `.catch()`).
  pool.on('connection', (connection) => {
    const raw = connection as unknown as {
      query: (text: string, cb: (err: unknown) => void) => unknown;
    };
    raw.query("SET time_zone = '+00:00'", (err) => {
      if (err) console.error('[DB] Failed to set session time zone to UTC:', err);
    });
  });

  return pool;
}

function getPool(): Pool {
  if (_pool) return _pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  _pool = createPool(connectionString);
  return _pool;
}

function getDb(): MySql2Database<typeof schema> {
  if (_db) return _db;
  _db = drizzle(getPool(), { schema, mode: 'default' });
  return _db;
}

/**
 * Lazily-initialized database handle.
 *
 * The pool is created on first DB access rather than at module load so the
 * app can boot (and Passenger can health-check it) before environment
 * variables are configured, and so tests can set `DATABASE_URL` first.
 */
export const db = new Proxy({} as MySql2Database<typeof schema>, {
  get(_, prop: string | symbol) {
    const instance = getDb();
    const value = (instance as unknown as Record<string | symbol, unknown>)[prop];
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(instance) : value;
  },
});

/** Exposes the underlying pool for migrations/scripts or graceful shutdown. */
export function getDbPool(): Pool {
  return getPool();
}

/** Closes the pool. Used by tests and by the server on SIGTERM/SIGINT. */
export async function closeDb(): Promise<void> {
  if (_pool) {
    await _pool.end();
  }
  _pool = null;
  _db = null;
}
