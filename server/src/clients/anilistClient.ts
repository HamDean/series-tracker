import type { DbClient } from '../db/database.js';
import { MemoryCache } from '../cache/memoryCache.js';
import type { AniListMedia, AnimeSeason } from '../types.js';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const MAX_REQUESTS_PER_MINUTE = 80; // Safety margin under AniList's ~90 req/min limit

export class AniListError extends Error {
  statusCode: number;
  retryable: boolean;

  constructor(message: string, statusCode = 502, retryable = true) {
    super(message);
    this.name = 'AniListError';
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export interface CachedResult<T> {
  data: T;
  fromCache: boolean;
  stale: boolean;
  warning?: string;
}

interface RawAniListMedia {
  id: number;
  title?: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  };
  coverImage?: {
    large?: string | null;
    extraLarge?: string | null;
  };
  genres?: string[] | null;
  tags?: Array<{ name: string; rank?: number; isMediaSpoiler?: boolean }> | null;
  episodes?: number | null;
  season?: AnimeSeason | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  format?: string | null;
  status?: string | null;
  studios?: {
    nodes?: Array<{ name: string; isAnimationStudio?: boolean }>;
  } | null;
  description?: string | null;
}

function mapMedia(raw: RawAniListMedia): AniListMedia {
  const title = raw.title?.english || raw.title?.romaji || raw.title?.native || 'Untitled';
  const tags = (raw.tags ?? [])
    .filter((t) => !t.isMediaSpoiler && (t.rank ?? 0) >= 60)
    .slice(0, 8)
    .map((t) => t.name);

  const studios = (raw.studios?.nodes ?? [])
    .filter((s) => s.isAnimationStudio !== false)
    .map((s) => s.name);

  return {
    id: raw.id,
    title,
    nativeTitle: raw.title?.native ?? null,
    coverUrl: raw.coverImage?.extraLarge || raw.coverImage?.large || null,
    genres: raw.genres ?? [],
    tags,
    episodes: raw.episodes ?? null,
    season: raw.season ?? null,
    seasonYear: raw.seasonYear ?? null,
    averageScore: raw.averageScore ?? null,
    format: raw.format ?? null,
    status: raw.status ?? null,
    studios,
    description: raw.description
      ? raw.description.replace(/<[^>]+>/g, '').trim()
      : null,
  };
}

const MEDIA_FIELDS = `
  id
  title { english romaji native }
  coverImage { large extraLarge }
  genres
  tags { name rank isMediaSpoiler }
  episodes
  season
  seasonYear
  averageScore
  format
  status
  studios(isMain: true) { nodes { name isAnimationStudio } }
  description(asHtml: false)
`;

export interface AniListClientInterface {
  searchAnime(query: string, perPage?: number): Promise<CachedResult<AniListMedia[]>>;
  getSeasonalAnime(
    season: AnimeSeason,
    seasonYear: number,
    perPage?: number
  ): Promise<CachedResult<AniListMedia[]>>;
  getUpcomingAnime(perPage?: number): Promise<CachedResult<AniListMedia[]>>;
  getRecommendationsForMedia(
    anilistId: number,
    perPage?: number
  ): Promise<CachedResult<Array<{ media: AniListMedia; rating: number }>>>;
  discoverByGenres(
    genres: string[],
    minScore: number,
    perPage?: number
  ): Promise<CachedResult<AniListMedia[]>>;
}

export class AniListClient implements AniListClientInterface {
  private requestTimestamps: number[] = [];
  private readonly l1Cache = new MemoryCache<unknown>(150);

  constructor(private readonly db: DbClient) {}

  private checkRateLimit(): void {
    const now = Date.now();
    const oneMinuteAgo = now - 60_000;
    this.requestTimestamps = this.requestTimestamps.filter((ts) => ts > oneMinuteAgo);

    if (this.requestTimestamps.length >= MAX_REQUESTS_PER_MINUTE) {
      throw new AniListError(
        'AniList rate limit reached locally. Please wait a moment and try again.',
        429,
        true
      );
    }

    this.requestTimestamps.push(now);
  }

  private async readCache<T>(key: string): Promise<{ payload: T; expired: boolean } | null> {
    const res = await this.db.execute({
      sql: 'SELECT payload, expires_at FROM anilist_cache WHERE cache_key = ?',
      args: [key],
    });
    const row = res.rows[0];
    if (!row || typeof row.payload !== 'string' || typeof row.expires_at !== 'string') return null;
    try {
      const payload = JSON.parse(row.payload) as T;
      const expired = Date.now() > Date.parse(row.expires_at);
      return { payload, expired };
    } catch {
      return null;
    }
  }

  private async writeCache<T>(key: string, payload: T, ttlMs: number): Promise<void> {
    const now = new Date();
    const expires = new Date(now.getTime() + ttlMs);
    await this.db.execute({
      sql: `
        INSERT INTO anilist_cache (cache_key, payload, fetched_at, expires_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(cache_key) DO UPDATE SET
          payload = excluded.payload,
          fetched_at = excluded.fetched_at,
          expires_at = excluded.expires_at
      `,
      args: [key, JSON.stringify(payload), now.toISOString(), expires.toISOString()],
    });
  }

  private async queryGraphQL<T>(
    cacheKey: string,
    ttlMs: number,
    query: string,
    variables: Record<string, unknown>,
    transform: (data: unknown) => T
  ): Promise<CachedResult<T>> {
    // L1: In-memory cache (zero Turso round-trips on warm invocations)
    const l1Hit = this.l1Cache.getWithMeta(cacheKey);
    if (l1Hit && !l1Hit.expired) {
      return { data: l1Hit.value as T, fromCache: true, stale: false };
    }

    // L2: Persistent SQLite/Turso cache
    const cached = await this.readCache<T>(cacheKey);
    if (cached && !cached.expired) {
      this.l1Cache.set(cacheKey, cached.payload, Math.min(ttlMs, 10 * 60_000));
      return { data: cached.payload, fromCache: true, stale: false };
    }

    try {
      this.checkRateLimit();

      const response = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(10_000),
      });

      if (response.status === 429) {
        throw new AniListError('AniList API rate limit exceeded. Try again shortly.', 429, true);
      }

      if (!response.ok) {
        throw new AniListError(`AniList API returned HTTP ${response.status}.`, 502, true);
      }

      const json = (await response.json()) as {
        data?: unknown;
        errors?: Array<{ message: string }>;
      };

      if (json.errors && json.errors.length > 0 && !json.data) {
        throw new AniListError(json.errors[0].message || 'AniList GraphQL error.', 502, false);
      }

      const transformed = transform(json.data);
      this.l1Cache.set(cacheKey, transformed, Math.min(ttlMs, 10 * 60_000));
      await this.writeCache(cacheKey, transformed, ttlMs);
      return { data: transformed, fromCache: false, stale: false };
    } catch (err) {
      // Graceful degradation: serve stale L2 or L1 cached data when AniList fails
      const fallback = cached?.payload ?? (l1Hit?.value as T | undefined);
      if (fallback !== undefined) {
        return {
          data: fallback,
          fromCache: true,
          stale: true,
          warning:
            err instanceof Error
              ? `Showing cached data (AniList unavailable: ${err.message})`
              : 'Showing cached data (AniList unavailable).',
        };
      }
      if (err instanceof AniListError) throw err;
      throw new AniListError(
        err instanceof Error ? `Could not reach AniList: ${err.message}` : 'Could not reach AniList.',
        503,
        true
      );
    }
  }

  async searchAnime(query: string, perPage = 10): Promise<CachedResult<AniListMedia[]>> {
    const normalized = query.trim().toLowerCase();
    const cacheKey = `search:${normalized}:${perPage}`;
    const gql = `
      query SearchAnime($search: String, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(search: $search, type: ANIME, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
            ${MEDIA_FIELDS}
          }
        }
      }
    `;

    return this.queryGraphQL(cacheKey, 15 * 60_000, gql, { search: query.trim(), perPage }, (data) => {
      const page = (data as { Page?: { media?: RawAniListMedia[] } })?.Page;
      return (page?.media ?? []).map(mapMedia);
    });
  }

  async getSeasonalAnime(
    season: AnimeSeason,
    seasonYear: number,
    perPage = 24
  ): Promise<CachedResult<AniListMedia[]>> {
    const cacheKey = `season:${season}:${seasonYear}:${perPage}`;
    const gql = `
      query SeasonalAnime($season: MediaSeason, $seasonYear: Int, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(
            season: $season,
            seasonYear: $seasonYear,
            type: ANIME,
            format_in: [TV, TV_SHORT, ONA, MOVIE],
            sort: [POPULARITY_DESC, SCORE_DESC]
          ) {
            ${MEDIA_FIELDS}
          }
        }
      }
    `;

    return this.queryGraphQL(
      cacheKey,
      3 * 60 * 60_000,
      gql,
      { season, seasonYear, perPage },
      (data) => {
        const page = (data as { Page?: { media?: RawAniListMedia[] } })?.Page;
        return (page?.media ?? []).map(mapMedia);
      }
    );
  }

  async getUpcomingAnime(perPage = 24): Promise<CachedResult<AniListMedia[]>> {
    const cacheKey = `upcoming:${perPage}`;
    const gql = `
      query UpcomingAnime($perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(
            status: NOT_YET_RELEASED,
            type: ANIME,
            format_in: [TV, TV_SHORT, ONA, MOVIE],
            sort: [POPULARITY_DESC]
          ) {
            ${MEDIA_FIELDS}
          }
        }
      }
    `;

    return this.queryGraphQL(cacheKey, 3 * 60 * 60_000, gql, { perPage }, (data) => {
      const page = (data as { Page?: { media?: RawAniListMedia[] } })?.Page;
      return (page?.media ?? []).map(mapMedia);
    });
  }

  async getRecommendationsForMedia(
    anilistId: number,
    perPage = 8
  ): Promise<CachedResult<Array<{ media: AniListMedia; rating: number }>>> {
    const cacheKey = `recs:${anilistId}:${perPage}`;
    const gql = `
      query MediaRecommendations($id: Int, $perPage: Int) {
        Media(id: $id, type: ANIME) {
          recommendations(perPage: $perPage, sort: RATING_DESC) {
            nodes {
              rating
              mediaRecommendation {
                ${MEDIA_FIELDS}
              }
            }
          }
        }
      }
    `;

    return this.queryGraphQL(cacheKey, 6 * 60 * 60_000, gql, { id: anilistId, perPage }, (data) => {
      const nodes =
        (
          data as {
            Media?: {
              recommendations?: {
                nodes?: Array<{ rating?: number; mediaRecommendation?: RawAniListMedia | null }>;
              };
            };
          }
        )?.Media?.recommendations?.nodes ?? [];

      return nodes
        .filter((n) => n.mediaRecommendation != null)
        .map((n) => ({
          media: mapMedia(n.mediaRecommendation!),
          rating: n.rating ?? 0,
        }));
    });
  }

  async discoverByGenres(
    genres: string[],
    minScore: number,
    perPage = 20
  ): Promise<CachedResult<AniListMedia[]>> {
    const sortedGenres = [...genres].sort();
    const cacheKey = `discover:${sortedGenres.join(',')}:${minScore}:${perPage}`;
    const gql = `
      query DiscoverByGenres($genreIn: [String], $minScore: Int, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          media(
            type: ANIME,
            genre_in: $genreIn,
            averageScore_greater: $minScore,
            status_in: [FINISHED, RELEASING],
            sort: [SCORE_DESC, POPULARITY_DESC]
          ) {
            ${MEDIA_FIELDS}
          }
        }
      }
    `;

    return this.queryGraphQL(
      cacheKey,
      6 * 60 * 60_000,
      gql,
      { genreIn: sortedGenres, minScore: Math.max(0, minScore - 1), perPage },
      (data) => {
        const page = (data as { Page?: { media?: RawAniListMedia[] } })?.Page;
        return (page?.media ?? []).map(mapMedia);
      }
    );
  }
}
