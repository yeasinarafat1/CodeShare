import React from 'react';
import Link from 'next/link';
import { ArrowLeft, FolderX } from 'lucide-react';

export default function FolderNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <div className="mb-6 inline-flex rounded-full bg-gray-800/60 p-5">
        <FolderX size={40} className="text-gray-500" />
      </div>
      <h1 className="mb-2 text-2xl font-bold text-white">Folder not found</h1>
      <p className="mb-8 text-gray-400">
        It may have been deleted, or it belongs to another account.
      </p>
      <Link
        href="/snippets"
        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-blue-500"
      >
        <ArrowLeft size={16} />
        Back to My Library
      </Link>
    </div>
  );
}
