'use client';

// The Codebase tab's file tree plus everything that writes to the tree:
// inline creation, inline rename, and the right-click / "…" menu. Selection and
// the editor buffer live one level up, in CodebaseWorkspace.
import React from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';

import { LANGUAGE_SNIPPETS } from '@/constant';
import { createFolder, deleteFolderWithFiles, renameFolder } from '@/lib/actions/folders';
import { createSnippet, deleteSnippet, updateSnippet } from '@/lib/actions/snipets';
import {
  hasSibling,
  languageForName,
  pathTo,
  subtreeTotals,
  type CodebaseFile,
  type CodebaseNode,
} from '@/lib/codebase';
import { MAX_FOLDER_DEPTH, type FolderNode } from '@/lib/folders';

interface ExplorerProps {
  /** The open project: its own files and subfolders are the tree root. */
  root: CodebaseNode;
  folders: FolderNode[];
  selectedSlug: string | null;
  onOpen: (slug: string) => void;
  /** Tree changed on the server: refresh it. */
  onTreeChange: () => void;
  /** The open file was renamed or deleted elsewhere in the tree. */
  onOpenFileChanged: (action: 'renamed' | 'deleted', slug: string) => void;
  /** True while the pane is saving, so writes cannot race. */
  busy: boolean;
}

type Creating = { kind: 'folder' | 'file'; parentId: string | null };
type Renaming = { kind: 'folder' | 'file'; id: string; name: string };
type Target =
  | { kind: 'folder'; node: CodebaseNode }
  | { kind: 'file'; file: CodebaseFile; parentId: string | null };

const rowClass =
  'group flex w-full items-center gap-1.5 rounded-md pr-1 text-left text-sm transition-colors';
const iconButton =
  'rounded p-1 text-gray-500 opacity-0 transition-opacity hover:bg-white/10 hover:text-white group-hover:opacity-100 focus:opacity-100';

const CodebaseExplorer: React.FC<ExplorerProps> = ({
  root,
  folders,
  selectedSlug,
  onOpen,
  onTreeChange,
  onOpenFileChanged,
  busy,
}) => {
  // Ancestors of the open file are open by default; an override records what the
  // user toggled by hand, so no effect has to sync state to props.
  const [overrides, setOverrides] = React.useState<Map<string, boolean>>(() => new Map());
  const [creating, setCreating] = React.useState<Creating | null>(null);
  const [renaming, setRenaming] = React.useState<Renaming | null>(null);
  const [menu, setMenu] = React.useState<{ x: number; y: number; target: Target } | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<Target | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [working, setWorking] = React.useState(false);

  // Ancestors of the open file, so a deep link shows its own path.
  const ancestorIds = React.useMemo(() => {
    const ids = new Set<string>();
    if (!selectedSlug) {
      return ids;
    }

    const findFolderId = (nodes: readonly CodebaseNode[]): string | null => {
      for (const node of nodes) {
        if (node.files.some((file) => file.slug === selectedSlug)) {
          return node.id;
        }
        const deeper = findFolderId(node.children);
        if (deeper) {
          return deeper;
        }
      }
      return null;
    };

    const folderId = findFolderId(root.children);
    if (folderId) {
      for (const folder of pathTo(folders, folderId)) {
        ids.add(folder.id);
      }
    }

    return ids;
  }, [selectedSlug, root, folders]);

  const isExpanded = (id: string) => overrides.get(id) ?? ancestorIds.has(id);

  const setOpen = (id: string, open: boolean) =>
    setOverrides((current) => new Map(current).set(id, open));

  React.useEffect(() => {
    if (!menu) {
      return;
    }

    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };

    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const depthOf = (folderId: string | null): number =>
    folderId === null ? -1 : pathTo(folders, folderId).length - 1;

  const toggle = (id: string) => setOpen(id, !isExpanded(id));

  const run = async (work: () => Promise<string | null>) => {
    setWorking(true);
    setError(null);
    try {
      const message = await work();
      if (message) {
        setError(message);
        return false;
      }
      onTreeChange();
      return true;
    } finally {
      setWorking(false);
    }
  };

  const submitFolder = async (parentId: string | null, name: string) => {
    const ok = await run(async () => {
      const result = await createFolder({ name, parentId });
      return result.success ? null : result.error;
    });
    if (ok) {
      setCreating(null);
      if (parentId) {
        setOpen(parentId, true);
      }
    }
  };

  const submitFile = async (parentId: string, name: string) => {
    const parent = parentId === root.id ? root : findNode(root.children, parentId);
    if (parent && hasSibling(parent, name)) {
      setError('A file or folder with that name already exists here.');
      return;
    }

    const language = languageForName(name);
    let created: string | null = null;

    const ok = await run(async () => {
      const result = await createSnippet({
        title: name,
        language,
        // A new file is never an empty buffer: the language's starter goes in.
        code: LANGUAGE_SNIPPETS[language],
        folder_id: parentId,
      });
      if (!result.success) {
        return result.error;
      }
      created = result.data.slug;
      return null;
    });

    if (ok) {
      setCreating(null);
      // Open what was just created so the buffer is ready to type in.
      if (created) {
        onOpen(created);
      }
    }
  };

  const submitRename = async (target: Renaming, name: string) => {
    const next = name.trim();
    if (!next || next === target.name) {
      setRenaming(null);
      return;
    }

    const ok = await run(async () => {
      if (target.kind === 'folder') {
        const result = await renameFolder(target.id, next);
        return result.success ? null : result.error;
      }

      const result = await updateSnippet(target.id, {
        title: next,
        // The extension decides the language; a rename can change it.
        language: languageForName(next),
      });
      if (!result.success) {
        return result.error;
      }
      onOpenFileChanged('renamed', result.data.slug);
      return null;
    });

    if (ok) {
      setRenaming(null);
    }
  };

  const submitDelete = async (target: Target) => {
    const ok = await run(async () => {
      if (target.kind === 'folder') {
        const result = await deleteFolderWithFiles(target.node.id);
        return result.success ? null : result.error;
      }

      const result = await deleteSnippet(target.file.id);
      if (!result.success) {
        return result.error;
      }
      onOpenFileChanged('deleted', target.file.slug);
      return null;
    });

    if (ok) {
      setPendingDelete(null);
    }
  };

  const openMenu = (event: React.MouseEvent, target: Target) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY, target });
  };

  const renderNodes = (nodes: readonly CodebaseNode[], depth: number): React.ReactNode =>
    nodes.map((node) => {
      const isOpen = isExpanded(node.id);
      const isRenaming = renaming?.kind === 'folder' && renaming.id === node.id;
      const canNest = depthOf(node.id) + 1 < MAX_FOLDER_DEPTH;

      return (
        <div key={node.id}>
          <div
            className={`${rowClass} hover:bg-white/5`}
            onContextMenu={(event) => openMenu(event, { kind: 'folder', node })}
          >
            <button
              type="button"
              onClick={() => toggle(node.id)}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-gray-300"
              style={{ paddingLeft: depth * 14 + 6 }}
            >
              {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              {isOpen ? (
                <FolderOpen size={15} className="text-blue-400" />
              ) : (
                <Folder size={15} className="text-blue-400" />
              )}
              <span className="truncate">{node.name}</span>
              <span className="ml-2 shrink-0 text-xs text-gray-500">
                {node.files.length + node.children.length}
              </span>
            </button>

            <button
              type="button"
              aria-label={`Actions for ${node.name}`}
              onClick={(event) => openMenu(event, { kind: 'folder', node })}
              className={iconButton}
            >
              <MoreHorizontal size={15} />
            </button>
          </div>

          {isRenaming ? (
            <NameInput
              placeholder="Folder name"
              initial={node.name}
              indent={depth + 1}
              disabled={working}
              onSubmit={(value) =>
                submitRename({ kind: 'folder', id: node.id, name: node.name }, value)
              }
              onCancel={() => setRenaming(null)}
            />
          ) : null}

          {isOpen ? (
            <div>
              {creating?.parentId === node.id && creating.kind === 'folder' ? (
                <NameInput
                  placeholder="New folder name"
                  indent={depth + 1}
                  disabled={working}
                  onSubmit={(value) => submitFolder(node.id, value)}
                  onCancel={() => setCreating(null)}
                />
              ) : null}
              {creating?.parentId === node.id && creating.kind === 'file' ? (
                <NameInput
                  placeholder="New file name, e.g. index.ts"
                  indent={depth + 1}
                  disabled={working}
                  onSubmit={(value) => submitFile(node.id, value)}
                  onCancel={() => setCreating(null)}
                />
              ) : null}

              {renderNodes(node.children, depth + 1)}

              {node.files.map((file) => {
                const fileRenaming = renaming?.kind === 'file' && renaming.id === file.id;

                return (
                  <div key={file.id}>
                    <div
                      className={`${rowClass} ${
                        file.slug === selectedSlug
                          ? 'bg-blue-500/15 text-white'
                          : 'text-gray-400 hover:bg-white/5'
                      }`}
                      onContextMenu={(event) =>
                        openMenu(event, { kind: 'file', file, parentId: node.id })
                      }
                    >
                      <button
                        type="button"
                        onClick={() => onOpen(file.slug)}
                        className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5"
                        style={{ paddingLeft: (depth + 1) * 14 + 24 }}
                      >
                        <FileCode size={14} className="shrink-0 opacity-70" />
                        <span className="truncate">{file.title}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Actions for ${file.title}`}
                        onClick={(event) =>
                          openMenu(event, { kind: 'file', file, parentId: node.id })
                        }
                        className={iconButton}
                      >
                        <MoreHorizontal size={15} />
                      </button>
                    </div>

                    {fileRenaming ? (
                      <NameInput
                        placeholder="File name"
                        initial={file.title}
                        indent={depth + 1}
                        disabled={working}
                        onSubmit={(value) =>
                          submitRename({ kind: 'file', id: file.id, name: file.title }, value)
                        }
                        onCancel={() => setRenaming(null)}
                      />
                    ) : null}
                  </div>
                );
              })}

              {!canNest ? null : (
                <button
                  type="button"
                  onClick={() => {
                    setCreating({ kind: 'folder', parentId: node.id });
                    setOpen(node.id, true);
                  }}
                  className="flex items-center gap-1 py-1 text-xs text-gray-600 hover:text-gray-300"
                  style={{ paddingLeft: (depth + 1) * 14 + 24 }}
                >
                  <FolderPlus size={12} /> folder
                </button>
              )}
            </div>
          ) : null}
        </div>
      );
    });

  const atDepthLimit = (parentId: string | null) =>
    depthOf(parentId) + 1 >= MAX_FOLDER_DEPTH;

  // Where the toolbar's "New file" lands: the folder of the open file, or the
  // project root when nothing is open (a file may sit at the project root).
  const targetFolderId = React.useMemo(() => {
    if (!selectedSlug) {
      return root.id;
    }

    const walk = (nodes: readonly CodebaseNode[]): string | null => {
      for (const node of nodes) {
        if (node.files.some((file) => file.slug === selectedSlug)) {
          return node.id;
        }
        const deeper = walk(node.children);
        if (deeper) {
          return deeper;
        }
      }
      return null;
    };

    return walk(root.children) ?? root.id;
  }, [selectedSlug, root]);

  const menuFolder = menu && menu.target.kind === 'folder' ? menu.target.node : null;
  const menuFile = menu && menu.target.kind === 'file' ? menu.target : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-white/10 px-2 py-2">
        <button
          type="button"
          disabled={working || busy}
          onClick={() => setCreating({ kind: 'file', parentId: targetFolderId })}
          className="flex items-center gap-1 rounded px-1.5 py-1 text-xs text-gray-300 hover:bg-white/10 hover:text-white disabled:opacity-40"
          title={
            selectedSlug
              ? 'New file beside the open file'
              : 'New file at the project root'
          }
        >
          <FilePlus2 size={14} /> New file
        </button>
        <button
          type="button"
          disabled={working || busy}
          onClick={() => setCreating({ kind: 'folder', parentId: root.id })}
          className="flex items-center gap-1 rounded px-1.5 py-1 text-xs text-gray-300 hover:bg-white/10 hover:text-white disabled:opacity-40"
          title="New folder in this project"
        >
          <FolderPlus size={14} /> New folder
        </button>
        {working ? <Loader2 size={13} className="animate-spin text-gray-500" /> : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 py-1">
        {/* Inline naming at the project root. */}
        {creating?.parentId === root.id && creating.kind === 'folder' ? (
          <NameInput
            placeholder="New folder name"
            indent={0}
            disabled={working}
            onSubmit={(value) => submitFolder(root.id, value)}
            onCancel={() => setCreating(null)}
          />
        ) : null}
        {creating?.parentId === root.id && creating.kind === 'file' ? (
          <NameInput
            placeholder="New file name, e.g. index.ts"
            indent={0}
            disabled={working}
            onSubmit={(value) => submitFile(root.id, value)}
            onCancel={() => setCreating(null)}
          />
        ) : null}

        {root.files.map((file) => {
          const fileRenaming = renaming?.kind === 'file' && renaming.id === file.id;

          return (
            <div key={file.id}>
              <div
                className={`${rowClass} ${
                  file.slug === selectedSlug
                    ? 'bg-blue-500/15 text-white'
                    : 'text-gray-400 hover:bg-white/5'
                }`}
                onContextMenu={(event) =>
                  openMenu(event, { kind: 'file', file, parentId: root.id })
                }
              >
                <button
                  type="button"
                  onClick={() => onOpen(file.slug)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pl-6"
                >
                  <FileCode size={14} className="shrink-0 opacity-70" />
                  <span className="truncate">{file.title}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Actions for ${file.title}`}
                  onClick={(event) => openMenu(event, { kind: 'file', file, parentId: root.id })}
                  className={iconButton}
                >
                  <MoreHorizontal size={15} />
                </button>
              </div>

              {fileRenaming ? (
                <NameInput
                  placeholder="File name"
                  initial={file.title}
                  indent={0}
                  disabled={working}
                  onSubmit={(value) =>
                    submitRename({ kind: 'file', id: file.id, name: file.title }, value)
                  }
                  onCancel={() => setRenaming(null)}
                />
              ) : null}
            </div>
          );
        })}

        {root.children.length === 0 && root.files.length === 0 && !creating ? (
          <p className="px-2 py-6 text-center text-xs text-gray-500">
            This project is empty. Add a file or a folder to get started.
          </p>
        ) : (
          renderNodes(root.children, 0)
        )}

        {error ? <p className="px-2 py-2 text-xs text-red-300">{error}</p> : null}
      </div>

      {menu ? (
        <div
          className="fixed z-50 w-44 rounded-lg border border-white/10 bg-gray-900 py-1 shadow-2xl"
          style={{ left: menu.x, top: menu.y }}
          onClick={(event) => event.stopPropagation()}
        >
          {menuFolder ? (
            <>
              <MenuItem
                icon={<FilePlus2 size={14} />}
                label="New file"
                onClick={() => {
                  setCreating({ kind: 'file', parentId: menuFolder.id });
                  setOpen(menuFolder.id, true);
                  setMenu(null);
                }}
              />
              <MenuItem
                icon={<FolderPlus size={14} />}
                label="New folder"
                disabled={atDepthLimit(menuFolder.id)}
                onClick={() => {
                  setCreating({ kind: 'folder', parentId: menuFolder.id });
                  setOpen(menuFolder.id, true);
                  setMenu(null);
                }}
              />
              <MenuItem
                icon={<Pencil size={14} />}
                label="Rename"
                onClick={() => {
                  setRenaming({ kind: 'folder', id: menuFolder.id, name: menuFolder.name });
                  setMenu(null);
                }}
              />
              <MenuItem
                icon={<Trash2 size={14} />}
                label="Delete…"
                danger
                onClick={() => {
                  setPendingDelete(menu.target);
                  setMenu(null);
                }}
              />
            </>
          ) : menuFile ? (
            <>
              <MenuItem
                icon={<Pencil size={14} />}
                label="Rename"
                onClick={() => {
                  setRenaming({ kind: 'file', id: menuFile.file.id, name: menuFile.file.title });
                  setMenu(null);
                }}
              />
              <MenuItem
                icon={<Trash2 size={14} />}
                label="Delete…"
                danger
                onClick={() => {
                  setPendingDelete(menuFile);
                  setMenu(null);
                }}
              />
            </>
          ) : null}
        </div>
      ) : null}

      {pendingDelete ? (
        <DeleteDialog
          target={pendingDelete}
          working={working}
          error={error}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => submitDelete(pendingDelete)}
        />
      ) : null}
    </div>
  );
};

/**
 * The inline naming input used for creation and rename. Enter submits, Escape
 * cancels, and losing focus submits a changed value (or cancels when it is
 * empty/unchanged). The `settled` ref makes sure Enter followed by the blur it
 * causes submits exactly once — otherwise the second call would create a
 * duplicate and come back as "already exists".
 */
const NameInput: React.FC<{
  placeholder: string;
  initial?: string;
  indent: number;
  disabled?: boolean;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}> = ({ placeholder, initial = '', indent, disabled, onSubmit, onCancel }) => {
  const settled = React.useRef(false);

  const settle = (raw: string) => {
    if (settled.current) {
      return;
    }

    const value = raw.trim();
    if (value && value !== initial) {
      settled.current = true;
      onSubmit(value);
      return;
    }

    if (!value) {
      settled.current = true;
      onCancel();
    }
  };

  return (
    <div className="py-0.5" style={{ paddingLeft: indent * 14 + 20 }}>
      <input
        autoFocus
        defaultValue={initial}
        placeholder={placeholder}
        disabled={disabled}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            // Empty stays open: the user is still typing.
            settle(event.currentTarget.value);
          }
          if (event.key === 'Escape') {
            settled.current = true;
            onCancel();
          }
        }}
        onBlur={(event) => settle(event.currentTarget.value)}
        className="w-full rounded border border-blue-500/60 bg-gray-950 px-2 py-1 text-sm text-white outline-none"
      />
    </div>
  );
};

const MenuItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}> = ({ icon, label, onClick, danger, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${
      danger ? 'text-red-300 hover:bg-red-500/10' : 'text-gray-300 hover:bg-white/5 hover:text-white'
    }`}
  >
    {icon}
    {label}
  </button>
);

const DeleteDialog: React.FC<{
  target: Target;
  working: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ target, working, error, onCancel, onConfirm }) => {
  const isFolder = target.kind === 'folder';
  const totals = isFolder ? subtreeTotals(target.node) : { folders: 0, files: 1 };
  const name = isFolder ? target.node.name : target.file.title;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-gray-900 p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-white">Delete “{name}”?</h2>
        <p className="mt-2 text-sm text-gray-400">
          {isFolder
            ? `This deletes ${totals.files} ${totals.files === 1 ? 'file' : 'files'} and ${totals.folders} ${
                totals.folders === 1 ? 'folder' : 'folders'
              }, including everything nested inside. It cannot be undone.`
            : 'This deletes the file. It cannot be undone.'}
        </p>

        {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={working}
            className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2.5 font-medium text-gray-300 transition-colors hover:bg-gray-700 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={working}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-red-500 disabled:opacity-50"
          >
            {working ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            Delete
          </button>
        </div>
      </div>
    </div>
  );
};

function findNode(nodes: readonly CodebaseNode[], id: string): CodebaseNode | null {
  for (const node of nodes) {
    if (node.id === id) {
      return node;
    }
    const found = findNode(node.children, id);
    if (found) {
      return found;
    }
  }
  return null;
}

export default CodebaseExplorer;
