import type { SupportedLanguage } from "@/constant/languages";

export type { SupportedLanguage };

export interface Snippet {
  id: string;
  slug: string;
  title: string;
  language: SupportedLanguage;
  code: string;
  createdAt: string; // ISO Date string
}

/**
 * What the public share page (`/snippets/<slug>`) is allowed to see.
 * Deliberately has no `user_id` and no `folder_id`: folders are private.
 */
export interface PublicSnippet {
  id: string;
  slug: string;
  title: string;
  language: SupportedLanguage;
  code: string;
  author_name: string;
  createdAt: Date;
}

export interface CreateSnippetDTO {
  title: string;
  language: SupportedLanguage;
  code: string;
  folderId?: string | null;
}
