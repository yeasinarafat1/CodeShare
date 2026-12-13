import { drizzle } from 'drizzle-orm/neon-http';

// Next.js loads `.env`, `.env.local`, etc. by itself; no dotenv needed here.
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL is not set. Add it to .env.local before starting the app.'
  );
}

export const db = drizzle(databaseUrl);
