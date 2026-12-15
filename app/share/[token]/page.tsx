// The public read-only view of a shared folder. No auth call on purpose: the
// token in the URL is the capability, and `getSharedFolder` is the only thing
// that touches the database. Names only — file content lives behind each
// file's own /snippets/<slug> page.
import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Folder as FolderIcon, Lock } from 'lucide-react';

import LanguageIcon from '@/components/LanguageIcon';
import { getSharedFolder, type SharedFolder } from '@/lib/sharedFolder';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ token: string }>;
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

const SharedFolderPage = async ({ params }: PageProps) => {
  const { token } = await params;
  const folder = await getSharedFolder(token);

  if (!folder) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="mb-8">
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-gray-400">
          <Lock size={12} /> Shared folder · read-only
        </p>
        <h1 className="text-3xl font-bold text-white">{folder.name}</h1>
        <p className="mt-2 text-sm text-gray-400">
          Anyone with this link can see the names below. A file&apos;s code opens from its own page.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-gray-900/50 p-5">
        <FolderBlock folder={folder} depth={0} />
      </div>
    </div>
  );
};

const FolderBlock: React.FC<{ folder: SharedFolder; depth: number }> = ({ folder, depth }) => {
  const isRoot = depth === 0;
  const empty = folder.folders.length === 0 && folder.files.length === 0;

  return (
    <div className={isRoot ? '' : 'mt-2'} style={{ marginLeft: depth === 0 ? 0 : 14 }}>
      {isRoot ? null : (
        <p className="mb-1 flex items-center gap-1.5 py-1 text-sm font-medium text-gray-200">
          <FolderIcon size={15} className="text-blue-400" />
          {folder.name}
        </p>
      )}

      {empty && isRoot ? <p className="text-sm text-gray-500">This folder is empty.</p> : null}

      <ul className="space-y-1">
        {folder.files.map((file) => (
          <li key={file.slug}>
            <Link
              href={`/snippets/${file.slug}`}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-gray-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              <LanguageIcon language={file.language} size={16} />
              <span className="truncate">{file.title}</span>
            </Link>
          </li>
        ))}
      </ul>

      {folder.folders.map((child) => (
        <FolderBlock key={child.name + child.folders.length + child.files.length} folder={child} depth={depth + 1} />
      ))}
    </div>
  );
};

export default SharedFolderPage;
