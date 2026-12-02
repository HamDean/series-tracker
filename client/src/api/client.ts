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

export function listEntries(params: {
  status?: AnimeStatus | 'ALL';
  genre?: string;
  year?: string;
  search?: string;
  sort?: 'date_added' | 'my_rating' | 'title';
  order?: 'asc' | 'desc';
}) {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.genre) qs.set('genre', params.genre);
  if (params.year) qs.set('year', params.year);
  if (params.search) qs.set('search', params.search);
  if (params.sort) qs.set('sort', params.sort);
  if (params.order) qs.set('order', params.order);

  const queryStr = qs.toString();
  return apiFetch<{
    entries: AnimeEntry[];
    filters: { genres: string[]; years: number[] };
  }>(`/api/entries${queryStr ? `?${queryStr}` : ''}`);
}

export function createEntry(payload: CreateEntryPayload) {
  return apiFetch<{ entry: AnimeEntry }>('/api/entries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateEntry(id: number, payload: UpdateEntryPayload) {
  return apiFetch<{ entry: AnimeEntry }>(`/api/entries/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteEntry(id: number) {
  return apiFetch<void>(`/api/entries/${id}`, { method: 'DELETE' });
}

export function searchAniList(q: string) {
  const qs = new URLSearchParams({ q });
  return apiFetch<{
    results: AniListMedia[];
    fromCache: boolean;
    stale: boolean;
    warning?: string;
  }>(`/api/anilist/search?${qs.toString()}`);
}

export function getSeasons(params: {
  tab: 'current' | 'next' | 'upcoming';
  season?: AnimeSeason;
  year?: number;
}) {
  const qs = new URLSearchParams({ tab: params.tab });
  if (params.season) qs.set('season', params.season);
  if (params.year) qs.set('year', String(params.year));
  return apiFetch<{
    tab: 'current' | 'next' | 'upcoming';
    label: string;
    season: AnimeSeason | null;
    year: number | null;
    items: SeasonalMediaItem[];
    fromCache: boolean;
    stale: boolean;
    warning?: string;
  }>(`/api/seasons?${qs.toString()}`);
}

export function getRecommendations(minScore: number) {
  const qs = new URLSearchParams({ minScore: String(minScore) });
  return apiFetch<{
    minScore: number;
    topGenres: string[];
    basedOn: string[];
    items: RecommendationItem[];
    stale: boolean;
    warning?: string;
  }>(`/api/recommendations?${qs.toString()}`);
}
