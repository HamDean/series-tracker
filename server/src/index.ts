import { createDatabase, getDefaultDbPath } from './db/database.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3001;

async function main() {
  const db = await createDatabase();
  const { app } = createApp({ db });
  const target = process.env.TURSO_DATABASE_URL ? 'Turso remote SQLite' : getDefaultDbPath();

  app.listen(PORT, () => {
    console.log(`Kiroku API server running at http://localhost:${PORT} (DB: ${target})`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
