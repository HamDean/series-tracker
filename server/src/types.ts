export const ANIME_STATUSES = [
  'WATCHING',
  'COMPLETED',
  'PLAN_TO_WATCH',
  'ON_HOLD',
  'DROPPED',
] as const;

export type AnimeStatus = (typeof ANIME_STATUSES)[number];

export const ANIME_SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
export type AnimeSeason = (typeof ANIME_SEASONS)[number];

export interface AnimeEntry {
  id: number;
  anilist_id: number | null;
  title: string;
  native_title: string | null;
  cover_url: string | null;
  genres: string[];
  tags: string[];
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

export interface CreateEntryInput {
  anilist_id?: number | null;
  title: string;
  native_title?: string | null;
  cover_url?: string | null;
  genres?: string[];
  tags?: string[];
  total_episodes?: number | null;
  season?: AnimeSeason | null;
  year?: number | null;
  community_score?: number | null;
  status?: AnimeStatus;
  episodes_watched?: number;
  my_rating?: number | null;
  notes?: string;
}

export interface UpdateEntryInput {
  title?: string;
  native_title?: string | null;
  cover_url?: string | null;
  genres?: string[];
  tags?: string[];
  total_episodes?: number | null;
  season?: AnimeSeason | null;
  year?: number | null;
  community_score?: number | null;
  status?: AnimeStatus;
  episodes_watched?: number;
  my_rating?: number | null;
  notes?: string;
}

export interface ListEntriesFilter {
  status?: AnimeStatus;
  genre?: string;
  year?: number;
  search?: string;
  sort?: 'date_added' | 'my_rating' | 'title';
  order?: 'asc' | 'desc';
}

export interface AniListMedia {
  id: number;
  title: string;
  nativeTitle: string | null;
  coverUrl: string | null;
  genres: string[];
  tags: string[];
  episodes: number | null;
  season: AnimeSeason | null;
  seasonYear: number | null;
  averageScore: number | null;
  format: string | null;
  status: string | null;
  studios: string[];
  description: string | null;
}

export interface SeasonalMediaItem extends AniListMedia {
  inList: boolean;
  entryId: number | null;
  entryStatus: AnimeStatus | null;
}

export interface RecommendationItem extends AniListMedia {
  reason: string;
  source: 'anilist' | 'affinity' | 'hybrid';
  matchScore: number;
}
