import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DbClient } from './db/database.js';
import { AniListClient, AniListError, type AniListClientInterface } from './clients/anilistClient.js';
import { EntryService, ServiceError } from './services/entryService.js';
import { SeasonService } from './services/seasonService.js';
import { RecommendationService } from './services/recommendationService.js';
import { createEntriesRouter } from './routes/entries.js';
import { createDiscoveryRouter } from './routes/discovery.js';

const currentDir =
  typeof import.meta?.url === 'string'
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

export interface AppDependencies {
  db: DbClient;
  anilistClient?: AniListClientInterface;
}

export function createApp({ db, anilistClient }: AppDependencies) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  const client = anilistClient ?? new AniListClient(db);
  const entryService = new EntryService(db);
  const seasonService = new SeasonService(client, entryService);
  const recommendationService = new RecommendationService(client, entryService);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/entries', createEntriesRouter(entryService));
  app.use(
    '/api',
    createDiscoveryRouter({
      anilistClient: client,
      seasonService,
      recommendationService,
    })
  );

  // Serve built frontend in non-Netlify production (Netlify CDN serves client/dist directly)
  if (!process.env.NETLIFY) {
    const clientDistDir = path.resolve(currentDir, '../../client/dist');
    if (fs.existsSync(clientDistDir)) {
      app.use(express.static(clientDistDir));
      app.get(/^(?!\/api\/).*/, (_req, res) => {
        res.sendFile(path.join(clientDistDir, 'index.html'));
      });
    }
  }

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }

    if (err instanceof AniListError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: 'ANILIST_ERROR',
        retryable: err.retryable,
      });
      return;
    }

    console.error('[server error]', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return { app, entryService, seasonService, recommendationService };
}
