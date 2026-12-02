import type { DatabaseSync } from 'node:sqlite';
import type {
  AnimeEntry,
  AnimeSeason,
  AnimeStatus,
  CreateEntryInput,
  ListEntriesFilter,
  UpdateEntryInput,
} from '../types.js';

export class ServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'ServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface EntryRow {
  id: number;
  anilist_id: number | null;
  title: string;
  native_title: string | null;
  cover_url: string | null;
  genres: string;
  tags: string;
  total_episodes: number | null;
  season: AnimeSeason | null;
  year: number | null;
  community_score: number | null;
  status: AnimeStatus;
  episodes_watched: number;
  my_rating: number | null;
  notes: string;
  date_added: string;
  date_updated: string;
}

function parseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function rowToEntry(row: EntryRow): AnimeEntry {
  return {
    id: row.id,
    anilist_id: row.anilist_id,
    title: row.title,
    native_title: row.native_title,
    cover_url: row.cover_url,
    genres: parseJsonArray(row.genres),
    tags: parseJsonArray(row.tags),
    total_episodes: row.total_episodes,
    season: row.season,
    year: row.year,
    community_score: row.community_score,
    status: row.status,
    episodes_watched: row.episodes_watched,
    my_rating: row.my_rating,
    notes: row.notes,
    date_added: row.date_added,
    date_updated: row.date_updated,
  };
}

export class EntryService {
  constructor(private readonly db: DatabaseSync) {}

  list(filter: ListEntriesFilter = {}): AnimeEntry[] {
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (filter.status) {
      conditions.push('status = ?');
      params.push(filter.status);
    }

    if (filter.year != null) {
      conditions.push('year = ?');
      params.push(filter.year);
    }

    if (filter.search) {
      conditions.push('(LOWER(title) LIKE ? OR LOWER(COALESCE(native_title, \'\')) LIKE ?)');
      const q = `%${filter.search.toLowerCase()}%`;
      params.push(q, q);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sortField = filter.sort ?? 'date_added';
    const defaultOrder = sortField === 'title' ? 'asc' : 'desc';
    const order = (filter.order ?? defaultOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    let orderClause: string;
    if (sortField === 'my_rating') {
      // Keep unrated entries at the bottom regardless of sort direction
      orderClause = `ORDER BY (my_rating IS NULL) ASC, my_rating ${order}, date_added DESC`;
    } else if (sortField === 'title') {
      orderClause = `ORDER BY LOWER(title) ${order}, id ASC`;
    } else {
      orderClause = `ORDER BY date_added ${order}, id ${order}`;
    }

    const sql = `SELECT * FROM anime_entry ${whereClause} ${orderClause}`;
    const rows = this.db.prepare(sql).all(...params) as unknown as EntryRow[];
    let entries = rows.map(rowToEntry);

    if (filter.genre) {
      const targetGenre = filter.genre.toLowerCase();
      entries = entries.filter((entry) =>
        entry.genres.some((g) => g.toLowerCase() === targetGenre)
      );
    }

    return entries;
  }

  getById(id: number): AnimeEntry | null {
    const row = this.db
      .prepare('SELECT * FROM anime_entry WHERE id = ?')
      .get(id) as unknown as EntryRow | undefined;
    return row ? rowToEntry(row) : null;
  }

  getByAniListId(anilistId: number): AnimeEntry | null {
    const row = this.db
      .prepare('SELECT * FROM anime_entry WHERE anilist_id = ?')
      .get(anilistId) as unknown as EntryRow | undefined;
    return row ? rowToEntry(row) : null;
  }

  create(input: CreateEntryInput): AnimeEntry {
    if (input.anilist_id != null) {
      const existing = this.getByAniListId(input.anilist_id);
      if (existing) {
        throw new ServiceError(
          `"${existing.title}" is already in your list.`,
          409,
          'DUPLICATE_ANILIST_ID'
        );
      }
    }

    const now = new Date().toISOString();
    const status = input.status ?? 'PLAN_TO_WATCH';
    let episodesWatched = input.episodes_watched ?? 0;

    if (status === 'COMPLETED' && input.total_episodes != null && episodesWatched === 0) {
      episodesWatched = input.total_episodes;
    }

    try {
      const stmt = this.db.prepare(`
        INSERT INTO anime_entry (
          anilist_id, title, native_title, cover_url, genres, tags,
          total_episodes, season, year, community_score,
          status, episodes_watched, my_rating, notes,
          date_added, date_updated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const result = stmt.run(
        input.anilist_id ?? null,
        input.title.trim(),
        input.native_title ?? null,
        input.cover_url ?? null,
        JSON.stringify(input.genres ?? []),
        JSON.stringify(input.tags ?? []),
        input.total_episodes ?? null,
        input.season ?? null,
        input.year ?? null,
        input.community_score ?? null,
        status,
        episodesWatched,
        input.my_rating ?? null,
        input.notes ?? '',
        now,
        now
      );

      const created = this.getById(Number(result.lastInsertRowid));
      if (!created) {
        throw new ServiceError('Failed to retrieve newly created entry.', 500, 'CREATE_FAILED');
      }
      return created;
    } catch (err: unknown) {
      if (err instanceof ServiceError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('UNIQUE constraint failed: anime_entry.anilist_id')) {
        throw new ServiceError('This AniList title is already in your list.', 409, 'DUPLICATE_ANILIST_ID');
      }
      throw err;
    }
  }

  update(id: number, input: UpdateEntryInput): AnimeEntry {
    const existing = this.getById(id);
    if (!existing) {
      throw new ServiceError('Entry not found.', 404, 'NOT_FOUND');
    }

    const nextTotal =
      input.total_episodes !== undefined ? input.total_episodes : existing.total_episodes;
    const nextWatched =
      input.episodes_watched !== undefined ? input.episodes_watched : existing.episodes_watched;

    if (nextTotal != null && nextWatched > nextTotal) {
      throw new ServiceError(
        `Episodes watched (${nextWatched}) cannot exceed total episodes (${nextTotal}).`,
        400,
        'INVALID_EPISODES'
      );
    }

    const now = new Date().toISOString();

    const stmt = this.db.prepare(`
      UPDATE anime_entry SET
        title = ?,
        native_title = ?,
        cover_url = ?,
        genres = ?,
        tags = ?,
        total_episodes = ?,
        season = ?,
        year = ?,
        community_score = ?,
        status = ?,
        episodes_watched = ?,
        my_rating = ?,
        notes = ?,
        date_updated = ?
      WHERE id = ?
    `);

    stmt.run(
      input.title !== undefined ? input.title.trim() : existing.title,
      input.native_title !== undefined ? input.native_title : existing.native_title,
      input.cover_url !== undefined ? input.cover_url : existing.cover_url,
      JSON.stringify(input.genres !== undefined ? input.genres : existing.genres),
      JSON.stringify(input.tags !== undefined ? input.tags : existing.tags),
      nextTotal,
      input.season !== undefined ? input.season : existing.season,
      input.year !== undefined ? input.year : existing.year,
      input.community_score !== undefined ? input.community_score : existing.community_score,
      input.status !== undefined ? input.status : existing.status,
      nextWatched,
      input.my_rating !== undefined ? input.my_rating : existing.my_rating,
      input.notes !== undefined ? input.notes : existing.notes,
      now,
      id
    );

    return this.getById(id)!;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM anime_entry WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }

  getFilterMetadata(): { genres: string[]; years: number[] } {
    const all = this.list({});
    const genreSet = new Set<string>();
    const yearSet = new Set<number>();

    for (const entry of all) {
      for (const g of entry.genres) genreSet.add(g);
      if (entry.year != null) yearSet.add(entry.year);
    }

    return {
      genres: Array.from(genreSet).sort((a, b) => a.localeCompare(b)),
      years: Array.from(yearSet).sort((a, b) => b - a),
    };
  }
}
