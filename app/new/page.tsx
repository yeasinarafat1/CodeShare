// app/new/page.tsx (Server Component)
import React from 'react';
import { auth } from '@clerk/nextjs/server';

import SnippetEditor from '@/components/SnippetEditor';
import { listFolders } from '@/lib/actions/folders';

interface PageProps {
  searchParams: Promise<{ folder?: string }>;
}

const NewSnippetPage = async ({ searchParams }: PageProps) => {
  // Resource-based auth check: the editor is never rendered without a session.
  await auth.protect();

  const { folder } = await searchParams;
  const foldersResult = await listFolders();
  const folders = foldersResult.success ? foldersResult.data : [];

  // The ?folder= value is only trusted if it is one of the user's own folders.
  const initialFolderId =
    folder && folders.some((item) => item.id === folder) ? folder : null;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <SnippetEditor folders={folders} initialFolderId={initialFolderId} />
    </div>
  );
};

export default NewSnippetPage;
