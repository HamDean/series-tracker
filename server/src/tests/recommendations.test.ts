import { describe, it, expect } from 'vitest';
import {
  buildTasteProfile,
  computeEntryWeight,
  rankRecommendations,
} from '../services/recommendationService.js';
import type { AniListMedia, AnimeEntry } from '../types.js';

function makeEntry(overrides: Partial<AnimeEntry>): AnimeEntry {
  return {
    id: 1,
    anilist_id: 100,
    title: 'Sample Entry',
    native_title: null,
    cover_url: null,
    genres: ['Fantasy'],
    tags: ['Magic'],
    total_episodes: 12,
    season: 'FALL',
    year: 2023,
    community_score: 85,
    status: 'COMPLETED',
    episodes_watched: 12,
    my_rating: 8.5,
    notes: '',
    date_added: '2026-01-01T00:00:00.000Z',
    date_updated: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeMedia(overrides: Partial<AniListMedia>): AniListMedia {
  return {
    id: 200,
    title: 'Candidate Anime',
    nativeTitle: null,
    coverUrl: null,
    genres: ['Fantasy'],
    tags: ['Magic'],
    episodes: 12,
    season: 'SPRING',
    seasonYear: 2022,
    averageScore: 84,
    format: 'TV',
    status: 'FINISHED',
    studios: ['Studio A'],
    description: null,
    ...overrides,
  };
}

describe('Recommendation Logic', () => {
  it('weights 8+ rated entries much higher than lower-rated or dropped entries', () => {
    const ten = computeEntryWeight(makeEntry({ my_rating: 10 }));
    const eight = computeEntryWeight(makeEntry({ my_rating: 8 }));
    const seven = computeEntryWeight(makeEntry({ my_rating: 7 }));
    const dropped = computeEntryWeight(makeEntry({ status: 'DROPPED', my_rating: null }));

    expect(ten).toBeGreaterThan(eight);
    expect(eight).toBeGreaterThan(seven);
    expect(dropped).toBeLessThan(0);
  });

  it('builds top genres weighted by user ratings', () => {
    const entries = [
      makeEntry({ id: 1, genres: ['Mystery', 'Drama'], my_rating: 9.5 }),
      makeEntry({ id: 2, genres: ['Mystery'], my_rating: 9.0 }),
      makeEntry({ id: 3, genres: ['Comedy'], my_rating: 6.0 }),
      makeEntry({ id: 4, genres: ['Action'], status: 'DROPPED', my_rating: null }),
    ];

    const profile = buildTasteProfile(entries);
    expect(profile.topGenres[0]).toBe('Mystery');
    expect(profile.topGenres).not.toContain('Action');
  });

  it('excludes titles already in the user list and enforces minimum community score', () => {
    const frieren = makeEntry({ id: 1, anilist_id: 154587, title: 'Frieren', my_rating: 9.5 });
    const oddtaxi = makeEntry({ id: 2, anilist_id: 128547, title: 'ODDTAXI', my_rating: 9.0 });

    const alreadyOwned = makeMedia({ id: 128547, title: 'ODDTAXI', averageScore: 85 });
    const lowScore = makeMedia({ id: 999, title: 'Low Score Show', averageScore: 68 });
    const strongRec = makeMedia({
      id: 300,
      title: 'Violet Evergarden',
      genres: ['Drama', 'Fantasy'],
      averageScore: 85,
    });

    const results = rankRecommendations({
      entries: [frieren, oddtaxi],
      directRecs: [
        { sourceEntry: frieren, media: alreadyOwned, communityRecRating: 50 },
        { sourceEntry: frieren, media: lowScore, communityRecRating: 40 },
        { sourceEntry: frieren, media: strongRec, communityRecRating: 60 },
      ],
      affinityCandidates: [],
      minScore: 75,
    });

    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(300);
    expect(results[0].reason).toBe('Because you liked Frieren');
  });

  it('ranks recommendations from 9.5-rated favorites above 7.0-rated entries and blends affinity candidates', () => {
    const favorite = makeEntry({
      id: 1,
      anilist_id: 10,
      title: 'Mushi-Shi',
      genres: ['Mystery', 'Slice of Life'],
      my_rating: 9.5,
    });
    const mild = makeEntry({
      id: 2,
      anilist_id: 20,
      title: 'Mild Show',
      genres: ['Action'],
      my_rating: 7.0,
    });

    const recFromFavorite = makeMedia({
      id: 101,
      title: 'Natsume Yuujinchou',
      genres: ['Slice of Life', 'Supernatural'],
      averageScore: 83,
    });
    const recFromMild = makeMedia({
      id: 102,
      title: 'Generic Action',
      genres: ['Action'],
      averageScore: 82,
    });
    const affinityOnly = makeMedia({
      id: 103,
      title: 'Kino no Tabi',
      genres: ['Mystery', 'Slice of Life'],
      averageScore: 81,
    });

    const results = rankRecommendations({
      entries: [favorite, mild],
      directRecs: [
        { sourceEntry: mild, media: recFromMild, communityRecRating: 25 },
        { sourceEntry: favorite, media: recFromFavorite, communityRecRating: 25 },
      ],
      affinityCandidates: [affinityOnly],
      minScore: 75,
    });

    expect(results.map((r) => r.id)).toContain(101);
    expect(results.map((r) => r.id)).toContain(103);
    expect(results[0].id).toBe(101);
    expect(results[0].reason).toBe('Because you liked Mushi-Shi');

    const kino = results.find((r) => r.id === 103)!;
    expect(kino.source).toBe('affinity');
    expect(kino.reason).toContain('Because you liked Mushi-Shi');
  });
});
