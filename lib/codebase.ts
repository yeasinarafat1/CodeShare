// Pure helpers for the Codebase tab. No database import: these run on the
// server to build the tree and on the client to walk it, and they must stay
// reason-able about without a connection.
//
// The two rules this module encodes:
//   1. a file's language comes from its extension (`plaintext` when unknown);
//   2. the tree root holds folders only — a file with no folder never appears
//      here, it lives in the Snippets tab.

import type { SupportedLanguage } from "@/constant/languages";
import { byName, MAX_FOLDER_DEPTH, type FolderNode } from "./folders";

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
  mdx: "markdown",
  lua: "lua",
  dart: "dart",
  scala: "scala",
  sc: "scala",
  r: "r",
  pl: "perl",
  pm: "perl",
  clj: "clojure",
  cljs: "clojure",
  cljc: "clojure",
  ex: "elixir",
  exs: "elixir",
  fs: "fsharp",
  fsx: "fsharp",
  fsi: "fsharp",
  xml: "xml",
  svg: "xml",
  plist: "xml",
  scss: "scss",
  less: "less",
  ps1: "powershell",
  psm1: "powershell",
  graphql: "graphql",
  gql: "graphql",
  // `prod.Dockerfile` also reads as a Dockerfile, not just the bare name.
  dockerfile: "dockerfile",
};

/** Whole-name matches, for files whose name is the format (no extension). */
const LANGUAGE_BY_FILENAME: Readonly<Record<string, SupportedLanguage>> = {
  dockerfile: "dockerfile",
  containerfile: "dockerfile",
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
  // Checked before the extension: `Dockerfile` has none (and `prod.Dockerfile`
  // should still be a Dockerfile below, so both spellings are handled).
  const whole = name.trim().toLowerCase();
  // Own properties only: `constructor` / `__proto__` are inherited from Object
  // and would otherwise come back as a function or an object.
  if (Object.hasOwn(LANGUAGE_BY_FILENAME, whole)) {
    return LANGUAGE_BY_FILENAME[whole];
  }

  const extension = extensionOf(name);

  if (!extension) {
    return "plaintext";
  }

  return Object.hasOwn(LANGUAGE_BY_EXTENSION, extension)
    ? LANGUAGE_BY_EXTENSION[extension]
    : "plaintext";
}

/**
 * Every folder as a node, children linked by `parent_id`. Folders whose parent
 * is missing (another user's row, or a half-deleted subtree) stay detached.
 */
function linkFolders(folders: readonly FolderNode[]): Map<string, CodebaseNode> {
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

  for (const folder of folders) {
    const node = nodes.get(folder.id);
    if (!node || folder.parent_id === null) {
      continue;
    }
    // Nothing links a detached node, so an orphan never becomes a root.
    nodes.get(folder.parent_id)?.children.push(node);
  }

  return nodes;
}

/** Files hang off the folder they are filed in; unfiled ones hang off nothing. */
function attachFiles(
  nodes: Map<string, CodebaseNode>,
  files: readonly CodebaseFile[]
): void {
  for (const file of files) {
    if (file.folder_id) {
      nodes.get(file.folder_id)?.files.push(file);
    }
  }
}

/** Folders first, then files, each sorted case-insensitively. */
function sortTree(node: CodebaseNode): void {
  node.children.sort((a, b) => byName(a.name, b.name));
  node.files.sort((a, b) => byName(a.title, b.title));
  node.children.forEach(sortTree);
}

/** Ids of `node` and everything below it, bounded by MAX_FOLDER_DEPTH. */
function subtreeIds(node: CodebaseNode): string[] {
  const ids: string[] = [];
  const walk = (current: CodebaseNode, depth: number) => {
    ids.push(current.id);
    if (depth >= MAX_FOLDER_DEPTH) {
      return;
    }
    current.children.forEach((child) => walk(child, depth + 1));
  };
  walk(node, 0);
  return ids;
}

/**
 * One project as a single root node: the project folder itself, with its own
 * files on `node.files` and its subfolders on `node.children`. `null` when the
 * id is not one of this user's root folders — a foreign or deleted project is
 * indistinguishable from a missing one.
 *
 * Root-level files are included here on purpose: inside a project a file may
 * sit next to its folders. (Outside a project, i.e. in the project list, there
 * are folders only.)
 */
export function projectTree(
  folders: readonly FolderNode[],
  files: readonly CodebaseFile[],
  projectId: string
): CodebaseNode | null {
  const nodes = linkFolders(folders);
  const root = nodes.get(projectId);

  if (!root || root.parent_id !== null) {
    return null;
  }

  attachFiles(nodes, files);

  // Drop anything attached under a detached folder (unreachable from the root).
  const reachable = new Set<string>();
  const mark = (node: CodebaseNode, depth: number) => {
    reachable.add(node.id);
    if (depth >= MAX_FOLDER_DEPTH) {
      node.children = [];
      node.files = [];
      return;
    }
    node.children.forEach((child) => mark(child, depth + 1));
  };
  mark(root, 0);

  const prune = (node: CodebaseNode) => {
    node.children = node.children.filter((child) => reachable.has(child.id));
    node.files = node.files.filter(
      (file) => file.folder_id !== null && reachable.has(file.folder_id)
    );
    node.children.forEach(prune);
  };
  prune(root);
  sortTree(root);

  return root;
}

export interface ProjectSummary {
  id: string;
  name: string;
  /** Files anywhere inside the project. */
  files: number;
  /** Subfolders inside the project; the project itself is not counted. */
  folders: number;
}

/** The project list: every root folder with its recursive totals. */
export function listProjects(
  folders: readonly FolderNode[],
  files: readonly CodebaseFile[]
): ProjectSummary[] {
  const nodes = linkFolders(folders);
  attachFiles(nodes, files);

  const roots: CodebaseNode[] = [];
  for (const folder of folders) {
    if (folder.parent_id !== null) {
      continue;
    }
    const node = nodes.get(folder.id);
    if (node) {
      roots.push(node);
    }
  }

  return roots
    .map((root) => {
      const ids = new Set(subtreeIds(root));
      const fileCount = files.filter(
        (file) => file.folder_id !== null && ids.has(file.folder_id)
      ).length;

      return {
        id: root.id,
        name: root.name,
        files: fileCount,
        folders: ids.size - 1,
      };
    })
    .sort((a, b) => byName(a.name, b.name));
}

/** The project a file belongs to, or null when it is unfiled. */
export function projectOfFile(
  folders: readonly FolderNode[],
  file: Pick<CodebaseFile, "folder_id">
): string | null {
  const chain = pathTo(folders, file.folder_id);
  return chain.length > 0 ? chain[0].id : null;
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
