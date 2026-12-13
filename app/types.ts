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

export interface CreateSnippetDTO {
  title: string;
  language: SupportedLanguage;
  code: string;
}
