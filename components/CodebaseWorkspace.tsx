'use client';

// Owns everything stateful about the Codebase tab: which file is open, its
// unsaved buffer, the save path, and the guard that stops a click from throwing
// that buffer away. The tree and pane below are presentational.
import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import CodebaseExplorer from '@/components/CodebaseExplorer';
import CodebasePane from '@/components/CodebasePane';
import { getSnippetForEdit, updateSnippet } from '@/lib/actions/snipets';
import { pathTo, toOpenFile, type CodebaseNode, type OpenFile } from '@/lib/codebase';
import type { FolderNode } from '@/lib/folders';

interface WorkspaceProps {
  /** The project this workspace belongs to. */
  project: { id: string; name: string };
  /** The project as a tree root: its own files and its subfolders. */
  root: CodebaseNode;
  folders: FolderNode[];
  initialFile: OpenFile | null;
}

type PendingAction = { kind: 'file'; slug: string } | { kind: 'href'; href: string };

const CodebaseWorkspace: React.FC<WorkspaceProps> = ({ project, root, folders, initialFile }) => {
  const router = useRouter();

  // `initialFile` is initial state only, on purpose: the URL is updated with
  // history.replaceState (no router navigation), so any later render of this
  // page — e.g. the router.refresh() after a tree change — must not be allowed
  // to overwrite the buffer that is open right now.
  const [file, setFile] = React.useState<OpenFile | null>(initialFile);
  const [buffer, setBuffer] = React.useState(initialFile?.code ?? '');
  const [savedCode, setSavedCode] = React.useState(initialFile?.code ?? '');
  const [loading, setLoading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [pending, setPending] = React.useState<PendingAction | null>(null);

  const dirty = file !== null && buffer !== savedCode;

  const path = React.useMemo(
    () => pathTo(folders, file?.folder_id ?? null).map((folder) => folder.name),
    [folders, file]
  );

  const load = React.useCallback(async (slug: string) => {
    setLoading(true);
    setError(null);
    setNotFound(false);

    const result = await getSnippetForEdit(slug);

    setLoading(false);
    if (!result.success) {
      setFile(null);
      setBuffer('');
      setSavedCode('');
      setNotFound(true);
      return;
    }

    const next = toOpenFile(result.data);
    setFile(next);
    setBuffer(next.code);
    setSavedCode(next.code);
    setDrawerOpen(false);
    // Keep `project` in the URL: a router.refresh() (Save, tree change) re-renders
    // this page from its own URL, and without the project id it would fall back
    // to the project list and close the file the user is editing.
    window.history.replaceState(
      null,
      '',
      `/?tab=codebase&project=${project.id}&file=${next.slug}`
    );
  }, [project.id]);

  const save = React.useCallback(async (): Promise<boolean> => {
    if (!file) {
      return false;
    }

    setSaving(true);
    setError(null);

    const result = await updateSnippet(file.id, {
      title: file.title,
      language: file.language,
      code: buffer,
      folder_id: file.folder_id,
    });

    setSaving(false);

    if (!result.success) {
      // Keep the buffer dirty: losing the edit here would be the worst outcome.
      setError(result.error);
      return false;
    }

    setSavedCode(buffer);
    setFile({ ...file, code: buffer });
    router.refresh();
    return true;
  }, [buffer, file, router]);

  const runPending = React.useCallback(
    (action: PendingAction) => {
      if (action.kind === 'file') {
        void load(action.slug);
        return;
      }
      window.location.assign(action.href);
    },
    [load]
  );

  const openFile = React.useCallback(
    (slug: string) => {
      if (slug === file?.slug) {
        setDrawerOpen(false);
        return;
      }
      if (dirty) {
        setPending({ kind: 'file', slug });
        return;
      }
      void load(slug);
    },
    [dirty, file, load]
  );

  // Ctrl/Cmd+S saves; the browser's own save dialog never opens.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (dirty && !saving) {
          void save();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dirty, save, saving]);

  // Closing the tab with unsaved edits gets the browser's own warning.
  React.useEffect(() => {
    if (!dirty) {
      return;
    }

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Any internal link (the tab bar, the navbar) is guarded too, so "Home" or
  // "Codebase" cannot silently drop the buffer.
  React.useEffect(() => {
    if (!dirty) {
      return;
    }

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) {
        return;
      }

      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      const href = anchor?.getAttribute('href');
      if (!href || !href.startsWith('/')) {
        return;
      }

      const target = new URL(href, window.location.origin);
      if (target.pathname + target.search === window.location.pathname + window.location.search) {
        return;
      }

      event.preventDefault();
      setPending({ kind: 'href', href: href });
    };

    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty]);

  const onOpenFileChanged = React.useCallback(
    (action: 'renamed' | 'deleted', slug: string) => {
      setFile((current) => {
        if (current?.slug !== slug) {
          return current;
        }

        if (action === 'deleted') {
          setBuffer('');
          setSavedCode('');
          setNotFound(true);
          return null;
        }

        return current;
      });

      if (action === 'renamed') {
        // The title (and possibly the language) changed: re-read the row but keep
        // the buffer, which may hold edits on top of the rename.
        void getSnippetForEdit(slug).then((result) => {
          if (result.success) {
            setFile((current) =>
              current?.slug === slug
                ? { ...current, title: result.data.title, language: result.data.language }
                : current
            );
          }
        });
      }
    },
    []
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-gray-900/40">
      {/* The project bar. The back link is an ordinary internal link, so the
          unsaved-changes guard below catches it like any other navigation. */}
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2 text-sm">
        <Link
          href="/?tab=codebase"
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-gray-300 hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft size={14} /> Projects
        </Link>
        <span className="text-gray-600">/</span>
        <span className="truncate font-medium text-white">{project.name}</span>
        <span className="ml-auto hidden text-xs text-gray-500 sm:inline">
          Anyone with a file&apos;s link can view it
        </span>
      </div>

      {/* calc() needs spaces around the minus: Tailwind's h-[calc(100vh-18rem)] emits
          invalid CSS and the row loses its height. Inline style keeps it readable. */}
      <div className="flex min-h-[28rem]" style={{ height: 'calc(100vh - 18rem)' }}>
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 border-r border-white/10 bg-gray-900 transition-transform md:static md:z-auto md:block md:w-72 md:shrink-0 md:translate-x-0 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <CodebaseExplorer
          root={root}
          folders={folders}
          selectedSlug={file?.slug ?? null}
          onOpen={openFile}
          onTreeChange={() => router.refresh()}
          onOpenFileChanged={onOpenFileChanged}
          busy={saving}
        />
      </aside>

      <div className="min-w-0 flex-1">
        <CodebasePane
          file={file}
          path={path}
          code={buffer}
          dirty={dirty}
          saving={saving}
          error={error}
          notFound={notFound}
          loading={loading}
          onChange={setBuffer}
          onSave={() => void save()}
          onOpenDrawer={() => setDrawerOpen(true)}
        />
      </div>

      {pending ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-gray-900 p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-white">Unsaved changes</h2>
            <p className="mt-2 text-sm text-gray-400">
              Save your edits to {file?.title ?? 'this file'} before leaving?
            </p>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  void save().then((ok) => {
                    if (!ok) {
                      return;
                    }
                    const action = pending;
                    setPending(null);
                    runPending(action);
                  });
                }}
                disabled={saving}
                className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save and continue'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = pending;
                  setPending(null);
                  setBuffer(savedCode);
                  runPending(action);
                }}
                className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2.5 font-medium text-gray-300 transition-colors hover:bg-gray-700"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setPending(null)}
                className="flex-1 rounded-lg border border-transparent px-4 py-2.5 font-medium text-gray-400 transition-colors hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
      </div>
    </div>
  );
};

export default CodebaseWorkspace;
