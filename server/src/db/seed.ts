import { createDatabase, getDefaultDbPath } from './database.js';
import { EntryService } from '../services/entryService.js';
import type { CreateEntryInput } from '../types.js';

const SAMPLE_ENTRIES: CreateEntryInput[] = [
  {
    anilist_id: 154587,
    title: "Frieren: Beyond Journey's End",
    native_title: '葬送のフリーレン',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-gHSraOSa0nBI.jpg',
    genres: ['Adventure', 'Drama', 'Fantasy'],
    tags: ['Magic', 'Elf', 'Iyashikei', 'Travel', 'Female Protagonist'],
    total_episodes: 28,
    season: 'FALL',
    year: 2023,
    community_score: 91,
    status: 'COMPLETED',
    episodes_watched: 28,
    my_rating: 9.5,
    notes: 'Quiet, reflective pacing with extraordinary animation in the mage exam arc.',
  },
  {
    anilist_id: 153518,
    title: 'Delicious in Dungeon',
    native_title: 'ダンジョン飯',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx153518-LE391W2b00mP.jpg',
    genres: ['Adventure', 'Comedy', 'Fantasy'],
    tags: ['Dungeon', 'Food', 'Ensemble Cast', 'Magic'],
    total_episodes: 24,
    season: 'WINTER',
    year: 2024,
    community_score: 86,
    status: 'WATCHING',
    episodes_watched: 16,
    my_rating: 8.5,
    notes: 'Brilliant ecosystem world-building disguised as a cozy cooking show.',
  },
  {
    anilist_id: 128547,
    title: 'ODDTAXI',
    native_title: 'オッドタクシー',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx128547-T85610858617.jpg',
    genres: ['Drama', 'Mystery', 'Psychological'],
    tags: ['Crime', 'Anthropomorphic', 'Noir', 'Seinen'],
    total_episodes: 13,
    season: 'SPRING',
    year: 2021,
    community_score: 85,
    status: 'COMPLETED',
    episodes_watched: 13,
    my_rating: 9.0,
    notes: 'Tight, dialogue-driven noir mystery where every single thread clicks together.',
  },
  {
    anilist_id: 457,
    title: 'Mushi-Shi',
    native_title: '蟲師',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx457-2446188687.jpg',
    genres: ['Adventure', 'Fantasy', 'Mystery', 'Slice of Life', 'Supernatural'],
    tags: ['Iyashikei', 'Episodic', 'Rural', 'Philosophy'],
    total_episodes: 26,
    season: 'FALL',
    year: 2005,
    community_score: 85,
    status: 'COMPLETED',
    episodes_watched: 26,
    my_rating: 9.0,
    notes: 'Meditative folklore vignettes. Best watched one episode before sleep.',
  },
  {
    anilist_id: 161645,
    title: 'The Apothecary Diaries',
    native_title: '薬屋のひとりごと',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx161645-7IbdOwT52c1s.jpg',
    genres: ['Drama', 'Mystery'],
    tags: ['Historical', 'Female Protagonist', 'Medicine', 'Court Intrigue'],
    total_episodes: 24,
    season: 'FALL',
    year: 2023,
    community_score: 88,
    status: 'WATCHING',
    episodes_watched: 19,
    my_rating: 8.5,
    notes: 'Maomao carries every scene with sharp deduction and deadpan humor.',
  },
  {
    anilist_id: 101348,
    title: 'Vinland Saga',
    native_title: 'ヴィンランド・サガ',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx101348-2462802798.jpg',
    genres: ['Action', 'Adventure', 'Drama'],
    tags: ['Historical', 'Seinen', 'Revenge', 'Coming of Age'],
    total_episodes: 24,
    season: 'SUMMER',
    year: 2019,
    community_score: 87,
    status: 'COMPLETED',
    episodes_watched: 24,
    my_rating: 9.0,
    notes: 'Unforgettable character study on violence and ambition.',
  },
  {
    anilist_id: 21507,
    title: 'Mob Psycho 100',
    native_title: 'モブサイコ100',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21507-BICFCV3idbTT.jpg',
    genres: ['Action', 'Comedy', 'Psychological', 'Slice of Life', 'Supernatural'],
    tags: ['Super Power', 'Coming of Age', 'Urban Fantasy'],
    total_episodes: 12,
    season: 'SUMMER',
    year: 2016,
    community_score: 84,
    status: 'ON_HOLD',
    episodes_watched: 6,
    my_rating: 8.0,
    notes: 'Wildly expressive animation; pausing until I finish current seasonals.',
  },
  {
    anilist_id: 142838,
    title: 'Pluto',
    native_title: 'プルートゥ',
    cover_url: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx142838-6876168186.jpg',
    genres: ['Action', 'Mystery', 'Psychological', 'Sci-Fi'],
    tags: ['Robots', 'Detective', 'Seinen', 'Philosophy'],
    total_episodes: 8,
    season: 'FALL',
    year: 2023,
    community_score: 84,
    status: 'PLAN_TO_WATCH',
    episodes_watched: 0,
    my_rating: null,
    notes: 'Naoki Urasawa adaptation — saving for a weekend binge.',
  },
  {
    anilist_id: null,
    title: 'Severance',
    native_title: null,
    cover_url: null,
    genres: ['Drama', 'Mystery', 'Sci-Fi'],
    tags: ['Psychological', 'Workplace', 'Thriller'],
    total_episodes: 19,
    season: null,
    year: 2022,
    community_score: null,
    status: 'WATCHING',
    episodes_watched: 12,
    my_rating: 9.0,
    notes: 'Manual non-anime series entry — incredible retro-minimalist production design.',
  },
];

async function seed() {
  const dbPath = getDefaultDbPath();
  const db = await createDatabase({ filePath: dbPath });
  const entryService = new EntryService(db);

  let inserted = 0;
  let skipped = 0;

  for (const item of SAMPLE_ENTRIES) {
    if (item.anilist_id != null && (await entryService.getByAniListId(item.anilist_id))) {
      skipped++;
      continue;
    }
    if (item.anilist_id == null) {
      const existingManual = (await entryService.list({ search: item.title })).find(
        (e) => e.anilist_id == null && e.title.toLowerCase() === item.title.toLowerCase()
      );
      if (existingManual) {
        skipped++;
        continue;
      }
    }
    await entryService.create(item);
    inserted++;
  }

  console.log(`Seed complete (${dbPath}): ${inserted} inserted, ${skipped} already present.`);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
