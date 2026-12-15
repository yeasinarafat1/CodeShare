// Clipboard with a fallback: an insecure context or a denied permission must
// not leave the user without the link.
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the prompt
  }

  // The prompt is a manual fallback, not a successful clipboard write: callers
  // only show "Copied" feedback when writeText above actually succeeded.
  try {
    window.prompt('Copy this link:', text);
  } catch {
    // Nothing left to try.
  }
  return false;
}

/** Absolute URL on this origin for a same-site path. */
export function absoluteUrl(path: string): string {
  return `${window.location.origin}${path}`;
}
