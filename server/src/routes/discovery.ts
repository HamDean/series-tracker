import { Router } from 'express';
import { z } from 'zod';
import type { AniListClientInterface } from '../clients/anilistClient.js';
import type { SeasonService, SeasonTab } from '../services/seasonService.js';
import type { RecommendationService } from '../services/recommendationService.js';
import { ANIME_SEASONS } from '../types.js';

const seasonQuerySchema = z.object({
  tab: z.enum(['current', 'next', 'upcoming']).optional().default('current'),
  season: z.enum(ANIME_SEASONS).optional(),
  year: z.coerce.number().int().min(1980).max(2035).optional(),
});

const recQuerySchema = z.object({
  minScore: z.coerce.number().int().min(0).max(100).optional().default(75),
});

export function createDiscoveryRouter(params: {
  anilistClient: AniListClientInterface;
  seasonService: SeasonService;
  recommendationService: RecommendationService;
}): Router {
  const { anilistClient, seasonService, recommendationService } = params;
  const router = Router();

  router.get('/anilist/search', async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q.length < 2) {
        res.status(400).json({ error: 'Search query must be at least 2 characters.' });
        return;
      }

      const result = await anilistClient.searchAnime(q, 10);
      // Pure public AniList search: cache at Netlify's durable CDN edge
      if (!result.stale) {
        res.setHeader(
          'Netlify-CDN-Cache-Control',
          'public, durable, max-age=300, stale-while-revalidate=900'
        );
        res.setHeader('Netlify-Vary', 'query=q');
        res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      } else {
        res.setHeader('Cache-Control', 'no-store');
      }
      res.json({
        results: result.data,
        fromCache: result.fromCache,
        stale: result.stale,
        warning: result.warning,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/seasons', async (req, res, next) => {
    try {
      const parsed = seasonQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid season query parameters.' });
        return;
      }

      const data = await seasonService.getSeasonReleases(
        parsed.data.tab as SeasonTab,
        parsed.data.season,
        parsed.data.year
      );
      // Annotated with personal inList badges — keep out of shared CDN cache
      res.setHeader('Cache-Control', 'private, no-cache');
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/recommendations', async (req, res, next) => {
    try {
      const parsed = recQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ error: 'minScore must be an integer between 0 and 100.' });
        return;
      }

      const data = await recommendationService.getRecommendations(parsed.data.minScore);
      res.setHeader('Cache-Control', 'private, no-cache');
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
