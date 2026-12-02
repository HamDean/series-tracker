import { createClient, type Client } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';

export type DbClient = Client;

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

  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS anime_entry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      anilist_id INTEGER UNIQUE,
      title TEXT NOT NULL,
      native_title TEXT,
      cover_url TEXT,
      genres TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '[]',
      total_episodes INTEGER,
      season TEXT CHECK (season IN ('WINTER', 'SPRING', 'SUMMER', 'FALL') OR season IS NULL),
      year INTEGER,
      community_score INTEGER,
      status TEXT NOT NULL CHECK (status IN ('WATCHING', 'COMPLETED', 'PLAN_TO_WATCH', 'ON_HOLD', 'DROPPED')),
      episodes_watched INTEGER NOT NULL DEFAULT 0 CHECK (episodes_watched >= 0),
      my_rating REAL CHECK (my_rating IS NULL OR (my_rating >= 1.0 AND my_rating <= 10.0)),
      notes TEXT NOT NULL DEFAULT '',
      date_added TEXT NOT NULL,
      date_updated TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_anime_entry_status ON anime_entry(status);
    CREATE INDEX IF NOT EXISTS idx_anime_entry_year ON anime_entry(year);
    CREATE INDEX IF NOT EXISTS idx_anime_entry_date_added ON anime_entry(date_added);

    CREATE TABLE IF NOT EXISTS anilist_cache (
      cache_key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);

  return db;
}

export function getDefaultDbPath(): string {
  return process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'kiroku.db');
}
