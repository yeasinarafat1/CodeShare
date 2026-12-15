'use client';

// The Codebase tab's first screen: one card per project (a root folder). A card
// opens the workspace; rename, delete and "New project" are inline here so the
// list never leaves the page.
import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Folder,
  FolderPlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';

import { createFolder, deleteFolderWithFiles, renameFolder } from '@/lib/actions/folders';
import type { ProjectSummary } from '@/lib/codebase';

interface ProjectListProps {
  projects: ProjectSummary[];
  /** Shown above the grid, e.g. when a ?project= id no longer resolves. */
  notice?: string | null;
}

const iconButton =
  'rounded p-1.5 text-gray-400 transition-colors hover:bg-white/10 hover:text-white';

const ProjectList: React.FC<ProjectListProps> = ({ projects, notice }) => {
  const router = useRouter();

  const [creating, setCreating] = React.useState(false);
  const [renaming, setRenaming] = React.useState<{ id: string; name: string } | null>(null);
  const [menu, setMenu] = React.useState<{ x: number; y: number; project: ProjectSummary } | null>(null);
  const [deleting, setDeleting] = React.useState<ProjectSummary | null>(null);
  const [confirmName, setConfirmName] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [working, setWorking] = React.useState(false);

  React.useEffect(() => {
    if (!menu) {
      return;
    }
    const close = () => setMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const run = async (work: () => Promise<string | null>) => {
    setWorking(true);
    setError(null);
    try {
      const message = await work();
      if (message) {
        setError(message);
        return false;
      }
      router.refresh();
      return true;
    } finally {
      setWorking(false);
    }
  };

  const create = async (name: string) => {
    const ok = await run(async () => {
      const result = await createFolder({ name, parentId: null });
      return result.success ? null : result.error;
    });
    if (ok) {
      setCreating(false);
    }
  };

  const rename = async (project: ProjectSummary, name: string) => {
    const next = name.trim();
    if (!next || next === project.name) {
      setRenaming(null);
      return;
    }
    const ok = await run(async () => {
      const result = await renameFolder(project.id, next);
      return result.success ? null : result.error;
    });
    if (ok) {
      setRenaming(null);
    }
  };

  const remove = async (project: ProjectSummary) => {
    const ok = await run(async () => {
      const result = await deleteFolderWithFiles(project.id);
      return result.success ? null : result.error;
    });
    if (ok) {
      setDeleting(null);
      setConfirmName('');
    }
  };

  const openMenu = (event: React.MouseEvent, project: ProjectSummary) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ x: event.clientX, y: event.clientY, project });
  };

  return (
    <div>
      {notice ? (
        <p className="mb-5 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm text-gray-400">
          {notice}
        </p>
      ) : null}

      {error ? <p className="mb-4 text-sm text-red-300">{error}</p> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((project) => (
          <div
            key={project.id}
            className="group relative rounded-2xl border border-white/10 bg-white/5 transition-colors hover:border-blue-500/30 hover:bg-white/[0.07]"
          >
            {renaming?.id === project.id ? (
              <div className="p-5">
                <input
                  autoFocus
                  defaultValue={project.name}
                  disabled={working}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      rename(project, event.currentTarget.value);
                    }
                    if (event.key === 'Escape') {
                      setRenaming(null);
                    }
                  }}
                  onBlur={(event) => {
                    const value = event.currentTarget.value.trim();
                    if (value && value !== project.name) {
                      rename(project, value);
                    } else {
                      setRenaming(null);
                    }
                  }}
                  className="w-full rounded border border-blue-500/60 bg-gray-950 px-2 py-1.5 text-sm text-white outline-none"
                />
              </div>
            ) : (
              <Link
                href={`/?tab=codebase&project=${project.id}`}
                className="block p-5 pr-12"
                onContextMenu={(event) => openMenu(event, project)}
              >
                <Folder size={20} className="mb-3 text-blue-400" />
                <p className="truncate font-semibold text-white">{project.name}</p>
                <p className="mt-1 text-sm text-gray-400">
                  {project.files} {project.files === 1 ? 'file' : 'files'} · {project.folders}{' '}
                  {project.folders === 1 ? 'folder' : 'folders'}
                </p>
              </Link>
            )}

            {renaming?.id === project.id ? null : (
              <button
                type="button"
                aria-label={`Actions for ${project.name}`}
                onClick={(event) => openMenu(event, project)}
                className={`${iconButton} absolute right-3 top-3`}
              >
                <MoreHorizontal size={16} />
              </button>
            )}
          </div>
        ))}

        {/* New project: the tile itself becomes the input. */}
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02]">
          {creating ? (
            <div className="p-5">
              <input
                autoFocus
                placeholder="Project name"
                disabled={working}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    const value = event.currentTarget.value.trim();
                    if (value) {
                      create(value);
                    }
                  }
                  if (event.key === 'Escape') {
                    setCreating(false);
                  }
                }}
                onBlur={(event) => {
                  const value = event.currentTarget.value.trim();
                  if (value) {
                    create(value);
                  } else {
                    setCreating(false);
                  }
                }}
                className="w-full rounded border border-blue-500/60 bg-gray-950 px-2 py-1.5 text-sm text-white outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex h-full w-full flex-col items-start gap-3 p-5 text-left text-gray-400 transition-colors hover:text-white"
            >
              <FolderPlus size={20} />
              <span className="font-medium">New project</span>
              <span className="text-sm text-gray-500">A folder at the top level.</span>
            </button>
          )}
        </div>
      </div>

      {projects.length === 0 && !creating ? (
        <p className="mt-6 text-sm text-gray-500">
          No projects yet — create one to start adding files to it.
        </p>
      ) : null}

      <p className="mt-8 text-xs text-gray-500">
        Anyone with a file&apos;s link can view it. Projects keep your files organised; they do not make them
        private.
      </p>

      {menu ? (
        <div
          className="fixed z-50 w-40 rounded-lg border border-white/10 bg-gray-900 py-1 shadow-2xl"
          style={{ left: menu.x, top: menu.y }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              setRenaming({ id: menu.project.id, name: menu.project.name });
              setMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-300 hover:bg-white/5 hover:text-white"
          >
            <Pencil size={14} /> Rename
          </button>
          <button
            type="button"
            onClick={() => {
              setDeleting(menu.project);
              setConfirmName('');
              setError(null);
              setMenu(null);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-300 hover:bg-red-500/10"
          >
            <Trash2 size={14} /> Delete…
          </button>
        </div>
      ) : null}

      {deleting ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-gray-900 p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-white">Delete project “{deleting.name}”?</h2>
            <p className="mt-2 text-sm text-gray-400">
              This deletes {deleting.files} {deleting.files === 1 ? 'file' : 'files'} and {deleting.folders}{' '}
              {deleting.folders === 1 ? 'folder' : 'folders'}, including everything nested inside. It cannot be
              undone.
            </p>

            <label className="mt-4 block text-sm text-gray-300">
              Type <span className="font-semibold text-white">{deleting.name}</span> to confirm
              <input
                autoFocus
                value={confirmName}
                onChange={(event) => setConfirmName(event.target.value)}
                disabled={working}
                className="mt-2 w-full rounded border border-white/15 bg-gray-950 px-3 py-2 text-sm text-white outline-none focus:border-red-500/60"
              />
            </label>

            {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeleting(null);
                  setConfirmName('');
                }}
                disabled={working}
                className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-4 py-2.5 font-medium text-gray-300 transition-colors hover:bg-gray-700 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => remove(deleting)}
                disabled={
                  working ||
                  confirmName.trim().toLowerCase() !== deleting.name.trim().toLowerCase()
                }
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 font-medium text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {working ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                Delete project
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default ProjectList;
