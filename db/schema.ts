import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  pgEnum,
  unique,
} from "drizzle-orm/pg-core";

import { SUPPORTED_LANGUAGES } from "../constant/languages";

// Single source of truth: the same tuple the UI and the server actions use.
export const languageEnum = pgEnum("language", SUPPORTED_LANGUAGES);

export const snippets = pgTable("snippets", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: varchar("user_id", { length: 255 }).notNull(),
  author_name: varchar("author_name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  title: varchar("title", { length: 500 }).notNull(),
  language: languageEnum("language").notNull(),
  code: text("code").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Type inference for TypeScript
export type Snippet = typeof snippets.$inferSelect;
export type NewSnippet = typeof snippets.$inferInsert;

export const SavedSnippets = pgTable(
  "saved_snippets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: varchar("user_id", { length: 255 }).notNull(),
    snippet_id: uuid("snippet_id")
      .notNull()
      .references(() => snippets.id, { onDelete: "cascade" }),
    savedAt: timestamp("saved_at").notNull().defaultNow(),
  },
  // A user can save a snippet at most once.
  (table) => [
    unique("saved_snippets_user_snippet_unique").on(
      table.user_id,
      table.snippet_id
    ),
  ]
);

export type SavedSnippet = typeof SavedSnippets.$inferSelect;
