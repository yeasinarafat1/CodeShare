'use client';

// Owns everything stateful about the Codebase tab: which file is open, its
// unsaved buffer, the save path, and the guard that stops a click from throwing
// that buffer away. The tree and pane below are presentational.
import React from 'react';
import { useRouter } from 'next/navigation';

import CodebaseExplorer from '@/components/CodebaseExplorer';
import CodebasePane from '@/components/CodebasePane';
import { getSnippetForEdit, updateSnippet } from '@/lib/actions/snipets';
import { pathTo, toOpenFile, type CodebaseNode, type OpenFile } from '@/lib/codebase';
import { NAVIGATE_EVENT, type NavigateDetail } from '@/lib/navigation';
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

    try {
      const result = await getSnippetForEdit(slug);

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
    } catch {
      // A rejected action (e.g. an HTML 502 during a deploy) must not leave the
      // pane on "loading" forever.
      setFile(null);
      setBuffer('');
      setSavedCode('');
      setError('Could not open that file. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [project.id]);

  const save = React.useCallback(async (): Promise<boolean> => {
    // Blocked while another file loads: the buffer on screen may be about to be
    // replaced, and saving it would write the old code under the new file.
    if (!file || loading) {
      return false;
    }

    setSaving(true);
    setError(null);

    try {
      // Content only: title, language and folder belong to the rename/move
      // paths, so a rename that landed mid-save can not be reverted here.
      const result = await updateSnippet(file.id, { code: buffer });

      if (!result.success) {
        // Keep the buffer dirty: losing the edit here would be the worst outcome.
        setError(result.error);
        return false;
      }

      setSavedCode(buffer);
      // Functional update keyed on the id: keep whatever metadata a rename
      // reread may have refreshed while the save was in flight.
      setFile((current) =>
        current && current.id === file.id ? { ...current, code: buffer } : current
      );
      router.refresh();
      return true;
    } catch {
      setError('Could not save. Check your connection and try again.');
      return false;
    } finally {
      setSaving(false);
    }
  }, [buffer, file, loading, router]);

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
        if (dirty && !saving && !loading) {
          void save();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dirty, loading, save, saving]);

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

  // Programmatic navigation (the search box) asks before routing: while the
  // buffer is dirty we answer with the same dialog; a clean buffer lets the
  // caller's router.replace run immediately (no listener is attached).
  React.useEffect(() => {
    if (!dirty) {
      return;
    }

    const onNavigate = (event: Event) => {
      const detail = (event as CustomEvent<NavigateDetail>).detail;
      if (!detail?.href) {
        return;
      }
      event.preventDefault();
      setPending({ kind: 'href', href: detail.href });
    };

    window.addEventListener(NAVIGATE_EVENT, onNavigate);
    return () => window.removeEventListener(NAVIGATE_EVENT, onNavigate);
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
        void getSnippetForEdit(slug)
          .then((result) => {
            if (result.success) {
              setFile((current) =>
                current?.slug === slug
                  ? { ...current, title: result.data.title, language: result.data.language }
                  : current
              );
            }
          })
          .catch(() => {
            // Best-effort refresh: keep the buffer and the metadata we have.
          });
      }
    },
    []
  );

  return (
    <div
      className="overflow-hidden rounded-2xl border border-white/10 bg-gray-900/40"
      // The two numbers the layout depends on, in one place. calc() needs real
      // spaces around its minus sign — "calc(100vh-6rem)" is invalid CSS.
      style={
        {
          '--ws-top': '6rem', // compact bar + page padding, above the row
          '--ws-chrome': '6rem', // pane header + Monaco's title bar, inside the row
          height: 'calc(100vh - var(--ws-top))',
        } as React.CSSProperties
      }
    >
      <div className="flex h-full min-h-[28rem]">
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
                disabled={saving}
                className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2.5 font-medium text-gray-300 transition-colors hover:bg-gray-700 disabled:opacity-50"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => setPending(null)}
                disabled={saving}
                className="flex-1 rounded-lg border border-transparent px-4 py-2.5 font-medium text-gray-400 transition-colors hover:text-white disabled:opacity-50"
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
