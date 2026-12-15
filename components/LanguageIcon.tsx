// A file's language as a small picture: the SVGs in public/asset/icon for the
// languages svgrepo had a logo for, and a coloured monogram tile for the rest
// (c, dart, r, elixir, plaintext — and any value we do not know).
import React from 'react';

import type { SupportedLanguage } from '@/constant/languages';

/** language → file name in public/asset/icon (without .svg). */
const ICON_FILE: Partial<Record<SupportedLanguage, string>> = {
  javascript: 'js',
  typescript: 'typescript',
  python: 'python',
  java: 'java',
  cpp: 'cpp',
  csharp: 'csharp',
  go: 'go',
  rust: 'rust',
  php: 'php',
  ruby: 'ruby',
  swift: 'swift',
  kotlin: 'kotlin',
  html: 'html',
  css: 'css',
  sql: 'sql',
  bash: 'bash',
  json: 'json',
  markdown: 'markdown',
  yaml: 'yaml',
  lua: 'lua',
  scala: 'scala',
  perl: 'perl',
  clojure: 'clojure',
  fsharp: 'fsharp',
  xml: 'xml',
  scss: 'scss',
  less: 'less',
  powershell: 'powershell',
  dockerfile: 'dockerfile',
  graphql: 'graphql',
};

/** Monogram fallback: { mark, tile colour }. */
const MONOGRAM: Partial<Record<SupportedLanguage, { mark: string; color: string }>> = {
  c: { mark: 'C', color: '#5c6bc0' },
  dart: { mark: 'D', color: '#0175c2' },
  r: { mark: 'R', color: '#276dc3' },
  elixir: { mark: 'Ex', color: '#6e4a7e' },
  plaintext: { mark: '{ }', color: '#6b7280' },
};

const FALLBACK = { mark: '{ }', color: '#6b7280' };

interface LanguageIconProps {
  language: string;
  /** Pixel size of the square; 16 in a tree row, 24 on a card. */
  size?: number;
  className?: string;
}

const LanguageIcon: React.FC<LanguageIconProps> = ({ language, size = 16, className = '' }) => {
  const key = language.toLowerCase() as SupportedLanguage;
  const file = ICON_FILE[key];

  if (file) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a local 1 KB SVG; next/image needs dangerouslyAllowSVG
      <img
        src={`/asset/icon/${file}.svg`}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className={`shrink-0 ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  const { mark, color } = MONOGRAM[key] ?? FALLBACK;

  return (
    <span
      aria-hidden="true"
      title={language}
      className={`inline-flex shrink-0 items-center justify-center rounded-[3px] font-bold leading-none text-white ${className}`}
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: Math.max(7, Math.round(size * 0.5)),
      }}
    >
      {mark}
    </span>
  );
};

export default LanguageIcon;
