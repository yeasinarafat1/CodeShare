'use client';

// The universal search box. Typing rewrites the URL (debounced) and the server
// renders `/?tab=…&q=…`; Enter submits at once, emptying it returns to the tab.
import React from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';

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

  const go = React.useCallback(
    (raw: string) => {
      const next = raw.trim();
      if (next.length >= 2) {
        router.replace(`/?tab=${tab}&q=${encodeURIComponent(next)}`, { scroll: false });
      } else if (next.length === 0) {
        router.replace(`/?tab=${tab}`, { scroll: false });
      }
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
