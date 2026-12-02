import serverless from 'serverless-http';
import { createDatabase } from '../../server/src/db/database.js';
import { createApp } from '../../server/src/app.js';

let cachedHandler: ReturnType<typeof serverless> | null = null;

async function getHandler() {
  if (!cachedHandler) {
    const db = await createDatabase({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
    const { app } = createApp({ db });
    cachedHandler = serverless(app);
  }
  return cachedHandler;
}

export const handler = async (event: Record<string, unknown>, context: Record<string, unknown>) => {
  const fn = await getHandler();
  return fn(event, context);
};
