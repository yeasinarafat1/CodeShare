// The two Home tabs. Plain links: the active tab lives in the URL, so switching
// tabs is a normal server navigation (the workspace guards it while dirty).
import React from 'react';
import Link from 'next/link';
import { Code2, Files } from 'lucide-react';

export type HomeTab = 'snippets' | 'codebase';

const TABS: readonly { id: HomeTab; label: string; icon: typeof Files }[] = [
  { id: 'snippets', label: 'Snippets', icon: Files },
  { id: 'codebase', label: 'Codebase', icon: Code2 },
];

const baseClass =
  'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors';
const activeClass = 'bg-blue-500/10 text-blue-300 border border-blue-500/25';
const idleClass =
  'text-gray-400 border border-transparent hover:bg-white/5 hover:text-white';

const HomeTabs: React.FC<{ active: HomeTab; compact?: boolean }> = ({ active, compact }) => (
  <nav
    aria-label="Home sections"
    className={`${compact ? '' : 'mb-8'} inline-flex gap-1 rounded-xl border border-white/10 bg-gray-900/60 p-1`}
  >
    {TABS.map(({ id, label, icon: Icon }) => (
      <Link
        key={id}
        href={`/?tab=${id}`}
        aria-current={active === id ? 'page' : undefined}
        className={`${baseClass} ${active === id ? activeClass : idleClass}`}
      >
        <Icon size={16} />
        {label}
      </Link>
    ))}
  </nav>
);

export default HomeTabs;
