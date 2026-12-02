import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { MemoryCache } from '../cache/memoryCache.js';
import { createDatabase } from '../db/database.js';
import { createApp } from '../app.js';
import type { AniListClientInterface } from '../clients/anilistClient.js';
import type { AniListMedia } from '../types.js';

const mockMedia: AniListMedia = {
  id: 500,
  title: 'Vinland Saga Season 2',
  nativeTitle: 'ヴィンランド・サガ SEASON 2',
  coverUrl: null,
  genres: ['Action', 'Adventure', 'Drama'],
  tags: ['Historical'],
  episodes: 24,
  season: 'WINTER',
  seasonYear: 2023,
  averageScore: 88,
  format: 'TV',
  status: 'FINISHED',
  studios: ['MAPPA'],
  description: null,
};

describe('MemoryCache', () => {
  it('stores and retrieves values within TTL and expires afterwards', async () => {
    const cache = new MemoryCache<string>(2);
    cache.set('a', 'one', 50);
    expect(cache.get('a')).toBe('one');

    await new Promise((r) => setTimeout(r, 70));
    expect(cache.get('a')).toBeNull();
    expect(cache.getWithMeta('a')).toEqual({ value: 'one', expired: true });
  });

  it('evicts oldest entry when maxEntries is exceeded', () => {
    const cache = new MemoryCache<number>(2);
    cache.set('k1', 1, 5000);
    cache.set('k2', 2, 5000);
    cache.set('k3', 3, 5000);

    expect(cache.size).toBe(2);
    expect(cache.get('k1')).toBeNull();
    expect(cache.get('k2')).toBe(2);
    expect(cache.get('k3')).toBe(3);
  });
});

describe('API Caching Headers & Recommendation Cache Invalidation', () => {
  it('sets Netlify durable CDN headers on /api/anilist/search and private no-cache on /api/entries', async () => {
    const db = await createDatabase({ filePath: ':memory:' });
    const mockAniList: AniListClientInterface = {
      searchAnime: vi.fn().mockResolvedValue({ data: [mockMedia], fromCache: false, stale: false }),
      getSeasonalAnime: vi.fn().mockResolvedValue({ data: [], fromCache: false, stale: false }),
      getUpcomingAnime: vi.fn().mockResolvedValue({ data: [], fromCache: false, stale: false }),
      getRecommendationsForMedia: vi.fn().mockResolvedValue({ data: [], fromCache: false, stale: false }),
      discoverByGenres: vi.fn().mockResolvedValue({ data: [], fromCache: false, stale: false }),
    };

    const { app } = createApp({ db, anilistClient: mockAniList });

    const searchRes = await request(app).get('/api/anilist/search?q=vinland');
    expect(searchRes.status).toBe(200);
    expect(searchRes.headers['netlify-cdn-cache-control']).toContain('durable');
    expect(searchRes.headers['netlify-vary']).toBe('query=q');

    const entriesRes = await request(app).get('/api/entries');
    expect(entriesRes.status).toBe(200);
    expect(entriesRes.headers['cache-control']).toBe('private, no-cache');
  });

  it('caches computed recommendations and invalidates automatically when an entry is added', async () => {
    const db = await createDatabase({ filePath: ':memory:' });
    const getRecsSpy = vi.fn().mockResolvedValue({
      data: [{ media: mockMedia, rating: 40 }],
      fromCache: false,
      stale: false,
    });
    const discoverSpy = vi.fn().mockResolvedValue({
      data: [],
      fromCache: false,
      stale: false,
    });

    const mockAniList: AniListClientInterface = {
      searchAnime: vi.fn().mockResolvedValue({ data: [], fromCache: false, stale: false }),
      getSeasonalAnime: vi.fn().mockResolvedValue({ data: [], fromCache: false, stale: false }),
      getUpcomingAnime: vi.fn().mockResolvedValue({ data: [], fromCache: false, stale: false }),
      getRecommendationsForMedia: getRecsSpy,
      discoverByGenres: discoverSpy,
    };

    const { app } = createApp({ db, anilistClient: mockAniList });

    await request(app).post('/api/entries').send({
      anilist_id: 101348,
      title: 'Vinland Saga',
      genres: ['Action', 'Drama'],
      status: 'COMPLETED',
      my_rating: 10,
    });

    // First call computes recommendations
    const r1 = await request(app).get('/api/recommendations?minScore=75');
    expect(r1.status).toBe(200);
    expect(r1.body.fromCache).toBe(false);
    expect(getRecsSpy).toHaveBeenCalledTimes(1);

    // Second call hits computed cache without calling AniList again
    const r2 = await request(app).get('/api/recommendations?minScore=75');
    expect(r2.status).toBe(200);
    expect(r2.body.fromCache).toBe(true);
    expect(getRecsSpy).toHaveBeenCalledTimes(1);

    // Adding a new entry changes the fingerprint -> recomputes
    await request(app).post('/api/entries').send({
      anilist_id: 1535,
      title: 'Death Note',
      genres: ['Mystery', 'Psychological'],
      status: 'COMPLETED',
      my_rating: 9,
    });

    const r3 = await request(app).get('/api/recommendations?minScore=75');
    expect(r3.status).toBe(200);
    expect(r3.body.fromCache).toBe(false);
    expect(getRecsSpy).toHaveBeenCalledTimes(3); // 1 initial + 2 seeds on recompute
  });
});
