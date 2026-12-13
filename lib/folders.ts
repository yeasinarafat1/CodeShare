// Pure helpers for the folder tree. No database import: these are used by the
// server actions (delete ordering, depth cap) and by the UI (labels, sorting),
// and they must be reason-able about without a connection.

export const MAX_FOLDER_DEPTH = 10;

/** The minimum a folder row needs for tree maths. */
export interface FolderNode {
  id: string;
  name: string;
  parent_id: string | null;
}

/** Case-insensitive, locale-aware sort used for both folders and snippets. */
export function byName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

/**
 * How deep a folder sits. Roots are 0. The walk is bounded by MAX_FOLDER_DEPTH
 * so bad data cannot spin here.
 */
export function getDepth(folders: FolderNode[], id: string): number {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  let depth = 0;
  let current = byId.get(id);

  while (current?.parent_id && depth < MAX_FOLDER_DEPTH) {
    depth += 1;
    current = byId.get(current.parent_id);
  }

  return depth;
}

/** Every folder id below `id`, not including `id`. */
export function getDescendantIds(folders: FolderNode[], id: string): string[] {
  const childrenOf = new Map<string, string[]>();

  for (const folder of folders) {
    if (!folder.parent_id) continue;
    const siblings = childrenOf.get(folder.parent_id) ?? [];
    siblings.push(folder.id);
    childrenOf.set(folder.parent_id, siblings);
  }

  const result: string[] = [];
  const queue = [...(childrenOf.get(id) ?? [])];

  while (queue.length > 0) {
    const next = queue.shift();
    if (!next || result.includes(next)) continue;
    result.push(next);
    queue.push(...(childrenOf.get(next) ?? []));
  }

  return result;
}

/**
 * The given ids grouped by depth, deepest level first. Deleting level by level
 * is what keeps the `restrict` self-FK happy: children must go before parents.
 */
export function groupIdsDeepestFirst(
  folders: FolderNode[],
  ids: string[]
): string[][] {
  const depths = new Map<number, string[]>();

  for (const id of ids) {
    const depth = getDepth(folders, id);
    const level = depths.get(depth) ?? [];
    level.push(id);
    depths.set(depth, level);
  }

  return [...depths.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, level]) => level);
}

/** `id -> "DSA / Graphs / BFS"` labels, for pickers and breadcrumbs. */
export function buildPathLabels(folders: FolderNode[]): Map<string, string> {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const labels = new Map<string, string>();

  for (const folder of folders) {
    const parts = [folder.name];
    let parent = folder.parent_id ? byId.get(folder.parent_id) : undefined;
    let guard = 0;

    while (parent && guard < MAX_FOLDER_DEPTH) {
      parts.unshift(parent.name);
      parent = parent.parent_id ? byId.get(parent.parent_id) : undefined;
      guard += 1;
    }

    labels.set(folder.id, parts.join(" / "));
  }

  return labels;
}
