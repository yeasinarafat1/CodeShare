// app/page.tsx (Server Component) — Home: the file list and the codebase.
import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { auth } from '@clerk/nextjs/server';

import HomeTabs from '@/components/HomeTabs';
import SnipetCard from '@/components/SnipetCard';
import CodebaseWorkspace from '@/components/CodebaseWorkspace';
import ProjectList from '@/components/ProjectList';
import { listFolders } from '@/lib/actions/folders';
import {
  getAllSnippets,
  getSavedSnippetsWithDetails,
  getSnippetForEdit,
  listSnippetTree,
} from '@/lib/actions/snipets';
import { listProjects, projectOfFile, projectTree, toOpenFile } from '@/lib/codebase';

// Session-scoped page: never prerender it against a missing session.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'CodeShare' };

interface PageProps {
  searchParams: Promise<{ tab?: string; file?: string; project?: string }>;
}

// Same shapes the actions use: both values from the URL are validated before
// any query runs.
const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HomePage = async ({ searchParams }: PageProps) => {
  // Resource-based auth check: no session means a redirect to sign-in before
  // anything is fetched.
  await auth.protect();

  const { tab, file, project } = await searchParams;
  const activeTab = tab === 'codebase' ? 'codebase' : 'snippets';

  // The codebase view rewrites its own chrome: inside a project the hero and
  // the page padding are what the editor needs, so they are dropped there.
  if (activeTab === 'codebase') {
    return <CodebaseView project={project} slug={file} />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <PageHeader />
      <HomeTabs active="snippets" />
      <SnippetsTab />
    </div>
  );
};

const PageHeader = () => (
  <header className="mb-8">
    <h1 className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">
      Where your ideas take shape.
    </h1>
    <p className="text-gray-400 mt-3">Loose snippets, saved snippets, and your projects.</p>
  </header>
);

/** Files with no folder, plus everything the user saved. */
const SnippetsTab = async () => {
  // `null` = unfiled only: a filed snippet belongs to the Codebase tab.
  const unfiledResult = await getAllSnippets(null);
  const unfiled = unfiledResult.success && unfiledResult.data ? unfiledResult.data : [];

  const savedResult = await getSavedSnippetsWithDetails();
  const saved = savedResult.success && savedResult.data ? savedResult.data : [];

  return (
    <div className="space-y-12">
      <section>
        <h2 className="text-xl font-semibold text-white mb-1">Unfiled snippets</h2>
        <p className="text-sm text-gray-400 mb-5">
          {unfiled.length === 0
            ? 'Nothing here — every snippet you have is in a folder.'
            : `${unfiled.length} ${unfiled.length === 1 ? 'snippet' : 'snippets'} with no folder`}
        </p>

        {unfiled.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 px-6 py-12 text-center">
            <p className="text-gray-300 font-medium mb-1">No unfiled snippets</p>
            <p className="text-gray-500 text-sm">
              Your files live in folders — open the Codebase tab to browse them.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {unfiled.map((snippet) => (
              <SnipetCard key={snippet.id} snippet={snippet} showActions />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-xl font-semibold text-white mb-1">Saved snippets</h2>
        <p className="text-sm text-gray-400 mb-5">
          {saved.length === 0
            ? 'Open a shared snippet and press Save to keep it here.'
            : `${saved.length} saved for later`}
        </p>

        {saved.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 px-6 py-12 text-center">
            <p className="text-gray-300 font-medium mb-1">No saved snippets yet</p>
            <p className="text-gray-500 text-sm">Bookmarked snippets show up in this list.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {saved.map((snippet) => (
              <SnipetCard key={snippet.id} snippet={snippet} showActions={false} showUnsave />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

/**
 * Codebase tab: no `project` = the project list; with one = the tree and editor
 * for that project. Code is fetched only for the file in the URL, and only when
 * that file really lives inside the open project.
 */
const CodebaseView = async ({ project, slug }: { project?: string; slug?: string }) => {
  const foldersResult = await listFolders();
  const folders = foldersResult.success && foldersResult.data ? foldersResult.data : [];

  const filesResult = await listSnippetTree();
  const files = filesResult.success && filesResult.data ? filesResult.data : [];

  const projects = listProjects(folders, files);

  const tree =
    project && UUID_PATTERN.test(project) ? projectTree(folders, files, project) : null;

  if (!tree) {
    // A missing, foreign or deleted project is indistinguishable from no project
    // at all: same list, one neutral line of text.
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <PageHeader />
        <HomeTabs active="codebase" />
        <ProjectList
          projects={projects}
          notice={project ? 'That project is gone. Pick another one.' : null}
        />
      </div>
    );
  }

  const opened =
    slug && SLUG_PATTERN.test(slug) ? await getSnippetForEdit(slug) : { success: false as const };

  // A hand-edited ?file= must not pull a file out of another project.
  const initialFile =
    opened.success && projectOfFile(folders, opened.data) === tree.id
      ? toOpenFile(opened.data)
      : null;

  // Project view: one compact bar, then the workspace across the full width.
  return (
    <div className="px-3 py-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Link
          href="/?tab=codebase"
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm text-gray-300 hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft size={14} /> Projects
        </Link>
        <span className="truncate text-sm font-semibold text-white">{tree.name}</span>
        <HomeTabs active="codebase" compact />
        <span className="ml-auto hidden text-xs text-gray-500 sm:inline">
          Anyone with a file&apos;s link can view it
        </span>
      </div>

      <CodebaseWorkspace
        project={{ id: tree.id, name: tree.name }}
        root={tree}
        folders={folders.map(({ id, name, parent_id }) => ({ id, name, parent_id }))}
        initialFile={initialFile}
      />
    </div>
  );
};

export default HomePage;
