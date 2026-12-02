import type {
  AniListMedia,
  AnimeEntry,
  AnimeSeason,
  AnimeStatus,
  CreateEntryPayload,
  RecommendationItem,
  SeasonalMediaItem,
  UpdateEntryPayload,
} from '../types';
import { getCached, invalidateCacheByPrefix, setCached } from './cache';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ListEntriesResponse {
  entries: AnimeEntry[];
  filters: { genres: string[]; years: number[] };
}

export interface SeasonsResponse {
  tab: 'current' | 'next' | 'upcoming';
  label: string;
  season: AnimeSeason | null;
  year: number | null;
  items: SeasonalMediaItem[];
  fromCache: boolean;
  stale: boolean;
  warning?: string;
}

export interface RecommendationsResponse {
  minScore: number;
  topGenres: string[];
  basedOn: string[];
  items: RecommendationItem[];
  stale: boolean;
  fromCache?: boolean;
  warning?: string;
}

export interface SearchAniListResponse {
  results: AniListMedia[];
  fromCache: boolean;
  stale: boolean;
  warning?: string;
}

const TTL = {
  entries: 30_000,
  seasons: 10 * 60_000,
  recommendations: 5 * 60_000,
  search: 5 * 60_000,
};

const inflight = new Map<string, Promise<unknown>>();

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      body.error || `Request failed (${res.status})`,
      res.status,
      body.code
    );
  }
  return body as T;
}

function dedupedCachedFetch<T>(
  cacheKey: string,
  url: string,
  ttlMs: number,
  options?: { forceRefresh?: boolean }
): Promise<T> {
  if (!options?.forceRefresh) {
    const hit = getCached<T>(cacheKey);
    if (hit?.isFresh) {
      return Promise.resolve(hit.data);
    }
  }

  const existing = inflight.get(cacheKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = apiFetch<T>(url)
    .then((data) => {
      setCached(cacheKey, data, ttlMs);
      return data;
    })
    .finally(() => {
      inflight.delete(cacheKey);
    });

  inflight.set(cacheKey, promise);
  return promise;
}

export function getEntriesCacheKey(params: {
  status?: AnimeStatus | 'ALL';
  genre?: string;
  year?: string;
  search?: string;
  sort?: 'date_added' | 'my_rating' | 'title';
  order?: 'asc' | 'desc';
}): string {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.genre) qs.set('genre', params.genre);
  if (params.year) qs.set('year', params.year);
  if (params.search) qs.set('search', params.search);
  if (params.sort) qs.set('sort', params.sort);
  if (params.order) qs.set('order', params.order);
  return `entries:${qs.toString()}`;
}

export function getCachedEntries(
  params: Parameters<typeof getEntriesCacheKey>[0]
): ListEntriesResponse | null {
  return getCached<ListEntriesResponse>(getEntriesCacheKey(params))?.data ?? null;
}

export function listEntries(
  params: Parameters<typeof getEntriesCacheKey>[0],
  options?: { forceRefresh?: boolean }
): Promise<ListEntriesResponse> {
  const key = getEntriesCacheKey(params);
  const queryStr = key.slice('entries:'.length);
  const url = `/api/entries${queryStr ? `?${queryStr}` : ''}`;
  return dedupedCachedFetch<ListEntriesResponse>(key, url, TTL.entries, options);
}

export async function createEntry(payload: CreateEntryPayload) {
  const res = await apiFetch<{ entry: AnimeEntry }>('/api/entries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  invalidateCacheByPrefix(['entries:', 'seasons:', 'recommendations:']);
  return res;
}

export async function updateEntry(id: number, payload: UpdateEntryPayload) {
  const res = await apiFetch<{ entry: AnimeEntry }>(`/api/entries/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  invalidateCacheByPrefix(['entries:', 'seasons:', 'recommendations:']);
  return res;
}

export async function deleteEntry(id: number) {
  await apiFetch<void>(`/api/entries/${id}`, { method: 'DELETE' });
  invalidateCacheByPrefix(['entries:', 'seasons:', 'recommendations:']);
}

export function searchAniList(q: string): Promise<SearchAniListResponse> {
  const normalized = q.trim().toLowerCase();
  const key = `search:${normalized}`;
  const qs = new URLSearchParams({ q: q.trim() });
  return dedupedCachedFetch<SearchAniListResponse>(
    key,
    `/api/anilist/search?${qs.toString()}`,
    TTL.search
  );
}

export function getSeasonsCacheKey(params: {
  tab: 'current' | 'next' | 'upcoming';
  season?: AnimeSeason;
  year?: number;
}): string {
  const qs = new URLSearchParams({ tab: params.tab });
  if (params.season) qs.set('season', params.season);
  if (params.year) qs.set('year', String(params.year));
  return `seasons:${qs.toString()}`;
}

export function getCachedSeasons(
  params: Parameters<typeof getSeasonsCacheKey>[0]
): SeasonsResponse | null {
  return getCached<SeasonsResponse>(getSeasonsCacheKey(params))?.data ?? null;
}

export function getSeasons(
  params: Parameters<typeof getSeasonsCacheKey>[0],
  options?: { forceRefresh?: boolean }
): Promise<SeasonsResponse> {
  const key = getSeasonsCacheKey(params);
  const queryStr = key.slice('seasons:'.length);
  return dedupedCachedFetch<SeasonsResponse>(key, `/api/seasons?${queryStr}`, TTL.seasons, options);
}

export function getCachedRecommendations(minScore: number): RecommendationsResponse | null {
  return getCached<RecommendationsResponse>(`recommendations:${minScore}`)?.data ?? null;
}

export function getRecommendations(
  minScore: number,
  options?: { forceRefresh?: boolean }
): Promise<RecommendationsResponse> {
  const key = `recommendations:${minScore}`;
  const qs = new URLSearchParams({ minScore: String(minScore) });
  return dedupedCachedFetch<RecommendationsResponse>(
    key,
    `/api/recommendations?${qs.toString()}`,
    TTL.recommendations,
    options
  );
}
