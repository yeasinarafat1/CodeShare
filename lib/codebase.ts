// Pure helpers for the Codebase tab. No database import: these run on the
// server to build the tree and on the client to walk it, and they must stay
// reason-able about without a connection.
//
// The two rules this module encodes:
//   1. a file's language comes from its extension (`plaintext` when unknown);
//   2. the tree root holds folders only — a file with no folder never appears
//      here, it lives in the Snippets tab.

import type { SupportedLanguage } from "@/constant/languages";
import { byName, MAX_FOLDER_DEPTH, type FolderNode } from "@/lib/folders";

/** What a snippet row looks like once it is in the tree: no `code`, ever. */
export interface CodebaseFile {
  id: string;
  slug: string;
  title: string;
  folder_id: string | null;
  language: SupportedLanguage;
}

export interface CodebaseNode extends FolderNode {
  children: CodebaseNode[];
  files: CodebaseFile[];
}

/** The one file the pane holds open, code included. */
export interface OpenFile {
  id: string;
  slug: string;
  title: string;
  language: SupportedLanguage;
  code: string;
  folder_id: string | null;
}

export interface TreeTotals {
  folders: number;
  files: number;
}

const LANGUAGE_BY_EXTENSION: Readonly<Record<string, SupportedLanguage>> = {
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "typescript",
  py: "python",
  java: "java",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  hh: "cpp",
  c: "c",
  h: "c",
  cs: "csharp",
  go: "go",
  rs: "rust",
  php: "php",
  rb: "ruby",
  swift: "swift",
  kt: "kotlin",
  kts: "kotlin",
  html: "html",
  htm: "html",
  css: "css",
  sql: "sql",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  json: "json",
  jsonc: "json",
  md: "markdown",
  markdown: "markdown",
  yml: "yaml",
  yaml: "yaml",
};

/** Lowercased extension without the dot, or null when the name has none. */
export function extensionOf(name: string): string | null {
  const trimmed = name.trim();
  const dot = trimmed.lastIndexOf(".");

  // `.env` is a name, not an extension; `index.` is not one either.
  if (dot <= 0 || dot === trimmed.length - 1) {
    return null;
  }

  return trimmed.slice(dot + 1).toLowerCase();
}

/** The language a file name implies; `plaintext` for anything unknown. */
export function languageForName(name: string): SupportedLanguage {
  const extension = extensionOf(name);

  if (!extension) {
    return "plaintext";
  }

  return LANGUAGE_BY_EXTENSION[extension] ?? "plaintext";
}

/**
 * Folders become the skeleton, files hang off their folder. Root = folders with
 * `parent_id === null` only, so unfiled files are deliberately left out.
 *
 * Folders whose parent is missing (another user's row, or a half-deleted
 * subtree) are dropped rather than promoted to roots, and the attach loop is
 * bounded by MAX_FOLDER_DEPTH so bad data cannot spin here.
 */
export function buildTree(
  folders: readonly FolderNode[],
  files: readonly CodebaseFile[]
): CodebaseNode[] {
  const nodes = new Map<string, CodebaseNode>();

  for (const folder of folders) {
    nodes.set(folder.id, {
      id: folder.id,
      name: folder.name,
      parent_id: folder.parent_id,
      children: [],
      files: [],
    });
  }

  const roots: CodebaseNode[] = [];

  for (const folder of folders) {
    const node = nodes.get(folder.id);
    if (!node) {
      continue;
    }

    if (folder.parent_id === null) {
      roots.push(node);
      continue;
    }

    const parent = nodes.get(folder.parent_id);
    if (!parent) {
      continue; // orphan: never a root, never a child
    }

    parent.children.push(node);
  }

  // Anything not reachable from a root inside MAX_FOLDER_DEPTH is unusable.
  const reachable = new Set<string>();
  const walk = (list: readonly CodebaseNode[], depth: number) => {
    if (depth > MAX_FOLDER_DEPTH) {
      return;
    }
    for (const node of list) {
      reachable.add(node.id);
      walk(node.children, depth + 1);
    }
  };
  walk(roots, 0);

  const filedFiles = files.filter(
    (file) => file.folder_id !== null && reachable.has(file.folder_id)
  );

  for (const file of filedFiles) {
    if (file.folder_id) {
      nodes.get(file.folder_id)?.files.push(file);
    }
  }

  const sortNode = (node: CodebaseNode) => {
    node.children.sort((a, b) => byName(a.name, b.name));
    node.files.sort((a, b) => byName(a.title, b.title));
    node.children.forEach(sortNode);
  };
  roots.sort((a, b) => byName(a.name, b.name));
  roots.forEach(sortNode);

  return roots;
}

/** Ancestors of `folderId`, root first, ending with the folder itself. */
export function pathTo(
  folders: readonly FolderNode[],
  folderId: string | null
): FolderNode[] {
  if (folderId === null) {
    return [];
  }

  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const chain: FolderNode[] = [];
  let current = byId.get(folderId);

  while (current && chain.length <= MAX_FOLDER_DEPTH) {
    chain.unshift(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }

  return chain;
}

/** Every folder and file inside `node`, the node itself included. */
export function subtreeTotals(node: CodebaseNode): TreeTotals {
  let folders = 1;
  let files = node.files.length;
  const stack: CodebaseNode[] = [...node.children];

  while (stack.length > 0) {
    const next = stack.pop()!;
    folders += 1;
    files += next.files.length;
    stack.push(...next.children);
  }

  return { folders, files };
}

/** Narrow a snippet row down to what the pane needs (no `user_id`, no author). */
export function toOpenFile(row: {
  id: string;
  slug: string;
  title: string;
  language: SupportedLanguage;
  code: string;
  folder_id: string | null;
}): OpenFile {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    language: row.language,
    code: row.code,
    folder_id: row.folder_id,
  };
}

/** Case-insensitive name clash check for the inline naming row. */
export function hasSibling(
  node: Pick<CodebaseNode, "children" | "files">,
  name: string,
  ignoreSlug?: string
): boolean {
  const key = name.trim().toLowerCase();

  if (node.children.some((child) => child.name.toLowerCase() === key)) {
    return true;
  }

  return node.files.some(
    (file) => file.slug !== ignoreSlug && file.title.toLowerCase() === key
  );
}
