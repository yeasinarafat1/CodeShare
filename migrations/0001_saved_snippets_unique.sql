-- The live database predates this constraint: `drizzle-kit push` created the
-- table without it. It is already declared in db/schema.ts and in the 0000
-- baseline snapshot, so `drizzle-kit generate` cannot produce this statement —
-- hence a custom migration.
--
-- Guarded on purpose: the constraint may already exist in some environments
-- (a fresh database built from the baseline has it), and re-adding it would
-- abort the whole migration.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'saved_snippets_user_snippet_unique'
      AND conrelid = 'public.saved_snippets'::regclass
  ) THEN
    ALTER TABLE "saved_snippets"
      ADD CONSTRAINT "saved_snippets_user_snippet_unique"
      UNIQUE ("user_id", "snippet_id");
  END IF;
END $$;
