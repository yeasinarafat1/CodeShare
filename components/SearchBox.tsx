'use client';

// The universal search box. Typing rewrites the URL (debounced) and the server
// renders `/?tab=…&q=…`; Enter submits at once, emptying it returns to the tab.
import React from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';

import { guardedNavigate } from '@/lib/navigation';

interface SearchBoxProps {
  initialQuery?: string;
  /** Which tab the results should return to when the query is cleared. */
  tab: 'snippets' | 'codebase';
  /** Smaller variant for the project bar. */
  compact?: boolean;
}

const SearchBox: React.FC<SearchBoxProps> = ({ initialQuery = '', tab, compact }) => {
  const router = useRouter();
  const [value, setValue] = React.useState(initialQuery);
  const [lastQuery, setLastQuery] = React.useState(initialQuery);

  // URL-driven change (tab click, history navigation): adopt the URL's query
  // unless it is just the echo of what the user already typed, so typing is not
  // interrupted and the debounce never republishes the previous input.
  if (initialQuery !== lastQuery) {
    setLastQuery(initialQuery);
    if (initialQuery.trim() !== value.trim()) {
      setValue(initialQuery);
    }
  }

  const go = React.useCallback(
    (raw: string) => {
      const next = raw.trim();
      // Any non-empty query goes in the URL: 1 char shows the "two characters"
      // prompt instead of leaving the previous query's results on screen.
      const href =
        next.length === 0
          ? `/?tab=${tab}`
          : `/?tab=${tab}&q=${encodeURIComponent(next)}`;
      // A dirty Codebase buffer opens the workspace's Save/Discard/Cancel dialog
      // instead of being dropped; when clean this returns false and we route now.
      if (guardedNavigate(href)) {
        return;
      }
      router.replace(href, { scroll: false });
    },
    [router, tab]
  );

  // Debounce: one navigation after the user stops typing, not one per key.
  React.useEffect(() => {
    if (value.trim() === initialQuery.trim()) {
      return;
    }
    const timer = setTimeout(() => go(value), 300);
    return () => clearTimeout(timer);
  }, [value, initialQuery, go]);

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        go(value);
      }}
      className={compact ? 'relative w-full max-w-xs' : 'relative w-full max-w-md'}
    >
      <Search
        size={compact ? 14 : 16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search snippets, folders and code…"
        aria-label="Search snippets, folders and code"
        className={`w-full rounded-xl border border-white/10 bg-gray-900/60 pl-9 pr-9 text-gray-200 placeholder:text-gray-500 outline-none transition-colors focus:border-blue-500/50 ${
          compact ? 'py-1.5 text-xs' : 'py-2.5 text-sm'
        }`}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setValue('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-500 hover:bg-white/10 hover:text-white"
        >
          <X size={compact ? 12 : 14} />
        </button>
      ) : null}
    </form>
  );
};

export default SearchBox;
