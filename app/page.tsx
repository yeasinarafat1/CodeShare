// app/page.tsx (Server Component) — Home: the file list and the codebase.
import React from 'react';
import { auth } from '@clerk/nextjs/server';

import HomeTabs from '@/components/HomeTabs';
import SnipetCard from '@/components/SnipetCard';
import CodebaseWorkspace from '@/components/CodebaseWorkspace';
import { listFolders } from '@/lib/actions/folders';
import {
  getAllSnippets,
  getSavedSnippetsWithDetails,
  getSnippetForEdit,
  listSnippetTree,
} from '@/lib/actions/snipets';
import { buildTree, toOpenFile } from '@/lib/codebase';

// Session-scoped page: never prerender it against a missing session.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'CodeShare' };

interface PageProps {
  searchParams: Promise<{ tab?: string; file?: string }>;
}

// Same shape the actions use; a slug from the URL is validated before any query.
const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const HomePage = async ({ searchParams }: PageProps) => {
  // Resource-based auth check: no session means a redirect to sign-in before
  // anything is fetched.
  await auth.protect();

  const { tab, file } = await searchParams;
  const activeTab = tab === 'codebase' ? 'codebase' : 'snippets';

  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <header className="mb-8">
        <h1 className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400">
          Where your ideas take shape.
        </h1>
        <p className="text-gray-400 mt-3">Loose snippets, saved snippets, and your folder tree.</p>
      </header>

      <HomeTabs active={activeTab} />

      {activeTab === 'snippets' ? <SnippetsTab /> : <CodebaseTab slug={file} />}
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

/** The tree and the editor. Code is fetched only for the file in the URL. */
const CodebaseTab = async ({ slug }: { slug?: string }) => {
  const foldersResult = await listFolders();
  const folders = foldersResult.success && foldersResult.data ? foldersResult.data : [];

  const treeResult = await listSnippetTree();
  const tree = buildTree(folders, treeResult.success && treeResult.data ? treeResult.data : []);

  const initialFile =
    slug && SLUG_PATTERN.test(slug) ? await getSnippetForEdit(slug) : { success: false as const };

  return (
    <CodebaseWorkspace
      tree={tree}
      folders={folders.map(({ id, name, parent_id }) => ({ id, name, parent_id }))}
      initialFile={initialFile.success ? toOpenFile(initialFile.data) : null}
    />
  );
};

export default HomePage;
