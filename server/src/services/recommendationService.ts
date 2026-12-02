import type { AniListClientInterface } from '../clients/anilistClient.js';
import { MemoryCache } from '../cache/memoryCache.js';
import type { EntryService } from './entryService.js';
import type { AniListMedia, AnimeEntry, RecommendationItem } from '../types.js';

/**
 * Compute preference weight for a user's list entry.
 * Titles rated 8+ carry the strongest signal as required.
 */
export function computeEntryWeight(entry: AnimeEntry): number {
  if (entry.status === 'DROPPED') return -0.75;

  if (entry.my_rating != null) {
    if (entry.my_rating >= 9.5) return 4.0;
    if (entry.my_rating >= 9.0) return 3.2;
    if (entry.my_rating >= 8.5) return 2.6;
    if (entry.my_rating >= 8.0) return 2.0;
    if (entry.my_rating >= 7.0) return 0.9;
    if (entry.my_rating >= 6.0) return 0.3;
    return -0.5;
  }

  if (entry.status === 'COMPLETED') return 0.7;
  if (entry.status === 'WATCHING') return 0.6;
  return 0.15;
}

/**
 * Build genre and tag affinity maps weighted by user ratings.
 */
export function buildTasteProfile(entries: AnimeEntry[]): {
  genreWeights: Map<string, number>;
  tagWeights: Map<string, number>;
  topGenres: string[];
} {
  const genreWeights = new Map<string, number>();
  const tagWeights = new Map<string, number>();

  for (const entry of entries) {
    const w = computeEntryWeight(entry);
    for (const genre of entry.genres) {
      genreWeights.set(genre, (genreWeights.get(genre) ?? 0) + w);
    }
    for (const tag of entry.tags) {
      tagWeights.set(tag, (tagWeights.get(tag) ?? 0) + w * 0.7);
    }
  }

  const topGenres = Array.from(genreWeights.entries())
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([genre]) => genre);

  return { genreWeights, tagWeights, topGenres };
}

export interface RawDirectRec {
  sourceEntry: AnimeEntry;
  media: AniListMedia;
  communityRecRating: number;
}

/**
 * Pure ranking & filtering function for testability:
 * Combines AniList direct recommendations + genre/tag affinity candidates,
 * filters by minScore, excludes anything already in the user's list, and
 * attaches a clear "Because you liked X" reason.
 */
export function rankRecommendations(params: {
  entries: AnimeEntry[];
  directRecs: RawDirectRec[];
  affinityCandidates: AniListMedia[];
  minScore: number;
  limit?: number;
}): RecommendationItem[] {
  const { entries, directRecs, affinityCandidates, minScore, limit = 16 } = params;

  const ownedAniListIds = new Set<number>(
    entries.filter((e) => e.anilist_id != null).map((e) => e.anilist_id!)
  );
  const ownedNormalizedTitles = new Set<string>(
    entries.map((e) => e.title.trim().toLowerCase())
  );

  const { genreWeights, tagWeights } = buildTasteProfile(entries);

  const isOwned = (media: AniListMedia): boolean =>
    ownedAniListIds.has(media.id) ||
    ownedNormalizedTitles.has(media.title.trim().toLowerCase());

  const meetsScoreThreshold = (media: AniListMedia): boolean =>
    media.averageScore != null && media.averageScore >= minScore;

  interface CandidateAcc {
    media: AniListMedia;
    directScore: number;
    affinityScore: number;
    bestSourceTitle: string | null;
    bestSourceWeight: number;
    matchedGenres: string[];
  }

  const candidates = new Map<number, CandidateAcc>();

  const computeAffinity = (media: AniListMedia): { score: number; matchedGenres: string[] } => {
    let score = 0;
    const matchedGenres: Array<{ genre: string; weight: number }> = [];

    for (const g of media.genres) {
      const w = genreWeights.get(g) ?? 0;
      if (w > 0) {
        score += w;
        matchedGenres.push({ genre: g, weight: w });
      }
    }
    for (const t of media.tags) {
      const w = tagWeights.get(t) ?? 0;
      if (w > 0) score += w * 0.5;
    }

    matchedGenres.sort((a, b) => b.weight - a.weight);
    return {
      score,
      matchedGenres: matchedGenres.slice(0, 2).map((m) => m.genre),
    };
  };

  // 1. Direct AniList recommendations from user's top-rated entries
  for (const rec of directRecs) {
    if (isOwned(rec.media) || !meetsScoreThreshold(rec.media)) continue;

    const sourceWeight = Math.max(0.5, computeEntryWeight(rec.sourceEntry));
    const recSignal = Math.log10(Math.max(1, rec.communityRecRating) + 10);
    const contribution = sourceWeight * 3.0 * recSignal;

    const existing = candidates.get(rec.media.id);
    if (existing) {
      existing.directScore += contribution;
      if (sourceWeight > existing.bestSourceWeight) {
        existing.bestSourceWeight = sourceWeight;
        existing.bestSourceTitle = rec.sourceEntry.title;
      }
    } else {
      const affinity = computeAffinity(rec.media);
      candidates.set(rec.media.id, {
        media: rec.media,
        directScore: contribution,
        affinityScore: affinity.score,
        bestSourceTitle: rec.sourceEntry.title,
        bestSourceWeight: sourceWeight,
        matchedGenres: affinity.matchedGenres,
      });
    }
  }

  // 2. Genre/tag affinity candidates
  for (const media of affinityCandidates) {
    if (isOwned(media) || !meetsScoreThreshold(media)) continue;
    if (candidates.has(media.id)) continue;

    const affinity = computeAffinity(media);
    if (affinity.score <= 0) continue;

    // Find the user's highest-rated entry sharing the top matched genre for a personal reason
    const topGenre = affinity.matchedGenres[0];
    const exemplar = entries
      .filter((e) => computeEntryWeight(e) > 0 && (!topGenre || e.genres.includes(topGenre)))
      .sort((a, b) => computeEntryWeight(b) - computeEntryWeight(a))[0];

    candidates.set(media.id, {
      media,
      directScore: 0,
      affinityScore: affinity.score,
      bestSourceTitle: exemplar?.title ?? null,
      bestSourceWeight: exemplar ? computeEntryWeight(exemplar) : 0,
      matchedGenres: affinity.matchedGenres,
    });
  }

  const ranked: RecommendationItem[] = Array.from(candidates.values()).map((acc) => {
    const qualityBonus = ((acc.media.averageScore ?? minScore) - 70) * 0.15;
    const matchScore = Number((acc.directScore + acc.affinityScore + qualityBonus).toFixed(2));

    let source: RecommendationItem['source'] = 'affinity';
    if (acc.directScore > 0 && acc.affinityScore > 0) source = 'hybrid';
    else if (acc.directScore > 0) source = 'anilist';

    let reason: string;
    if (acc.directScore > 0 && acc.bestSourceTitle) {
      reason = `Because you liked ${acc.bestSourceTitle}`;
    } else if (acc.bestSourceTitle && acc.matchedGenres.length > 0) {
      reason = `Because you liked ${acc.bestSourceTitle} (${acc.matchedGenres.join(' & ')})`;
    } else if (acc.matchedGenres.length > 0) {
      reason = `Matches your favorite genres: ${acc.matchedGenres.join(' & ')}`;
    } else {
      reason = 'Highly rated by the AniList community';
    }

    return {
      ...acc.media,
      reason,
      source,
      matchScore,
    };
  });

  return ranked
    .sort((a, b) => b.matchScore - a.matchScore || (b.averageScore ?? 0) - (a.averageScore ?? 0))
    .slice(0, limit);
}

export interface RecommendationResponse {
  minScore: number;
  topGenres: string[];
  basedOn: string[];
  items: RecommendationItem[];
  stale: boolean;
  fromCache?: boolean;
  warning?: string;
}

export class RecommendationService {
  private readonly computedCache = new MemoryCache<RecommendationResponse>(40);

  constructor(
    private readonly anilist: AniListClientInterface,
    private readonly entries: EntryService
  ) {}

  private computeListFingerprint(entries: AnimeEntry[], minScore: number): string {
    let latestUpdated = '';
    for (const e of entries) {
      if (e.date_updated > latestUpdated) latestUpdated = e.date_updated;
    }
    return `recs:${entries.length}:${latestUpdated}:${minScore}`;
  }

  async getRecommendations(minScore = 75): Promise<RecommendationResponse> {
    const entries = await this.entries.list({});

    if (entries.length === 0) {
      return {
        minScore,
        topGenres: [],
        basedOn: [],
        items: [],
        stale: false,
        fromCache: false,
      };
    }

    const cacheKey = this.computeListFingerprint(entries, minScore);
    const cached = this.computedCache.get(cacheKey);
    if (cached) {
      return { ...cached, fromCache: true };
    }

    const { topGenres } = buildTasteProfile(entries);

    // Pick top seed titles (prioritize 8+ rated entries with anilist_id)
    const ratedSeeds = entries
      .filter((e) => e.anilist_id != null && computeEntryWeight(e) > 0)
      .sort((a, b) => computeEntryWeight(b) - computeEntryWeight(a))
      .slice(0, 5);

    const directRecs: RawDirectRec[] = [];
    let stale = false;
    let warning: string | undefined;

    // Fetch direct AniList recommendations for top seeds
    const directResults = await Promise.allSettled(
      ratedSeeds.map(async (seed) => {
        const res = await this.anilist.getRecommendationsForMedia(seed.anilist_id!, 8);
        return { seed, res };
      })
    );

    for (const outcome of directResults) {
      if (outcome.status === 'fulfilled') {
        const { seed, res } = outcome.value;
        if (res.stale) stale = true;
        if (res.warning && !warning) warning = res.warning;
        for (const item of res.data) {
          directRecs.push({
            sourceEntry: seed,
            media: item.media,
            communityRecRating: item.rating,
          });
        }
      } else if (!warning) {
        warning = 'Some AniList recommendation sources were temporarily unavailable.';
      }
    }

    // Fetch genre-affinity discovery candidates
    let affinityCandidates: AniListMedia[] = [];
    if (topGenres.length > 0) {
      try {
        const discoverRes = await this.anilist.discoverByGenres(topGenres.slice(0, 3), minScore, 24);
        affinityCandidates = discoverRes.data;
        if (discoverRes.stale) stale = true;
        if (discoverRes.warning && !warning) warning = discoverRes.warning;
      } catch (err) {
        if (!warning) {
          warning =
            err instanceof Error
              ? `Genre discovery unavailable: ${err.message}`
              : 'Genre discovery temporarily unavailable.';
        }
      }
    }

    const items = rankRecommendations({
      entries,
      directRecs,
      affinityCandidates,
      minScore,
      limit: 18,
    });

    const response: RecommendationResponse = {
      minScore,
      topGenres,
      basedOn: ratedSeeds.map((s) => s.title),
      items,
      stale,
      fromCache: false,
      warning,
    };

    if (!stale) {
      this.computedCache.set(cacheKey, response, 30 * 60_000);
    }

    return response;
  }
}
