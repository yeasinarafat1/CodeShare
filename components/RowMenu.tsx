'use client';

// One context/overflow menu for the tree and the project list.
//
// Two things it exists to get right:
//   1. it renders through a portal to document.body — `position: fixed` inside
//      a `transform`ed ancestor (the mobile drawer's `md:translate-x-0`) is
//      measured from that ancestor, not the viewport;
//   2. it clamps itself into the viewport and flips above the trigger when
//      there is no room below, so a click on the last row never opens a menu
//      off-screen.
import React from 'react';
import { createPortal } from 'react-dom';

export interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** Where the menu should appear: a DOM rect (a button) or a pointer position. */
export type MenuAnchor = DOMRect | { x: number; y: number };

interface RowMenuProps {
  anchor: MenuAnchor;
  items: readonly MenuItem[];
  onClose: () => void;
}

const GUTTER = 8;

const RowMenu: React.FC<RowMenuProps> = ({ anchor, items, onClose }) => {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = React.useState<{ left: number; top: number } | null>(null);

  // Measure after mount: only then do we know the menu's own size.
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    const { width, height } = element.getBoundingClientRect();

    const isRect = 'width' in anchor;
    const wantedLeft = isRect ? anchor.left : anchor.x;
    const wantedTop = isRect ? anchor.bottom : anchor.y;

    let left = wantedLeft;
    if (left + width + GUTTER > window.innerWidth) {
      left = window.innerWidth - width - GUTTER;
    }
    left = Math.max(GUTTER, left);

    let top = wantedTop;
    if (top + height + GUTTER > window.innerHeight) {
      // Flip above the trigger; for a pointer anchor, just clamp upwards.
      top = isRect ? anchor.top - height : window.innerHeight - height - GUTTER;
    }
    top = Math.max(GUTTER, top);

    setPosition({ left, top });
    // items.length too: the folder share probe adds "Revoke link" after the
    // first measure, and the taller menu must be clamped again.
  }, [anchor, items.length]);

  React.useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      // The triggering click has already finished by the time this listener is
      // attached; any later mousedown outside the menu closes it.
      if (!ref.current?.contains(event.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const close = () => onClose();

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);

    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      className="fixed z-50 w-44 rounded-lg border border-white/10 bg-gray-900 py-1 shadow-2xl"
      style={{
        left: position?.left ?? -9999,
        top: position?.top ?? -9999,
      }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            onClose();
            item.onClick();
          }}
          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${
            item.danger
              ? 'text-red-300 hover:bg-red-500/10'
              : 'text-gray-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>,
    document.body
  );
};

export default RowMenu;
