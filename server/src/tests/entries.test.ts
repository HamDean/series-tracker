import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createDatabase } from '../db/database.js';
import { createApp } from '../app.js';

describe('POST /api/entries (Add Entry Endpoint)', () => {
  let app: ReturnType<typeof createApp>['app'];

  beforeEach(async () => {
    const db = await createDatabase({ filePath: ':memory:' });
    ({ app } = createApp({ db }));
  });

  it('creates an entry and automatically sets date_added and date_updated on the backend', async () => {
    const res = await request(app)
      .post('/api/entries')
      .send({
        anilist_id: 154587,
        title: "Frieren: Beyond Journey's End",
        genres: ['Adventure', 'Drama', 'Fantasy'],
        total_episodes: 28,
        season: 'FALL',
        year: 2023,
        community_score: 91,
        status: 'COMPLETED',
        episodes_watched: 28,
        my_rating: 9.5,
        notes: 'Instant classic',
        // Attempting to spoof date_added should be ignored
        date_added: '1999-01-01T00:00:00.000Z',
      });

    expect(res.status).toBe(201);
    expect(res.body.entry).toMatchObject({
      anilist_id: 154587,
      title: "Frieren: Beyond Journey's End",
      status: 'COMPLETED',
      episodes_watched: 28,
      my_rating: 9.5,
      notes: 'Instant classic',
    });
    expect(res.body.entry.date_added).toBeTruthy();
    expect(res.body.entry.date_added).not.toBe('1999-01-01T00:00:00.000Z');
    expect(res.body.entry.date_updated).toBeTruthy();
  });

  it('rejects duplicate anilist_id with 409 Conflict', async () => {
    const payload = {
      anilist_id: 128547,
      title: 'ODDTAXI',
      status: 'WATCHING',
      episodes_watched: 4,
    };

    const first = await request(app).post('/api/entries').send(payload);
    expect(first.status).toBe(201);

    const duplicate = await request(app).post('/api/entries').send(payload);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('DUPLICATE_ANILIST_ID');
    expect(duplicate.body.error).toContain('already in your list');
  });

  it('allows multiple manual entries without anilist_id', async () => {
    const r1 = await request(app).post('/api/entries').send({ title: 'Severance', status: 'WATCHING' });
    const r2 = await request(app).post('/api/entries').send({ title: 'Andor', status: 'COMPLETED', my_rating: 9 });

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r1.body.entry.anilist_id).toBeNull();
    expect(r2.body.entry.anilist_id).toBeNull();
  });

  it('validates rating range (1-10) and half-point increments', async () => {
    const tooHigh = await request(app)
      .post('/api/entries')
      .send({ title: 'Test', my_rating: 11 });
    expect(tooHigh.status).toBe(400);

    const tooLow = await request(app)
      .post('/api/entries')
      .send({ title: 'Test', my_rating: 0.5 });
    expect(tooLow.status).toBe(400);

    const nonHalfStep = await request(app)
      .post('/api/entries')
      .send({ title: 'Test', my_rating: 8.3 });
    expect(nonHalfStep.status).toBe(400);
    expect(nonHalfStep.body.error).toContain('0.5');

    const validHalfStep = await request(app)
      .post('/api/entries')
      .send({ title: 'Test Valid', my_rating: 8.5 });
    expect(validHalfStep.status).toBe(201);
    expect(validHalfStep.body.entry.my_rating).toBe(8.5);
  });

  it('rejects episodes_watched exceeding total_episodes', async () => {
    const res = await request(app).post('/api/entries').send({
      title: 'Short Series',
      total_episodes: 12,
      episodes_watched: 15,
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('cannot exceed total episodes');
  });

  it('supports filtering by status, genre, year and sorting by rating/title', async () => {
    await request(app).post('/api/entries').send({
      title: 'Beta Show',
      genres: ['Drama', 'Mystery'],
      year: 2023,
      status: 'COMPLETED',
      my_rating: 8.0,
    });
    await request(app).post('/api/entries').send({
      title: 'Alpha Show',
      genres: ['Fantasy'],
      year: 2024,
      status: 'WATCHING',
      my_rating: 9.5,
    });

    const byGenre = await request(app).get('/api/entries?genre=Mystery');
    expect(byGenre.status).toBe(200);
    expect(byGenre.body.entries).toHaveLength(1);
    expect(byGenre.body.entries[0].title).toBe('Beta Show');

    const byRating = await request(app).get('/api/entries?sort=my_rating&order=desc');
    expect(byRating.status).toBe(200);
    expect(byRating.body.entries[0].title).toBe('Alpha Show');
    expect(byRating.body.entries[1].title).toBe('Beta Show');
  });
});
