import type { AniListClientInterface } from '../clients/anilistClient.js';
import type { EntryService } from './entryService.js';
import type { AnimeSeason, SeasonalMediaItem } from '../types.js';

export type SeasonTab = 'current' | 'next' | 'upcoming';

const SEASON_ORDER: AnimeSeason[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];

export function getSeasonForDate(date: Date = new Date()): { season: AnimeSeason; year: number } {
  const month = date.getMonth() + 1; // 1..12
  const year = date.getFullYear();

  if (month <= 3) return { season: 'WINTER', year };
  if (month <= 6) return { season: 'SPRING', year };
  if (month <= 9) return { season: 'SUMMER', year };
  return { season: 'FALL', year };
}

export function getNextSeason(season: AnimeSeason, year: number): { season: AnimeSeason; year: number } {
  const idx = SEASON_ORDER.indexOf(season);
  if (idx === 3) {
    return { season: 'WINTER', year: year + 1 };
  }
  return { season: SEASON_ORDER[idx + 1], year };
}

export class SeasonService {
  constructor(
    private readonly anilist: AniListClientInterface,
    private readonly entries: EntryService
  ) {}

  async getSeasonReleases(
    tab: SeasonTab = 'current',
    customSeason?: AnimeSeason,
    customYear?: number
  ): Promise<{
    tab: SeasonTab;
    label: string;
    season: AnimeSeason | null;
    year: number | null;
    items: SeasonalMediaItem[];
    fromCache: boolean;
    stale: boolean;
    warning?: string;
  }> {
    const current = getSeasonForDate();
    const next = getNextSeason(current.season, current.year);

    let season: AnimeSeason | null = null;
    let year: number | null = null;
    let label = 'Upcoming Releases';
    let result;

    if (customSeason && customYear) {
      season = customSeason;
      year = customYear;
      label = `${formatSeasonName(season)} ${year}`;
      result = await this.anilist.getSeasonalAnime(season, year, 24);
    } else if (tab === 'current') {
      season = current.season;
      year = current.year;
      label = `${formatSeasonName(season)} ${year}`;
      result = await this.anilist.getSeasonalAnime(season, year, 24);
    } else if (tab === 'next') {
      season = next.season;
      year = next.year;
      label = `${formatSeasonName(season)} ${year}`;
      result = await this.anilist.getSeasonalAnime(season, year, 24);
    } else {
      result = await this.anilist.getUpcomingAnime(24);
    }

    const userEntries = await this.entries.list({});
    const byAniListId = new Map(
      userEntries
        .filter((e) => e.anilist_id != null)
        .map((e) => [e.anilist_id!, e])
    );

    const items: SeasonalMediaItem[] = result.data.map((media) => {
      const existing = byAniListId.get(media.id);
      return {
        ...media,
        inList: Boolean(existing),
        entryId: existing?.id ?? null,
        entryStatus: existing?.status ?? null,
      };
    });

    return {
      tab,
      label,
      season,
      year,
      items,
      fromCache: result.fromCache,
      stale: result.stale,
      warning: result.warning,
    };
  }
}

function formatSeasonName(season: AnimeSeason): string {
  return season.charAt(0) + season.slice(1).toLowerCase();
}
