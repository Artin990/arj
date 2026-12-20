import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

const globalForPg = globalThis as unknown as {
  __arjPgPool?: Pool;
};

export function getPool(): Pool {
  if (!globalForPg.__arjPgPool) {
    const connectionString =
      process.env.DATABASE_URL ||
      'postgresql://arj_user:CHANGE_ME@127.0.0.1:5432/arj_db';

    globalForPg.__arjPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return globalForPg.__arjPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function logAnalyticsEvent(
  userId: string | null,
  eventName: string,
  meta: Record<string, unknown> = {}
): Promise<void> {
  try {
    await query(
      `INSERT INTO analytics_events (user_id, event_name, meta_json) VALUES ($1, $2, $3::jsonb)`,
      [userId, eventName, JSON.stringify(meta)]
    );
  } catch (err) {
    // Non-blocking analytics logging
    console.warn('[analytics] failed to log event:', eventName, err);
  }
}
