import { z } from 'zod';
import { ANIME_SEASONS, ANIME_STATUSES } from '../types.js';

const ratingSchema = z
  .number({ invalid_type_error: 'Rating must be a number between 1 and 10.' })
  .min(1, 'Rating must be at least 1.')
  .max(10, 'Rating cannot exceed 10.')
  .refine((val) => Number.isInteger(val * 2), {
    message: 'Rating must be in 0.5 increments (e.g. 7, 7.5, 8.5).',
  });

const optionalUrlSchema = z
  .string()
  .trim()
  .url('Cover URL must be a valid URL.')
  .or(z.literal(''))
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const createEntrySchema = z
  .object({
    anilist_id: z.number().int().positive().nullable().optional(),
    title: z
      .string({ required_error: 'Title is required.' })
      .trim()
      .min(1, 'Title cannot be empty.')
      .max(250, 'Title is too long (max 250 characters).'),
    native_title: z.string().trim().max(250).nullable().optional(),
    cover_url: optionalUrlSchema,
    genres: z.array(z.string().trim().min(1)).max(20).optional().default([]),
    tags: z.array(z.string().trim().min(1)).max(30).optional().default([]),
    total_episodes: z.number().int().positive('Total episodes must be positive.').nullable().optional(),
    season: z.enum(ANIME_SEASONS).nullable().optional(),
    year: z
      .number()
      .int()
      .min(1917, 'Year must be 1917 or later.')
      .max(2100, 'Year must be 2100 or earlier.')
      .nullable()
      .optional(),
    community_score: z.number().int().min(0).max(100).nullable().optional(),
    status: z.enum(ANIME_STATUSES).optional().default('PLAN_TO_WATCH'),
    episodes_watched: z
      .number()
      .int('Episodes watched must be a whole number.')
      .min(0, 'Episodes watched cannot be negative.')
      .optional()
      .default(0),
    my_rating: ratingSchema.nullable().optional(),
    notes: z.string().max(4000, 'Notes are too long (max 4000 characters).').optional().default(''),
  })
  .strict()
  .refine(
    (data) => {
      if (data.total_episodes != null && data.episodes_watched > data.total_episodes) {
        return false;
      }
      return true;
    },
    {
      message: 'Episodes watched cannot exceed total episodes.',
      path: ['episodes_watched'],
    }
  );

export const updateEntrySchema = z
  .object({
    title: z.string().trim().min(1, 'Title cannot be empty.').max(250).optional(),
    native_title: z.string().trim().max(250).nullable().optional(),
    cover_url: optionalUrlSchema,
    genres: z.array(z.string().trim().min(1)).max(20).optional(),
    tags: z.array(z.string().trim().min(1)).max(30).optional(),
    total_episodes: z.number().int().positive().nullable().optional(),
    season: z.enum(ANIME_SEASONS).nullable().optional(),
    year: z.number().int().min(1917).max(2100).nullable().optional(),
    community_score: z.number().int().min(0).max(100).nullable().optional(),
    status: z.enum(ANIME_STATUSES).optional(),
    episodes_watched: z.number().int().min(0, 'Episodes watched cannot be negative.').optional(),
    my_rating: ratingSchema.nullable().optional(),
    notes: z.string().max(4000).optional(),
  })
  .strict();

export const listQuerySchema = z.object({
  status: z.enum(ANIME_STATUSES).optional(),
  genre: z.string().trim().min(1).optional(),
  year: z.coerce.number().int().min(1917).max(2100).optional(),
  search: z.string().trim().min(1).optional(),
  sort: z.enum(['date_added', 'my_rating', 'title']).optional().default('date_added'),
  order: z.enum(['asc', 'desc']).optional(),
});
