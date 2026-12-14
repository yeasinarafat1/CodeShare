// app/snippets/page.tsx (Server Component) — "My Library", root of the tree.
import React from 'react';
import { auth } from '@clerk/nextjs/server';

import LibraryList from '@/components/LibraryList';
import { listFolders } from '@/lib/actions/folders';
import { getAllSnippets } from '@/lib/actions/snipets';

// Session-scoped page: never prerender it against a missing session.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'My Library · CodeShare' };

const SnippetsPage = async () => {
  // Resource-based auth check: the tree is never rendered without a session.
  await auth.protect();

  const foldersResult = await listFolders();
  const allFolders = foldersResult.success ? foldersResult.data : [];

  // Unfiled snippets only: filed ones live in their folder's page.
  const snippetsResult = await getAllSnippets(null);
  const snippets = snippetsResult.success ? snippetsResult.data : [];

  const rootFolders = allFolders.filter((folder) => folder.parent_id === null);

  return (
    <LibraryList
      breadcrumb={[]}
      folders={rootFolders}
      snippets={snippets}
      allFolders={allFolders}
      currentFolderId={null}
      emptyLabel="Your library is empty"
    />
  );
};

export default SnippetsPage;
