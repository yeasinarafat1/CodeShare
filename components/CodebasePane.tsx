// The right-hand side of the Codebase tab: the open file's path, its Save
// button, and Monaco. Presentational — the buffer and the guard live in
// CodebaseWorkspace.
import React from 'react';
import Link from 'next/link';
import { AlertCircle, ExternalLink, Loader2, Menu, Save } from 'lucide-react';

import EditorWrapper from '@/components/EditorWrapper';
import type { OpenFile } from '@/lib/codebase';

interface PaneProps {
  file: OpenFile | null;
  /** Folder names from the root down to the file's folder. */
  path: string[];
  code: string;
  dirty: boolean;
  saving: boolean;
  /** A load or save failure, shown above the editor. */
  error: string | null;
  notFound: boolean;
  loading: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onOpenDrawer: () => void;
}

const CodebasePane: React.FC<PaneProps> = ({
  file,
  path,
  code,
  dirty,
  saving,
  error,
  notFound,
  loading,
  onChange,
  onSave,
  onOpenDrawer,
}) => (
  <div className="flex h-full min-h-0 flex-col">
    <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
      <button
        type="button"
        onClick={onOpenDrawer}
        aria-label="Open the file tree"
        className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white md:hidden"
      >
        <Menu size={18} />
      </button>

      {file ? (
        <>
          <p className="min-w-0 flex-1 truncate text-sm text-gray-300">
            {path.length > 0 ? (
              <span className="text-gray-500">{path.join(' / ')} / </span>
            ) : null}
            <span className="text-white">{file.title}</span>
            {dirty ? <span className="ml-2 text-blue-400">●</span> : null}
          </p>

          <Link
            href={`/snippets/${file.slug}`}
            title="The public page for this file - anyone with the link can view it"
            className="hidden items-center gap-1 rounded px-2 py-1 text-xs text-gray-400 hover:bg-white/10 hover:text-white sm:inline-flex"
          >
            <ExternalLink size={13} /> Public page
          </Link>

          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || saving || loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
            title="Save (Ctrl+S)"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            Save
          </button>
        </>
      ) : (
        <p className="flex-1 text-sm text-gray-500">No file open</p>
      )}
    </div>

    {error ? (
      <p className="flex items-center gap-2 border-b border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-200">
        <AlertCircle size={14} /> {error}
      </p>
    ) : null}

    {file ? (
      <div className="min-h-0 flex-1">
        <EditorWrapper
          code={code}
          language={file.language}
          onChange={(value) => {
            // Ignore edits while the next file loads: its response replaces this.
            if (!loading) {
              onChange(value ?? '');
            }
          }}
          readOnly={loading}
          // Spaces matter: "calc(100vh-18rem)" is invalid CSS and collapses Monaco.
          // Both variables come from CodebaseWorkspace: the page chrome above the
          // row, and the pane header + title bar inside it.
          height="calc(100vh - var(--ws-top) - var(--ws-chrome))"
        />
      </div>
    ) : (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        {loading ? (
          <Loader2 size={20} className="animate-spin text-gray-500" />
        ) : notFound ? (
          <>
            <AlertCircle size={22} className="mb-3 text-gray-500" />
            <p className="text-gray-300">That file is gone or does not exist.</p>
            <p className="mt-1 text-sm text-gray-500">Pick another file from the tree.</p>
          </>
        ) : (
          <>
            <p className="text-gray-300">Select a file to start reading it.</p>
            <p className="mt-2 text-sm text-gray-500">
              New file and New folder live in the tree on the left; Ctrl/Cmd+S saves.
            </p>
          </>
        )}
      </div>
    )}
  </div>
);

export default CodebasePane;
