import { createClient } from '@libsql/client/web';
import { initDatabaseSchema, type DbClient } from './schema.js';

export async function createWebDatabase(options?: {
  url?: string;
  authToken?: string;
}): Promise<DbClient> {
  const url = options?.url ?? process.env.TURSO_DATABASE_URL;
  const authToken = options?.authToken ?? process.env.TURSO_AUTH_TOKEN;

  if (!url) {
    throw new Error('TURSO_DATABASE_URL environment variable is not set.');
  }

  const db = createClient({
    url,
    ...(authToken ? { authToken } : {}),
  });

  await initDatabaseSchema(db);
  return db;
}
