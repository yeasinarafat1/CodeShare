// The public read-only view of a shared folder: the same two-pane layout as
// the owner's Codebase tab, with every modification absent. No auth call on
// purpose — the token in the URL is the capability, `getSharedFolder` and
// `readSharedFile` are the only things that touch the database.
import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import SharedWorkspace from '@/components/SharedWorkspace';
import { getSharedFolder, readSharedFile } from '@/lib/sharedFolder';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ file?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const folder = await getSharedFolder(token);

  return {
    title: folder ? `${folder.name} · Shared on CodeShare` : 'Shared folder not found',
    // A share link is for people who were sent it, not for search engines.
    robots: { index: false, follow: false },
  };
}

const SharedFolderPage = async ({ params, searchParams }: PageProps) => {
  const { token } = await params;
  const { file } = await searchParams;

  const root = await getSharedFolder(token);
  if (!root) {
    notFound();
  }

  // The deep-linked file is read server-side so the first paint already has it;
  // a slug outside this folder reads as null and the viewer just asks to pick.
  const opened = file ? await readSharedFile(token, file) : null;
  const initialFile = file && opened ? { slug: file, ...opened } : null;

  return (
    <div className="px-3 py-4">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <h1 className="text-sm font-semibold text-white">{root.name}</h1>
        <span className="text-xs text-gray-500">
          Shared folder · read-only · anyone with this link can read these files
        </span>
      </div>

      <SharedWorkspace token={token} root={root} initialFile={initialFile} />
    </div>
  );
};

export default SharedFolderPage;
