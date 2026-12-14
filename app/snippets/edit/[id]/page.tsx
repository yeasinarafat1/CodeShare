// app/snippets/edit/[id]/page.tsx (Server Component)
import React from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { auth } from '@clerk/nextjs/server';

import SnippetEditor from '@/components/SnippetEditor';
import { listFolders } from '@/lib/actions/folders';
import { getSnippetForEdit } from '@/lib/actions/snipets';

interface PageProps {
  params: Promise<{
    id: string;
  }>;
}

const EditSnippetPage = async ({ params }: PageProps) => {
  // Resource-based auth check: editing always needs a session. Ownership is a
  // separate question, answered by the scoped query below.
  await auth.protect();

  const { id: slug } = await params;

  // Owner-only read: someone else's snippet is simply not found here, so the
  // page never confirms that a slug exists.
  const result = await getSnippetForEdit(slug);
  if (!result.success) {
    notFound();
  }

  const snippet = result.data;
  const foldersResult = await listFolders();
  const folders = foldersResult.success ? foldersResult.data : [];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <Link
          href={`/snippets/${slug}`}
          className="inline-flex items-center text-sm text-gray-400 hover:text-white transition-colors mb-4 group px-3 py-1.5 rounded-lg hover:bg-white/5"
        >
          <ArrowLeft size={16} className="mr-2 group-hover:-translate-x-1 transition-transform" />
          Back to Snippet
        </Link>

        <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">
          Edit Snippet
        </h1>
      </div>

      <SnippetEditor snippet={snippet} isEditing folders={folders} />
    </div>
  );
};

export default EditSnippetPage;
