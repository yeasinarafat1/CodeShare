import React from 'react';

// Skeleton rows that mirror the list in components/LibraryList.tsx.
export default function FolderLoading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="h-5 w-40 animate-pulse rounded bg-white/10" />
        <div className="flex gap-2">
          <div className="h-9 w-28 animate-pulse rounded-lg bg-white/10" />
          <div className="h-9 w-32 animate-pulse rounded-lg bg-white/10" />
        </div>
      </div>

      <div className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-gray-900/40">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 px-4 py-4">
            <div className="h-4 w-4 animate-pulse rounded bg-white/10" />
            <div className="h-4 flex-1 animate-pulse rounded bg-white/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
