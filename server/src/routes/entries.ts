import { Router } from 'express';
import type { EntryService } from '../services/entryService.js';
import {
  createEntrySchema,
  listQuerySchema,
  updateEntrySchema,
} from '../validation/entryValidation.js';

export function createEntriesRouter(entryService: EntryService): Router {
  const router = Router();

  router.get('/', (req, res, next) => {
    try {
      const parsed = listQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid query parameters.',
          details: parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        });
        return;
      }

      const entries = entryService.list(parsed.data);
      const filters = entryService.getFilterMetadata();
      res.json({ entries, filters });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }
      const entry = entryService.getById(id);
      if (!entry) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      res.json({ entry });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', (req, res, next) => {
    try {
      // Strip date_added / date_updated if a client accidentally passes them — backend always sets them
      const rawBody =
        req.body && typeof req.body === 'object' ? { ...(req.body as Record<string, unknown>) } : {};
      delete rawBody.date_added;
      delete rawBody.date_updated;

      const parsed = createEntrySchema.safeParse(rawBody);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Validation failed.',
          details: parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        });
        return;
      }

      const entry = entryService.create(parsed.data);
      res.status(201).json({ entry });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }

      const rawBody =
        req.body && typeof req.body === 'object' ? { ...(req.body as Record<string, unknown>) } : {};
      delete rawBody.date_added;
      delete rawBody.date_updated;

      const parsed = updateEntrySchema.safeParse(rawBody);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Validation failed.',
          details: parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        });
        return;
      }

      const entry = entryService.update(id, parsed.data);
      res.json({ entry });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid entry ID.' });
        return;
      }
      const deleted = entryService.delete(id);
      if (!deleted) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
