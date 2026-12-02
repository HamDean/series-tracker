import { createDatabase, getDefaultDbPath } from './db/database.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3001;
const dbPath = getDefaultDbPath();
const db = createDatabase(dbPath);
const { app } = createApp({ db });

app.listen(PORT, () => {
  console.log(`Kiroku API server running at http://localhost:${PORT} (DB: ${dbPath})`);
});
