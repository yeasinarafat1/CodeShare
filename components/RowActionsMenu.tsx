'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ExternalLink,
  FolderInput,
  FolderPlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';

import FolderDialog from '@/components/FolderDialog';
import FolderPicker from '@/components/FolderPicker';
import { moveSnippet } from '@/lib/actions/folders';
import { deleteSnippet } from '@/lib/actions/snipets';
import { byName, type FolderNode } from '@/lib/folders';

type Kind = 'folder' | 'snippet';

interface RowActionsMenuProps {
  kind: Kind;
  id: string;
  name: string;
  /** Snippet only: slug for the edit link. */
  slug?: string;
  /** Folder only: parent id, used when deleting. */
  parentId?: string | null;
  /** Every folder of the user, for the move picker. */
  folders: FolderNode[];
  /** Snippet only: current folder, for the picker's initial value. */
  folderId?: string | null;
}

const itemClass =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-300 transition-colors hover:bg-white/5 hover:text-white';
const dangerClass = `${itemClass} text-red-300 hover:text-red-200`;
const dialogClass =
  'w-full max-w-md rounded-2xl border border-white/10 bg-gray-900 p-6 shadow-2xl';
const cancelClass =
  'flex-1 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2.5 font-medium text-gray-300 transition-colors hover:bg-gray-700 disabled:opacity-50';
const primaryClass =
  'flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50';
const dangerButtonClass =
  'flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50';
const alertClass =
  'rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300';

/**
 * The `…` menu for a list row. A sibling of the row link, never inside it, so no
 * button is nested in an anchor. Escape closes, focus returns to the trigger.
 */
const RowActionsMenu: React.FC<RowActionsMenuProps> = ({
  kind,
  id,
  name,
  slug,
  parentId = null,
  folders,
  folderId = null,
}) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [target, setTarget] = useState<string | null>(folderId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onClickAway = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickAway);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickAway);
    };
  }, [open]);

  async function saveMove() {
    if (pending) return;
    setPending(true);
    setError(null);

    try {
      const result = await moveSnippet(id, target);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setMoveOpen(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  async function removeSnippet() {
    if (pending) return;
    setPending(true);
    setError(null);

    try {
      const result = await deleteSnippet(id);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setDeleteOpen(false);
      router.refresh();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className="rounded-md p-1.5 text-gray-500 transition-colors hover:bg-white/5 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <MoreHorizontal size={16} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-1 w-48 overflow-hidden rounded-lg border border-white/10 bg-gray-900 py-1 shadow-2xl"
        >
          {kind === 'folder' ? (
            <>
              <FolderDialog
                mode="new"
                parentId={id}
                triggerClassName={itemClass}
                triggerTitle={`New subfolder in ${name}`}
              >
                <FolderPlus size={14} /> New subfolder
              </FolderDialog>
              <FolderDialog
                mode="rename"
                folder={{ id, name }}
                triggerClassName={itemClass}
                triggerTitle={`Rename ${name}`}
              >
                <Pencil size={14} /> Rename
              </FolderDialog>
              <FolderDialog
                mode="delete"
                folder={{ id, name }}
                parentId={parentId}
                triggerClassName={dangerClass}
                triggerTitle={`Delete ${name}`}
              >
                <Trash2 size={14} /> Delete
              </FolderDialog>
            </>
          ) : (
            <>
              <button
                type="button"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  if (slug) router.push(`/snippets/edit/${slug}`);
                }}
              >
                <ExternalLink size={14} /> Edit
              </button>
              <button
                type="button"
                className={itemClass}
                onClick={() => {
                  setOpen(false);
                  setError(null);
                  setTarget(folderId);
                  setMoveOpen(true);
                }}
              >
                <FolderInput size={14} /> Move to...
              </button>
              <button
                type="button"
                className={dangerClass}
                onClick={() => {
                  setOpen(false);
                  setError(null);
                  setDeleteOpen(true);
                }}
              >
                <Trash2 size={14} /> Delete
              </button>
            </>
          )}
        </div>
      )}

      {deleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
          onClick={() => !pending && setDeleteOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="snippet-delete-title"
            className={`${dialogClass} border-red-500/20`}
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="snippet-delete-title" className="mb-2 text-xl font-bold text-white">
              Delete snippet
            </h3>
            <p className="mb-2 text-gray-300">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-white">{name}</span>?
            </p>
            <p className="mb-6 text-sm text-gray-400">
              The shared link stops working. This cannot be undone.
            </p>

            {error && (
              <p role="alert" className={`${alertClass} mb-4`}>
                {error}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                disabled={pending}
                className={cancelClass}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={removeSnippet}
                disabled={pending}
                className={dangerButtonClass}
              >
                {pending && <Loader2 className="animate-spin" size={16} />}
                {pending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {moveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
          onClick={() => !pending && setMoveOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-dialog-title"
            className={dialogClass}
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="move-dialog-title" className="mb-1 text-xl font-bold text-white">
              Move snippet
            </h3>
            <p className="mb-4 text-sm text-gray-400">
              Choose a folder for <span className="text-gray-200">{name}</span>.
            </p>

            <FolderPicker
              folders={[...folders].sort((a, b) => byName(a.name, b.name))}
              value={target}
              onChange={setTarget}
            />

            {error && (
              <p role="alert" className={`${alertClass} mt-4`}>
                {error}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setMoveOpen(false)}
                disabled={pending}
                className={cancelClass}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveMove}
                disabled={pending}
                className={primaryClass}
              >
                {pending && <Loader2 className="animate-spin" size={16} />}
                {pending ? 'Moving...' : 'Move'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RowActionsMenu;
