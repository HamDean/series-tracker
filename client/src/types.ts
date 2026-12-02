export type AnimeStatus =
  | 'WATCHING'
  | 'COMPLETED'
  | 'PLAN_TO_WATCH'
  | 'ON_HOLD'
  | 'DROPPED';

export type AnimeSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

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

export interface CreateEntryPayload {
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

export interface UpdateEntryPayload {
  title?: string;
  status?: AnimeStatus;
  episodes_watched?: number;
  my_rating?: number | null;
  notes?: string;
  total_episodes?: number | null;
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

export const STATUS_LABELS: Record<AnimeStatus, string> = {
  WATCHING: 'Watching',
  COMPLETED: 'Completed',
  PLAN_TO_WATCH: 'Plan to Watch',
  ON_HOLD: 'On Hold',
  DROPPED: 'Dropped',
};

export const SEASON_LABELS: Record<AnimeSeason, string> = {
  WINTER: 'Winter',
  SPRING: 'Spring',
  SUMMER: 'Summer',
  FALL: 'Fall',
};
