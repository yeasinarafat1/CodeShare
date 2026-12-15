'use client';

// The shared folder's tree: a read-only copy of the Codebase explorer's look
// with none of its write machinery. No menu, no toolbar, no rename, no delete —
// those components are not imported here at all.
import React from 'react';
import { ChevronDown, ChevronRight, Folder, FolderOpen } from 'lucide-react';

import LanguageIcon from '@/components/LanguageIcon';
import type { SharedFolder } from '@/lib/sharedFolder';

interface SharedTreeProps {
  root: SharedFolder;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}

const rowClass =
  'flex w-full items-center gap-1.5 rounded-md text-left text-sm transition-colors';

/** Path keys like "0", "0/2" — the identity of a folder in the tree. */
function ancestorPaths(root: SharedFolder, slug: string): Set<string> {
  const hits = new Set<string>();

  const walk = (folder: SharedFolder, path: string): boolean => {
    let found = folder.files.some((file) => file.slug === slug);
    folder.folders.forEach((child, index) => {
      const childPath = path ? `${path}/${index}` : `${index}`;
      if (walk(child, childPath)) {
        hits.add(childPath);
        found = true;
      }
    });
    return found;
  };

  walk(root, '');
  return hits;
}

const SharedTree: React.FC<SharedTreeProps> = ({ root, selectedSlug, onSelect }) => {
  const [overrides, setOverrides] = React.useState<Map<string, boolean>>(() => new Map());

  const openByDefault = React.useMemo(
    () => (selectedSlug ? ancestorPaths(root, selectedSlug) : new Set<string>()),
    [root, selectedSlug]
  );

  const isOpen = (path: string) => overrides.get(path) ?? openByDefault.has(path);
  const toggle = (path: string) =>
    setOverrides((current) => new Map(current).set(path, !isOpen(path)));

  const fileRow = (file: SharedFolder['files'][number], depth: number) => (
    <button
      key={file.slug}
      type="button"
      onClick={() => onSelect(file.slug)}
      className={`${rowClass} ${
        file.slug === selectedSlug
          ? 'bg-blue-500/15 text-white'
          : 'text-gray-400 hover:bg-white/5'
      }`}
      style={{ paddingLeft: depth * 14 + 22 }}
    >
      <LanguageIcon language={file.language} size={15} />
      <span className="truncate py-1.5">{file.title}</span>
    </button>
  );

  const renderFolder = (folder: SharedFolder, path: string, depth: number) => {
    const open = isOpen(path);

    return (
      <div key={path}>
        <button
          type="button"
          onClick={() => toggle(path)}
          className={`${rowClass} py-1.5 text-gray-300 hover:bg-white/5`}
          style={{ paddingLeft: depth * 14 + 6 }}
        >
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {open ? (
            <FolderOpen size={15} className="text-blue-400" />
          ) : (
            <Folder size={15} className="text-blue-400" />
          )}
          <span className="truncate">{folder.name}</span>
        </button>

        {open ? (
          <div>
            {folder.files.map((file) => fileRow(file, depth + 1))}
            {folder.folders.map((child, index) =>
              renderFolder(child, path ? `${path}/${index}` : `${index}`, depth + 1)
            )}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="px-1 py-1">
      {root.files.map((file) => fileRow(file, 0))}
      {root.folders.map((child, index) => renderFolder(child, `${index}`, 0))}

      {root.files.length === 0 && root.folders.length === 0 ? (
        <p className="px-2 py-6 text-center text-xs text-gray-500">This folder is empty.</p>
      ) : null}
    </div>
  );
};

export default SharedTree;
