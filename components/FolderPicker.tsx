'use client';

import React from 'react';

import { buildPathLabels, type FolderNode } from '@/lib/folders';

interface FolderPickerProps {
  folders: FolderNode[];
  value: string | null;
  onChange: (value: string | null) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * The one folder chooser: used by the editor's folder field and by "Move to".
 * Labels are full paths ("DSA / Graphs / BFS") so nesting is readable in a flat
 * list. Folders are not movable, so there is no self/descendant exclusion here.
 */
const FolderPicker: React.FC<FolderPickerProps> = ({
  folders,
  value,
  onChange,
  id,
  disabled = false,
  className,
}) => {
  const labels = buildPathLabels(folders);
  const sorted = [...folders].sort((a, b) =>
    (labels.get(a.id) ?? a.name).localeCompare(labels.get(b.id) ?? b.name, undefined, {
      sensitivity: 'base',
    })
  );

  return (
    <select
      id={id}
      value={value ?? ''}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}
      className={
        className ??
        'w-full bg-gray-900/50 border border-white/10 text-white rounded-xl py-3 px-4 focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 outline-none cursor-pointer transition-all'
      }
    >
      <option value="" className="bg-gray-900">
        Unfiled
      </option>
      {sorted.map((folder) => (
        <option key={folder.id} value={folder.id} className="bg-gray-900">
          {labels.get(folder.id) ?? folder.name}
        </option>
      ))}
    </select>
  );
};

export default FolderPicker;
