import React from 'react';
import Link from 'next/link';
import { ChevronRight, FileCode, Folder, FolderPlus, Hash, Plus } from 'lucide-react';

import FolderDialog from '@/components/FolderDialog';
import RowActionsMenu from '@/components/RowActionsMenu';
import type { FolderWithCounts } from '@/lib/actions/folders';
import { byName, type FolderNode } from '@/lib/folders';
import { getLanguageColor, timeAgo } from '@/lib/utils';
import type { Snippet } from '@/db/schema';

interface LibraryListProps {
  /** Ancestors of the current folder, root first. Empty at the library root. */
  breadcrumb: FolderNode[];
  /** Direct subfolders of the current location. */
  folders: FolderWithCounts[];
  /** Snippets filed directly here. */
  snippets: Snippet[];
  /** Every folder the user owns, for the move picker. */
  allFolders: FolderNode[];
  /** Current folder id, or null at the root. */
  currentFolderId: string | null;
  /** Shown when there is nothing to list. */
  emptyLabel: string;
}

/**
 * The GitHub-style file list shared by `/snippets` and `/folders/[id]`:
 * folders first, then snippets, each group sorted by name. Server component —
 * the only client parts are the dialogs and row menus.
 */
const LibraryList: React.FC<LibraryListProps> = ({
  breadcrumb,
  folders,
  snippets,
  allFolders,
  currentFolderId,
  emptyLabel,
}) => {
  const sortedFolders = [...folders].sort((a, b) => byName(a.name, b.name));
  const sortedSnippets = [...snippets].sort((a, b) => byName(a.title, b.title));
  const isEmpty = sortedFolders.length === 0 && sortedSnippets.length === 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      {/* Breadcrumbs + actions */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Breadcrumb" className="min-w-0 overflow-x-auto">
          <ol className="flex items-center gap-1 whitespace-nowrap text-sm">
            <li>
              <Link
                href="/snippets"
                className="rounded px-1.5 py-1 text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
              >
                My Library
              </Link>
            </li>
            {breadcrumb.map((folder, index) => {
              const isLast = index === breadcrumb.length - 1;
              return (
                <li key={folder.id} className="flex items-center gap-1">
                  <ChevronRight size={14} className="text-gray-600" aria-hidden="true" />
                  {isLast ? (
                    <span aria-current="page" className="px-1.5 py-1 font-medium text-white">
                      {folder.name}
                    </span>
                  ) : (
                    <Link
                      href={`/folders/${folder.id}`}
                      className="rounded px-1.5 py-1 text-gray-400 transition-colors hover:bg-white/5 hover:text-white"
                    >
                      {folder.name}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="flex flex-shrink-0 items-center gap-2">
          <FolderDialog
            mode="new"
            parentId={currentFolderId}
            triggerClassName="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-gray-300 transition-colors hover:bg-white/5 hover:text-white"
            triggerTitle="New folder"
          >
            <FolderPlus size={16} />
            New folder
          </FolderDialog>

          <Link
            href={
              currentFolderId ? `/new?folder=${currentFolderId}` : '/new'
            }
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-sm font-semibold text-white shadow-lg transition-all hover:from-blue-500 hover:to-purple-500"
          >
            <Plus size={16} />
            New snippet
          </Link>
        </div>
      </div>

      {/* List */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-gray-900/40">
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Folder size={40} className="mb-4 text-gray-600" />
            <p className="text-gray-300">{emptyLabel}</p>
            <p className="mt-1 text-sm text-gray-500">
              Use <span className="text-gray-400">New folder</span> or{' '}
              <span className="text-gray-400">New snippet</span> to start.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/5">
            {sortedFolders.map((folder) => (
              <li key={folder.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.03]">
                <Link
                  href={`/folders/${folder.id}`}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Folder size={18} className="flex-shrink-0 text-blue-400" />
                  <span className="truncate font-medium text-gray-200">{folder.name}</span>
                  <span className="flex-shrink-0 text-xs text-gray-500">
                    {folder.snippetCount + folder.folderCount === 0
                      ? 'empty'
                      : `${folder.snippetCount + folder.folderCount} item${
                          folder.snippetCount + folder.folderCount === 1 ? '' : 's'
                        }`}
                  </span>
                </Link>

                <RowActionsMenu
                  kind="folder"
                  id={folder.id}
                  name={folder.name}
                  parentId={folder.parent_id}
                  folders={allFolders}
                />
              </li>
            ))}

            {sortedSnippets.map((snippet) => (
              <li
                key={snippet.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.03]"
              >
                <Link
                  href={`/snippets/${snippet.slug}`}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <FileCode size={18} className="flex-shrink-0 text-gray-500" />
                  <span className="truncate font-medium text-gray-200">{snippet.title}</span>
                  <span className="flex flex-shrink-0 items-center gap-1.5 text-xs text-gray-500">
                    <span
                      className={`h-2 w-2 rounded-full ${getLanguageColor(snippet.language)}`}
                      aria-hidden="true"
                    />
                    {snippet.language}
                  </span>
                  <span className="hidden flex-shrink-0 items-center gap-1 text-xs text-gray-600 sm:flex">
                    <Hash size={10} />
                    {snippet.slug}
                  </span>
                </Link>

                <span className="flex-shrink-0 text-xs text-gray-500">
                  {timeAgo(new Date(snippet.createdAt))}
                </span>

                <RowActionsMenu
                  kind="snippet"
                  id={snippet.id}
                  name={snippet.title}
                  slug={snippet.slug}
                  folders={allFolders}
                  folderId={snippet.folder_id}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default LibraryList;
