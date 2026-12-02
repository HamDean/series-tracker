import { createClient } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabaseSchema, type DbClient } from './schema.js';

export type { DbClient };
export { initDatabaseSchema };

export async function createDatabase(options?: {
  url?: string;
  authToken?: string;
  filePath?: string;
}): Promise<DbClient> {
  let url = options?.url ?? process.env.TURSO_DATABASE_URL;
  const authToken = options?.authToken ?? process.env.TURSO_AUTH_TOKEN;

  if (!url) {
    const filePath = options?.filePath ?? getDefaultDbPath();
    if (filePath === ':memory:') {
      url = ':memory:';
    } else {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      url = `file:${filePath}`;
    }
  }

  const db = createClient({
    url,
    ...(authToken ? { authToken } : {}),
  });

  await initDatabaseSchema(db);
  return db;
}

export function getDefaultDbPath(): string {
  return process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'kiroku.db');
}
