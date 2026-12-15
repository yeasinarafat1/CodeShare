// Single source of truth for the languages the app supports.
// Kept free of any server-only import so client components can use it too.
export const SUPPORTED_LANGUAGES = [
  "javascript",
  "typescript",
  "python",
  "java",
  "cpp",
  "c",
  "csharp",
  "go",
  "rust",
  "php",
  "ruby",
  "swift",
  "kotlin",
  "html",
  "css",
  "sql",
  "bash",
  "json",
  "markdown",
  "yaml",
  // Not a language in the editor sense: files whose extension tells us nothing
  // (or none at all) are stored as plaintext rather than guessed at.
  "plaintext",
  // Added in Task 8 — every one has a grammar Monaco ships, so highlighting
  // needs no new dependency. Append only: Postgres enums cannot drop values.
  "lua",
  "dart",
  "scala",
  "r",
  "perl",
  "clojure",
  "elixir",
  "fsharp",
  "xml",
  "scss",
  "less",
  "powershell",
  "dockerfile",
  "graphql",
] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return (
    typeof value === "string" &&
    (SUPPORTED_LANGUAGES as readonly string[]).includes(value)
  );
}
