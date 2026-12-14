// app/folders/[id]/page.tsx (Server Component) — one folder of the tree.
import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { auth } from '@clerk/nextjs/server';

import LibraryList from '@/components/LibraryList';
import { getFolderBreadcrumb, getFolderById, listFolders } from '@/lib/actions/folders';
import { getAllSnippets } from '@/lib/actions/snipets';

interface PageProps {
  params: Promise<{ id: string }>;
}

// Session-scoped page: never prerender it against a missing session.
export const dynamic = 'force-dynamic';

// Runs before the page's redirect check can fire, and leaks nothing: the lookup
// is ownership-scoped, so a missing session only ever yields a generic title.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const result = await getFolderById(id);

  return {
    title: result.success ? `${result.data.name} · My Library` : 'Folder not found',
  };
}

const FolderPage = async ({ params }: PageProps) => {
  // Resource-based auth check: no session means a redirect to sign-in.
  await auth.protect();

  const { id } = await params;

  // Ownership is in the query, so another user's id is indistinguishable from a
  // deleted one.
  const folderResult = await getFolderById(id);
  if (!folderResult.success) {
    notFound();
  }

  const breadcrumbResult = await getFolderBreadcrumb(id);
  const breadcrumb = breadcrumbResult.success ? breadcrumbResult.data : [];

  const foldersResult = await listFolders();
  const allFolders = foldersResult.success ? foldersResult.data : [];
  const children = allFolders.filter((folder) => folder.parent_id === id);

  const snippetsResult = await getAllSnippets(id);
  const snippets = snippetsResult.success ? snippetsResult.data : [];

  return (
    <LibraryList
      breadcrumb={breadcrumb}
      folders={children}
      snippets={snippets}
      allFolders={allFolders}
      currentFolderId={id}
      emptyLabel={`Nothing in ${folderResult.data.name} yet`}
    />
  );
};

export default FolderPage;
