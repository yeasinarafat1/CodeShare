'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, FolderPlus, Loader2 } from 'lucide-react';

import {
  createFolder,
  deleteFolder,
  renameFolder,
} from '@/lib/actions/folders';

type Mode = 'new' | 'rename' | 'delete';

interface FolderDialogProps {
  mode: Mode;
  /** Required for rename/delete, ignored for new. */
  folder?: { id: string; name: string };
  /** Parent for a new folder; null = root. */
  parentId?: string | null;
  /** Rendered inside the trigger button. */
  children: React.ReactNode;
  triggerClassName?: string;
  triggerTitle?: string;
}

/**
 * One dialog for new / rename / delete so the three cannot drift on messaging.
 * Errors are rendered inline — never alert() — and the delete flow keeps itself
 * open when the folder turns out not to be empty.
 */
const FolderDialog: React.FC<FolderDialogProps> = ({
  mode,
  folder,
  parentId = null,
  children,
  triggerClassName,
  triggerTitle,
}) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(folder?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Deleting a folder with contents is two steps: the first attempt is refused by
  // the action, and only then is the explicit "delete everything inside" offered.
  const [notEmpty, setNotEmpty] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Focus and Escape only: state is set when the dialog is opened, not here.
  useEffect(() => {
    if (!open) return;

    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function close() {
    if (pending) return;
    setOpen(false);
    setError(null);
    setNotEmpty(false);
    triggerRef.current?.focus();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);

    try {
      const result =
        mode === 'new'
          ? await createFolder({ name, parentId })
          : mode === 'rename' && folder
            ? await renameFolder(folder.id, name)
            : { success: false as const, error: 'Nothing to do' };

      if (!result.success) {
        setError(result.error);
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function remove(recursive: boolean) {
    if (!folder || pending) return;
    setPending(true);
    setError(null);

    try {
      const result = await deleteFolder(folder.id, { recursive });
      if (!result.success) {
        setError(result.error);
        // A refused non-recursive delete is what unlocks the recursive path.
        setNotEmpty(!recursive);
        return;
      }
      setOpen(false);
      // The page we were on may be the folder we just deleted.
      router.replace('/snippets');
      router.refresh();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  const title =
    mode === 'new' ? 'New folder' : mode === 'rename' ? 'Rename folder' : 'Delete folder';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={triggerTitle ?? title}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setError(null);
          setNotEmpty(false);
          setName(folder?.name ?? '');
          setPending(false);
          setOpen(true);
        }}
        className={triggerClassName}
      >
        {children}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
          onClick={close}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="folder-dialog-title"
            className="w-full max-w-md rounded-2xl border border-white/10 bg-gray-900 p-6 shadow-2xl"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <div className="mb-4 flex items-center gap-3">
              <div
                className={`rounded-full p-3 ${
                  mode === 'delete' ? 'bg-red-500/10' : 'bg-blue-500/10'
                }`}
              >
                {mode === 'delete' ? (
                  <AlertTriangle className="text-red-500" size={24} />
                ) : (
                  <FolderPlus className="text-blue-400" size={24} />
                )}
              </div>
              <h3 id="folder-dialog-title" className="text-xl font-bold text-white">
                {title}
              </h3>
            </div>

            {mode === 'delete' ? (
              <>
                <p className="mb-2 text-gray-300">
                  Delete <span className="font-semibold text-white">{folder?.name}</span>?
                </p>
                <p className="mb-6 text-sm text-gray-400">
                  Subfolders inside it are deleted too. Snippets are <strong>not</strong> deleted — they
                  move to Unfiled and stay reachable.
                </p>
              </>
            ) : (
              <form onSubmit={submit}>
                <label
                  htmlFor="folder-name"
                  className="mb-1.5 block text-sm font-medium text-gray-300"
                >
                  Folder name
                </label>
                <input
                  id="folder-name"
                  ref={inputRef}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Graphs"
                  maxLength={100}
                  className="w-full rounded-xl border border-white/10 bg-gray-950/60 px-4 py-3 text-white outline-none transition-all placeholder-gray-500 focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/40"
                />
                <p className="mt-1.5 text-xs text-gray-500">
                  Names are unique in a folder, ignoring case.
                </p>
              </form>
            )}

            {error && (
              <p role="alert" className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={close}
                disabled={pending}
                className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2.5 font-medium text-gray-300 transition-colors hover:bg-gray-700 disabled:opacity-50"
              >
                Cancel
              </button>

              {mode === 'delete' ? (
                <div className="flex flex-1 gap-2">
                  <button
                    type="button"
                    onClick={() => remove(false)}
                    disabled={pending}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50"
                  >
                    {pending && <Loader2 className="animate-spin" size={16} />}
                    {pending ? 'Deleting...' : 'Delete'}
                  </button>
                  {notEmpty && (
                    <button
                      type="button"
                      onClick={() => remove(true)}
                      disabled={pending}
                      className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-500/15 px-4 py-2.5 font-medium text-red-200 transition-colors hover:bg-red-500/25 disabled:opacity-50"
                    >
                      Delete all
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={submit}
                  disabled={pending || !name.trim()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
                >
                  {pending && <Loader2 className="animate-spin" size={16} />}
                  {pending ? 'Saving...' : mode === 'new' ? 'Create' : 'Save'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default FolderDialog;
