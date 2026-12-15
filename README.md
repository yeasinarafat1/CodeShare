# 🚀 CodeShare

![Project Banner](./public/readme/banner.png)

> **A code snippet manager for competitive programmers & developers.**

[![Live Demo](https://img.shields.io/badge/🚀_View_Live_Demo-Visit_App-blue?style=for-the-badge)](https://code-share-y.vercel.app)
[![GitHub](https://img.shields.io/badge/📂_View_Source_Code-GitHub-black?style=for-the-badge)](https://github.com/yeasinarafat1/CodeShare)

---

## 💡 The problem & the solution

As a competitive programmer I kept rewriting the same algorithms (Dijkstra, segment trees, BFS) and
losing track of old solutions.

**CodeShare** is a personal cloud library for reusable code:

1. **Store** snippets with syntax highlighting for 20 languages.
2. **Access** them from any device.
3. **Share** a solution with a public link, and **save** other people's snippets for later.

---

## 📸 Screenshots

| Dashboard | Editor |
| :---: | :---: |
| ![Dashboard](./public/readme/overview.png) | ![Editor](./public/readme/editor.png) |

---

## ✨ Features

- **Personal library** — your snippets, newest first, with edit and delete.
- **Shareable links** — every snippet gets a slug; `/snippets/<slug>` opens for anyone, no account needed.
- **Projects** — the Codebase tab lists one card per project (a top-level folder); opening one gives a
  VS Code-style explorer and editor for the files inside it.
- **Save for later** — bookmark someone else's snippet; a bookmark can only be added once.
- **Monaco editor** — the editor behind VS Code, in dark mode, with copy and download.
- **20 languages** — JavaScript, TypeScript, Python, Java, C, C++, C#, Go, Rust, PHP, Ruby, Swift,
  Kotlin, HTML, CSS, SQL, Bash, JSON, Markdown, YAML.
- **Clerk auth** — social login and session handling, no custom JWTs.

---

## 🛠 Tech stack

| Category | Technology | Why |
| :--- | :--- | :--- |
| **Framework** | Next.js 16.5 (App Router) | Server Components, Server Actions, no API layer for mutations. |
| **UI** | React 19.3 + Tailwind CSS 4.3 | Server-first rendering, utility styling. |
| **Language** | TypeScript 5.9 (strict) | End-to-end types, including the DB schema. |
| **Database** | Neon (serverless Postgres) | Scales to zero when idle. |
| **ORM** | Drizzle ORM 0.45 | Typed SQL, no codegen step. |
| **Auth** | Clerk 7 | Sessions, social login, middleware helpers. |
| **Editor** | `@monaco-editor/react` | VS Code's editor, loaded on the client. |

---

## 📂 Project structure

```text
codeshare/
├── app/                       # Next.js App Router
│   ├── layout.tsx             # ClerkProvider, fonts, navbar
│   ├── page.tsx               # dashboard: "My snippets" + "Saved snippets"
│   ├── new/page.tsx           # create a snippet
│   ├── saved/page.tsx         # saved snippets
│   ├── snippets/
│   │   ├── page.tsx           # your collection
│   │   ├── [id]/page.tsx      # shared snippet view (public)
│   │   └── edit/[id]/page.tsx # edit, owner only
│   ├── sign-in/[[...sign-in]]/page.tsx
│   └── sign-up/[[...sign-up]]/page.tsx
├── components/                # NavBar, SnippetEditor, EditorWrapper, SnipetCard, SnippetActions
├── constant/
│   ├── languages.ts           # SUPPORTED_LANGUAGES - single source of truth for the app + DB enum
│   └── index.ts               # starter snippet per language
├── db/
│   ├── schema.ts              # Drizzle schema (snippets, saved_snippets)
│   └── drizzle.ts             # Neon HTTP client
├── lib/
│   ├── actions/snipets.ts     # server actions: create/update/delete/save/remove/list
│   ├── actions/user.ts        # session user helpers
│   └── utils.ts               # slug, language colour, file extension, relative time
├── services/snippetService.ts # thin client-side wrapper over the create action
├── migrations/                # generated SQL (see the database note below)
├── proxy.ts                   # Clerk middleware + route protection
└── drizzle.config.ts          # Drizzle Kit config
```

---

## 🔐 Security model

Every Server Action is a public endpoint, so each one:

- calls `auth()` itself and returns `Not authenticated` when there is no session;
- scopes its query to the session user (`and(eq(id, id), eq(user_id, userId))`) — the user id is
  **never** taken from the client;
- validates input at runtime against an allow-list of fields (`title`, `language`, `code`) before
  anything reaches the database.

Every page calls `auth.protect()` itself before it reads anything, and every Server Action checks the
session in its own query — there is no path-matching auth layer (`clerkMiddleware()` only supplies the
session).

### Sharing and visibility

**Anyone with a file's link can view it.** Every snippet has a public read page at `/snippets/<slug>`, so
projects are an organisation tool, not a privacy boundary: a project, its folders and its file names are
visible only to their owner, but the code of any single file is one slug away for anyone holding that link.
Do not put secrets in a snippet you would not paste into a chat.

**Sharing a folder** (`…` on a folder or project, or the Share button in the project bar) creates a random
32-character token and copies `/share/<token>`. That page is a **read-only Codebase view**: the same file
tree and Monaco editor, with every modification absent — no create, rename, delete, save or share controls,
and the editor will not take edits. Anyone with the link can read the code of the files inside the folder and
everything nested below it, but no owner, id or email is ever sent to the page. `?file=<slug>` opens one
file directly. **Revoke link** clears the token and the old URL starts returning 404. Share links are
`noindex` and are not shown anywhere else.

**Universal search** (`/?q=…`, the box in the home header) is owner-scoped: it matches snippets by title or
code and folders by name, never another user's rows.

---

## ⚙️ Getting started

**Requirements:** Node.js **20.9 or newer** (this repo is developed on Node 22) and npm
(`npm` is the only package manager — `package-lock.json` is the lockfile).

1. **Clone and install**

   ```bash
   git clone https://github.com/yeasinarafat1/CodeShare
   cd codeshare
   npm install
   ```

2. **Environment variables** — create `.env.local` in the project root:

   ```dotenv
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...

   NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
   NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
   NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/
   NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/

   DATABASE_URL=postgresql://user:password@host/db?sslmode=require
   ```

3. **Create the database schema** — this writes to the database in `DATABASE_URL`:

   ```bash
   npm run db:push
   ```

   `db:push` runs `drizzle-kit generate` then `drizzle-kit migrate`. `migrations/` also contains a
   baseline SQL file; a database that was created with `drizzle-kit push` before that baseline
   exists should be updated with `push`, not `migrate`, so the baseline is not replayed.

4. **Run it**

   ```bash
   npm run dev
   ```

   The app is on <http://localhost:3000>.

---

## 📜 Scripts

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start the dev server. |
| `npm run build` | Production build. |
| `npm start` | Serve the production build. |
| `npm run lint` | ESLint (flat config, `eslint.config.mjs`). |
| `npm run db:push` | Generate + apply migrations. **Touches the real database.** |

---

## 🧑‍💻 Author

**Yeasin Arafat** — Full Stack Developer & Competitive Programmer
[LinkedIn](https://www.linkedin.com/in/yeasinarafat27) · [GitHub](https://github.com/yeasinarafat1)

## 📄 License

MIT — see [LICENSE](./LICENSE).
