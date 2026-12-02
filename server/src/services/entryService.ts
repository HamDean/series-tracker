import type { Row } from '@libsql/client';
import type { DbClient } from '../db/database.js';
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

function parseJsonArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function rowToEntry(row: Row): AnimeEntry {
  return {
    id: Number(row.id),
    anilist_id: row.anilist_id != null ? Number(row.anilist_id) : null,
    title: String(row.title),
    native_title: row.native_title != null ? String(row.native_title) : null,
    cover_url: row.cover_url != null ? String(row.cover_url) : null,
    genres: parseJsonArray(row.genres),
    tags: parseJsonArray(row.tags),
    total_episodes: row.total_episodes != null ? Number(row.total_episodes) : null,
    season: (row.season as AnimeSeason | null) ?? null,
    year: row.year != null ? Number(row.year) : null,
    community_score: row.community_score != null ? Number(row.community_score) : null,
    status: String(row.status) as AnimeStatus,
    episodes_watched: Number(row.episodes_watched ?? 0),
    my_rating: row.my_rating != null ? Number(row.my_rating) : null,
    notes: String(row.notes ?? ''),
    date_added: String(row.date_added),
    date_updated: String(row.date_updated),
  };
}

export class EntryService {
  constructor(private readonly db: DbClient) {}

  async list(filter: ListEntriesFilter = {}): Promise<AnimeEntry[]> {
    const conditions: string[] = [];
    const args: (string | number)[] = [];

    if (filter.status) {
      conditions.push('status = ?');
      args.push(filter.status);
    }

    if (filter.year != null) {
      conditions.push('year = ?');
      args.push(filter.year);
    }

    if (filter.search) {
      conditions.push("(LOWER(title) LIKE ? OR LOWER(COALESCE(native_title, '')) LIKE ?)");
      const q = `%${filter.search.toLowerCase()}%`;
      args.push(q, q);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sortField = filter.sort ?? 'date_added';
    const defaultOrder = sortField === 'title' ? 'asc' : 'desc';
    const order = (filter.order ?? defaultOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    let orderClause: string;
    if (sortField === 'my_rating') {
      orderClause = `ORDER BY (my_rating IS NULL) ASC, my_rating ${order}, date_added DESC`;
    } else if (sortField === 'title') {
      orderClause = `ORDER BY LOWER(title) ${order}, id ASC`;
    } else {
      orderClause = `ORDER BY date_added ${order}, id ${order}`;
    }

    const sql = `SELECT * FROM anime_entry ${whereClause} ${orderClause}`;
    const result = await this.db.execute({ sql, args });
    let entries = result.rows.map(rowToEntry);

    if (filter.genre) {
      const targetGenre = filter.genre.toLowerCase();
      entries = entries.filter((entry) =>
        entry.genres.some((g) => g.toLowerCase() === targetGenre)
      );
    }

    return entries;
  }

  async getById(id: number): Promise<AnimeEntry | null> {
    const result = await this.db.execute({
      sql: 'SELECT * FROM anime_entry WHERE id = ?',
      args: [id],
    });
    const row = result.rows[0];
    return row ? rowToEntry(row) : null;
  }

  async getByAniListId(anilistId: number): Promise<AnimeEntry | null> {
    const result = await this.db.execute({
      sql: 'SELECT * FROM anime_entry WHERE anilist_id = ?',
      args: [anilistId],
    });
    const row = result.rows[0];
    return row ? rowToEntry(row) : null;
  }

  async create(input: CreateEntryInput): Promise<AnimeEntry> {
    if (input.anilist_id != null) {
      const existing = await this.getByAniListId(input.anilist_id);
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
      const result = await this.db.execute({
        sql: `
          INSERT INTO anime_entry (
            anilist_id, title, native_title, cover_url, genres, tags,
            total_episodes, season, year, community_score,
            status, episodes_watched, my_rating, notes,
            date_added, date_updated
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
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
          now,
        ],
      });

      const created = await this.getById(Number(result.lastInsertRowid));
      if (!created) {
        throw new ServiceError('Failed to retrieve newly created entry.', 500, 'CREATE_FAILED');
      }
      return created;
    } catch (err: unknown) {
      if (err instanceof ServiceError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('UNIQUE constraint failed') && msg.includes('anilist_id')) {
        throw new ServiceError('This AniList title is already in your list.', 409, 'DUPLICATE_ANILIST_ID');
      }
      throw err;
    }
  }

  async update(id: number, input: UpdateEntryInput): Promise<AnimeEntry> {
    const existing = await this.getById(id);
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

    await this.db.execute({
      sql: `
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
      `,
      args: [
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
        id,
      ],
    });

    return (await this.getById(id))!;
  }

  async delete(id: number): Promise<boolean> {
    const result = await this.db.execute({
      sql: 'DELETE FROM anime_entry WHERE id = ?',
      args: [id],
    });
    return Number(result.rowsAffected) > 0;
  }

  async getFilterMetadata(): Promise<{ genres: string[]; years: number[] }> {
    const all = await this.list({});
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
