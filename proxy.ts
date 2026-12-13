import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

// Public routes: the auth screens and the *shared snippet view only*
// (`/snippets/<slug>`, a single segment). Everything else — including
// `/snippets`, `/snippets/edit/<slug>`, `/new`, `/saved` and all server-action
// requests — requires a session.
const isPublicRoute = createRouteMatcher([
  /^\/sign-in(?:\/.*)?$/,
  /^\/sign-up(?:\/.*)?$/,
  /^\/snippets\/[^/]+\/?$/,
])

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect()
  }
})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
