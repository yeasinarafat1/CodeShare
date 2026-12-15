'use client';

// The public share page's viewer: read-only tree on the left, read-only Monaco
// on the right. Same frame as the owner's workspace (same CSS variables, same
// drawer) and none of its writes — there is no Save, no dirty state, no
// Ctrl+S listener and no menu.
import React from 'react';
import { AlertCircle, Loader2, Lock, Menu } from 'lucide-react';

import EditorWrapper from '@/components/EditorWrapper';
import SharedTree from '@/components/SharedTree';
import { readSharedFile } from '@/lib/actions/share';
import type { SharedFolder } from '@/lib/sharedFolder';

export interface SharedOpenFile {
  slug: string;
  title: string;
  language: string;
  code: string;
}

interface SharedWorkspaceProps {
  token: string;
  root: SharedFolder;
  initialFile: SharedOpenFile | null;
}

/** Folder names from the shared root down to the folder holding `slug`. */
function folderTrail(root: SharedFolder, slug: string): string[] {
  const walk = (folder: SharedFolder, trail: string[]): string[] | null => {
    if (folder.files.some((file) => file.slug === slug)) {
      return [...trail, folder.name];
    }
    for (const child of folder.folders) {
      const hit = walk(child, [...trail, folder.name]);
      if (hit) {
        return hit;
      }
    }
    return null;
  };

  return walk(root, []) ?? [root.name];
}

const SharedWorkspace: React.FC<SharedWorkspaceProps> = ({ token, root, initialFile }) => {
  const [file, setFile] = React.useState<SharedOpenFile | null>(initialFile);
  const [loadingSlug, setLoadingSlug] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  // Bumped by every selection, including the already-open shortcut, so only the
  // latest read may touch viewer state (file, URL, loading, error).
  const selectionRef = React.useRef(0);

  const open = async (slug: string) => {
    const selection = ++selectionRef.current;

    if (slug === file?.slug) {
      setDrawerOpen(false);
      return;
    }

    setLoadingSlug(slug);
    setError(null);
    setDrawerOpen(false);

    try {
      const result = await readSharedFile(token, slug);
      if (selection !== selectionRef.current) {
        return;
      }
      setLoadingSlug(null);

      if (!result.success) {
        // A dead link (revoked since the page loaded) or a file that left the
        // folder: keep the page usable and say so.
        setError('That file is not available through this link any more.');
        return;
      }

      setFile({ slug, ...result.data });
      window.history.replaceState(null, '', `/share/${token}?file=${slug}`);
    } catch {
      if (selection === selectionRef.current) {
        setLoadingSlug(null);
        setError('Could not load that file. Check your connection and try again.');
      }
    }
  };

  const trail = file ? folderTrail(root, file.slug) : [];

  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/10 bg-gray-900/40"
      style={
        {
          '--ws-top': '6rem',
          '--ws-chrome': '6rem',
          height: 'calc(100vh - var(--ws-top))',
        } as React.CSSProperties
      }
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-gray-300">
          <Lock size={12} /> Read-only
        </span>
        <span className="truncate font-medium text-white">{root.name}</span>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open the file tree"
          className="ml-auto rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white md:hidden"
        >
          <Menu size={18} />
        </button>
      </div>

      <div className="flex h-full min-h-[28rem]">
        {drawerOpen ? (
          <div
            className="fixed inset-0 z-30 bg-black/60 md:hidden"
            onClick={() => setDrawerOpen(false)}
          />
        ) : null}

        <aside
          className={`fixed inset-y-0 left-0 z-40 w-72 overflow-y-auto border-r border-white/10 bg-gray-900 transition-transform md:static md:z-auto md:block md:w-72 md:shrink-0 md:translate-x-0 ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          aria-label="Shared folder files"
        >
          <SharedTree root={root} selectedSlug={file?.slug ?? null} onSelect={open} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
            {file ? (
              <p className="min-w-0 flex-1 truncate text-sm text-gray-300">
                <span className="text-gray-500">{trail.join(' / ')} / </span>
                <span className="text-white">{file.title}</span>
              </p>
            ) : (
              <p className="flex-1 text-sm text-gray-500">No file open</p>
            )}
            {loadingSlug ? <Loader2 size={14} className="animate-spin text-gray-500" /> : null}
          </div>

          {error ? (
            <p className="flex items-center gap-2 border-b border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              <AlertCircle size={14} /> {error}
            </p>
          ) : null}

          {file ? (
            <div className="min-h-0 flex-1">
              <EditorWrapper
                code={file.code}
                language={file.language}
                readOnly
                height="calc(100vh - var(--ws-top) - var(--ws-chrome))"
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <p className="text-gray-300">Pick a file on the left to read it.</p>
              <p className="mt-2 text-sm text-gray-500">
                This is a read-only link — nothing here can be changed.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SharedWorkspace;
