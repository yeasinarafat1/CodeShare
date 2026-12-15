// app/page.tsx (Server Component) — Home: the file list and the codebase.
import React from 'react';
import Link from 'next/link';
import { ArrowLeft, FolderOpen } from 'lucide-react';
import { auth } from '@clerk/nextjs/server';

import HomeTabs from '@/components/HomeTabs';
import SearchBox from '@/components/SearchBox';
import SnipetCard from '@/components/SnipetCard';
import CodebaseWorkspace from '@/components/CodebaseWorkspace';
import ProjectList from '@/components/ProjectList';
import ShareButton from '@/components/ShareButton';
import { listFolders } from '@/lib/actions/folders';
import {
  getAllSnippets,
  getSavedSnippetsWithDetails,
  getSnippetForEdit,
  listSnippetTree,
  searchFolders,
  searchSnippets,
} from '@/lib/actions/snipets';
import { listProjects, pathTo, projectOfFile, projectTree, toOpenFile } from '@/lib/codebase';

// Session-scoped page: never prerender it against a missing session.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'CodeShare' };

type SearchValue = string | string[] | undefined;

interface PageProps {
  searchParams: Promise<{
    tab?: SearchValue;
    file?: SearchValue;
    project?: SearchValue;
    q?: SearchValue;
  }>;
}

/** Repeated params (?q=a&q=b) arrive as arrays; use the first value. */
const firstValue = (value: SearchValue): string | undefined =>
  Array.isArray(value) ? value[0] : value;

// Same shapes the actions use: both values from the URL are validated before
// any query runs.
const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HomePage = async ({ searchParams }: PageProps) => {
  // Resource-based auth check: no session means a redirect to sign-in before
  // anything is fetched.
  await auth.protect();

  const raw = await searchParams;
  const tab = firstValue(raw.tab);
  const file = firstValue(raw.file);
  const project = firstValue(raw.project);
  const activeTab = tab === 'codebase' ? 'codebase' : 'snippets';
  const query = (firstValue(raw.q) ?? '').trim();

  // A query takes over the body of whichever tab is active; the tab links drop
  // it, so one click returns to the normal view.
  if (query.length > 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <PageHeader tab={activeTab} initialQuery={query} />
        <HomeTabs active={activeTab} />
        <SearchResults q={query} tab={activeTab} />
      </div>
    );
  }

  // The codebase view rewrites its own chrome: inside a project the hero and
  // the page padding are what the editor needs, so they are dropped there.
  if (activeTab === 'codebase') {
    return <CodebaseView project={project} slug={file} />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <PageHeader tab="snippets" />
      <HomeTabs active="snippets" />
      <SnippetsTab />
    </div>
  );
};

const PageHeader = ({
  tab,
  initialQuery,
}: {
  tab: 'snippets' | 'codebase';
  initialQuery?: string;
}) => (
  <header className="mb-8">
    <h1 className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">
      Where your ideas take shape.
    </h1>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
      <p className="text-gray-400">Loose snippets, saved snippets, and your projects.</p>
      <SearchBox initialQuery={initialQuery ?? ''} tab={tab} />
    </div>
  </header>
);

/** A failed read is not an empty result: say so and offer a retry. */
const LoadError = ({ message, retryHref }: { message: string; retryHref: string }) => (
  <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-6 py-12 text-center">
    <p className="font-medium text-red-200">{message}</p>
    <a
      href={retryHref}
      className="mt-3 inline-block rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white transition-colors hover:bg-white/10"
    >
      Try again
    </a>
  </div>
);

/** One box, everything the user owns: snippets by title or code, folders by name. */
const SearchResults = async ({
  q,
  tab,
}: {
  q: string;
  tab: 'snippets' | 'codebase';
}) => {
  if (q.length < 2) {
    return (
      <p className="text-gray-400">Type at least two characters to search.</p>
    );
  }

  const [snippetsResult, foldersResult, allFoldersResult] = await Promise.all([
    searchSnippets(q),
    searchFolders(q),
    listFolders(),
  ]);

  if (!snippetsResult.success || !foldersResult.success || !allFoldersResult.success) {
    return (
      <LoadError
        message="We could not load your search results."
        retryHref={`/?tab=${tab}&q=${encodeURIComponent(q)}`}
      />
    );
  }

  const snippets = snippetsResult.data;
  const folders = foldersResult.data;
  const allFolders = allFoldersResult.data;

  const folderHits = folders.map((folder) => {
    const chain = pathTo(allFolders, folder.id);
    const project = chain[0];
    return {
      id: folder.id,
      label: chain.map((part) => part.name).join(' / '),
      href: project ? `/?tab=codebase&project=${project.id}` : '/?tab=codebase',
    };
  });

  const empty = folderHits.length === 0 && snippets.length === 0;

  return (
    <div className="space-y-10">
      <p className="text-sm text-gray-400">
        Results for <span className="font-semibold text-white">“{q}”</span> —{' '}
        {folderHits.length} {folderHits.length === 1 ? 'folder' : 'folders'}, {snippets.length}{' '}
        {snippets.length === 1 ? 'snippet' : 'snippets'}.
      </p>

      {empty ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-white/5 px-6 py-12 text-center">
          <p className="text-gray-300 font-medium">Nothing matches “{q}”.</p>
          <p className="text-gray-500 text-sm mt-1">
            Try a file name, part of a title, a folder name, or a line of code.
          </p>
        </div>
      ) : null}

      {folderHits.length > 0 ? (
        <section>
          <h2 className="text-xl font-semibold text-white mb-4">Folders &amp; projects</h2>
          <ul className="space-y-2">
            {folderHits.map((hit) => (
              <li key={hit.id}>
                <Link
                  href={hit.href}
                  className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-gray-200 transition-colors hover:border-blue-500/30 hover:bg-white/10"
                >
                  <FolderOpen size={16} className="shrink-0 text-blue-400" />
                  <span className="truncate">{hit.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {snippets.length > 0 ? (
        <section>
          <h2 className="text-xl font-semibold text-white mb-4">Snippets</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {snippets.map((snippet) => (
              <SnipetCard key={snippet.id} snippet={snippet} showActions />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};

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
  const filesResult = await listSnippetTree();

  if (!foldersResult.success || !filesResult.success) {
    // A failed read must not look like "That project is gone".
    const retryHref =
      project && UUID_PATTERN.test(project)
        ? `/?tab=codebase&project=${project}`
        : '/?tab=codebase';
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <PageHeader tab="codebase" />
        <HomeTabs active="codebase" />
        <LoadError message="We could not load your projects just now." retryHref={retryHref} />
      </div>
    );
  }

  const folders = foldersResult.data;
  const files = filesResult.data;

  const projects = listProjects(folders, files);

  const tree =
    project && UUID_PATTERN.test(project) ? projectTree(folders, files, project) : null;

  if (!tree) {
    // A missing, foreign or deleted project is indistinguishable from no project
    // at all: same list, one neutral line of text.
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <PageHeader tab="codebase" />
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
        <div className="ml-auto flex items-center gap-3">
          <SearchBox tab="codebase" compact />
          <ShareButton projectId={tree.id} projectName={tree.name} />
          <span className="hidden text-xs text-gray-500 lg:inline">
            Anyone with the link can read this project
          </span>
        </div>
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
