import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  pgEnum,
  unique,
  index,
  foreignKey,
} from "drizzle-orm/pg-core";

import { SUPPORTED_LANGUAGES } from "../constant/languages";

// Single source of truth: the same tuple the UI and the server actions use.
export const languageEnum = pgEnum("language", SUPPORTED_LANGUAGES);

/**
 * Nested folders, one tree per user.
 *
 * The keys carry `user_id` on purpose: the composite foreign keys below make the
 * database reject a folder whose parent belongs to another user, and reject
 * deleting a folder that still has children or filed snippets (`restrict`).
 * The application deletes subtrees explicitly, deepest level first.
 */
export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: varchar("user_id", { length: 255 }).notNull(),
    // null = root folder
    parent_id: uuid("parent_id"),
    name: varchar("name", { length: 100 }).notNull(),
    // Uniqueness is case-insensitive; `name` keeps the casing the user typed.
    name_key: varchar("name_key", { length: 100 }).generatedAlwaysAs(
      sql`lower(btrim("name"))`
    ),
    // Bearer capability for a public read-only listing of this subtree. Null =
    // not shared. 32 hex chars (128 random bits), set and cleared from the UI.
    share_token: varchar("share_token", { length: 64 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    // Not for uniqueness (id is already the PK): this is the target of the
    // composite foreign keys below, so do not remove it.
    unique("folders_id_user_unique").on(table.id, table.user_id),
    // NULLS NOT DISTINCT (Postgres 15+) is what makes this bite at the root,
    // where parent_id is null for every row.
    unique("folders_user_parent_name_unique")
      .on(table.user_id, table.parent_id, table.name_key)
      .nullsNotDistinct(),
    // Many folders can be unshared (null); a token must be unique.
    unique("folders_share_token_unique").on(table.share_token),
    foreignKey({
      columns: [table.parent_id, table.user_id],
      foreignColumns: [table.id, table.user_id],
      name: "folders_parent_user_fk",
    }).onDelete("restrict"),
    index("folders_user_parent_idx").on(table.user_id, table.parent_id),
  ]
);

export const snippets = pgTable(
  "snippets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: varchar("user_id", { length: 255 }).notNull(),
    author_name: varchar("author_name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    title: varchar("title", { length: 500 }).notNull(),
    language: languageEnum("language").notNull(),
    code: text("code").notNull(),
    // null = unfiled. Private metadata: never selected on the public read path.
    folder_id: uuid("folder_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    // Composite FK so a snippet can only be filed into its owner's folder.
    foreignKey({
      columns: [table.folder_id, table.user_id],
      foreignColumns: [folders.id, folders.user_id],
      name: "snippets_folder_user_fk",
    }).onDelete("restrict"),
    index("snippets_user_folder_idx").on(table.user_id, table.folder_id),
  ]
);

// Type inference for TypeScript
export type Snippet = typeof snippets.$inferSelect;
export type NewSnippet = typeof snippets.$inferInsert;
export type Folder = typeof folders.$inferSelect;
export type NewFolder = typeof folders.$inferInsert;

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
