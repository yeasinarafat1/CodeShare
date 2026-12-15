import { clerkMiddleware } from '@clerk/nextjs/server'

// `clerkMiddleware()` stays so Clerk's auth state is available to the server
// (proxy.ts is the only place it can run). It performs no auth check itself:
// the session check now lives on each protected resource, as Clerk recommends
// (`auth.protect()` as the first statement of the page — see `app/page.tsx`,
// `app/new/page.tsx`, `app/saved/page.tsx`, `app/snippets/page.tsx`,
// `app/folders/[id]/page.tsx`, `app/snippets/edit/[id]/page.tsx`).
//
// Public on purpose: `/sign-in`, `/sign-up`, and `/snippets/<slug>` (the shared
// snippet view, a single segment — it calls `auth()` only to decide owner and
// saved state). Every Server Action calls `auth()` itself, so action endpoints
// are protected independently of this file.
export default clerkMiddleware()

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
