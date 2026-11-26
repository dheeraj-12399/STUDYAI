import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      const msg = err?.message || String(err);
      console.warn(`Idle SQL pool client recycled (${err?.code || 'disconnect'}): ${msg}`);
    });
  }
  return global._postgresPool;
};

// Create or retrieve the pool instance.
const pool = createPool();

export const db = drizzle(pool, { schema });

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (error) {
    console.warn(
      'Database health check failed:',
      error instanceof Error ? error.message : String(error)
    );
    return false;
  }
}

export async function closeDatabasePool(): Promise<void> {
  const activePool = global._postgresPool;
  if (!activePool) return;
  try {
    await activePool.end();
  } catch (error) {
    console.warn(
      'Error closing SQL pool:',
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    global._postgresPool = undefined;
  }
}
