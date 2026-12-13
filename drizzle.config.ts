import { config } from 'dotenv';
import { defineConfig } from "drizzle-kit";

// The app's DATABASE_URL lives in .env.local (Next.js loads that file itself);
// fall back to .env for setups that keep it there. Earlier files win.
config({ path: ['.env.local', '.env'] });

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
