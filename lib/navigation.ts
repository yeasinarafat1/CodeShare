// Client-only bridge between a component that navigates without a link (the
// search box) and the Codebase editor's unsaved-changes guard. The workspace
// listens for this event only while its buffer is dirty and answers by opening
// its Save/Discard/Cancel dialog (preventDefault); when the buffer is clean
// nothing listens, so navigation proceeds immediately.

export const NAVIGATE_EVENT = 'codeshare:navigate';

export interface NavigateDetail {
  href: string;
}

/** True when a guard took over and the caller must not route. */
export function guardedNavigate(href: string): boolean {
  const event = new CustomEvent<NavigateDetail>(NAVIGATE_EVENT, {
    detail: { href },
    cancelable: true,
  });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}
