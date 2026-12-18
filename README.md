# The Quiet Place

A cream-themed, no-login digital journal for sermons, SOP studies, Bible study, prayer journal, reflections and study resources. Built with Next.js, Supabase PostgreSQL, Supabase Storage and TipTap rich-text editing. Designed for deployment on Vercel.

## Features

- Dashboard with recent entries and counts
- Categories: Sermons, SOP Studies, Bible Study, Prayer Journal, Reflections, Library
- Rich-text editor: bold, italic, underline, H2/H3 headings, bullet/numbered lists, blockquotes
- Create, view, edit and delete entries
- Search within a category (title, body text and tags)
- Date and comma-separated tags
- File attachments stored in Supabase Storage (public bucket)
- JSON backup export **and** JSON restore/import with validation and duplicate handling
- Importer for the legacy `the_quiet_place_journal.html` localStorage export format
- Stored-XSS protection: all rendered journal HTML is sanitized through a strict allowlist (DOMPurify)
- Responsive cream/beige design with accessible labels and keyboard focus styles
- No login

## ⚠️ Important: this journal is PUBLIC

The Supabase schema in `supabase/schema.sql` deliberately configures **anonymous public read/write access** — this was an explicit product choice. Consequences:

- **Anyone** who discovers the site or its Supabase project URL/anon key can read, create, edit and **delete** every journal entry.
- Uploaded attachments are publicly accessible to anyone with their URL.
- A persistent warning banner is shown in the app for this reason.

**Do not store private prayers, personal details, passwords, or sensitive information in this public version.**

The Supabase anon/publishable key is designed to be used in a browser with Row Level Security. Never expose a Supabase `service_role` key in frontend code or in any `NEXT_PUBLIC_` variable.

## Local setup

1. Install Node.js 20 or newer.
2. Create a Supabase project at <https://supabase.com>.
3. In **Supabase SQL Editor**, run all of `supabase/schema.sql` (creates tables, public RLS policies, indexes, and the `journal-files` storage bucket).
4. In **Project Settings → API**, copy the Project URL and the anon/publishable key.
5. Copy `.env.example` to `.env.local` and fill in:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
   ```

   Supabase's newer **publishable key** (`sb_publishable_...`) works too — set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` instead of `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The app accepts either.

6. Run:

   ```bash
   npm install
   npm run dev
   ```

7. Open <http://localhost:3000>.

Without the environment variables the app renders a setup-instructions screen instead of crashing. With them, entries persist across reloads and devices via Supabase.

## Deploy to Vercel

1. Push this project to a GitHub repository.
2. Import the repository at <https://vercel.com/new> (framework preset: Next.js is auto-detected).
3. In **Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` **or** `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (whichever your project provides)
4. Deploy.
5. In **Project → Settings → Domains**, add your subdomain (e.g. `journal.example.com`).
6. Vercel will show the exact DNS record(s) to create at your registrar — copy those values; do not guess them.
7. Redeploy after changing environment variables. HTTPS is automatic via Vercel.

No `vercel.json` is required; the default Next.js build works as-is.

## Backups and migration

### JSON backup / restore

- **Backup** (top bar) downloads a JSON file containing every entry plus attachment metadata (file links, not the files themselves).
- **Restore** (top bar) accepts that file, or any reasonable JSON export. Entries are validated (title, category, date, tags, body), unknown categories fall back to *Reflections*, plain-text bodies are converted to safe HTML, and entries whose IDs already exist are skipped as duplicates.
- Attachment **files** are not part of JSON backups — after restoring, re-upload files from each entry's *Attachments* panel.

### Migrating from the old HTML journal

The legacy `the_quiet_place_journal.html` stored entries in the browser's `localStorage`. It never synced to a server. To migrate:

1. Open the old HTML file in the browser where the journal lives.
2. Export/copy the localStorage data as JSON (browser DevTools → Application → Local Storage, or the old app's export option if it has one).
3. In The Quiet Place, click **Restore** and select that JSON file.
4. The importer accepts the app's own backup format, bare arrays of entries, `{ "entries": [...] }` wrappers, and localStorage-style dumps. Field aliases (`name`/`title`, `content`/`body`/`text`, `date`/`entry_date`, etc.) are mapped automatically; plain-text bodies become paragraphs.
5. Review the imported entries, then you may clear the old browser data at your discretion.

## Security notes

- Stored HTML is sanitized with DOMPurify against a strict tag allowlist before rendering and before saving, so public writers cannot inject scripts or event handlers.
- Deleting an entry also deletes its stored files from the `journal-files` bucket; deleting a single attachment removes its file too.
- `npm audit` currently reports 0 vulnerabilities. A PostCSS override in `package.json` keeps the version pulled in by Next.js on the patched 8.5.x line; revisit it when upgrading Next.js.

## Before going private

If you later want a private journal, replace the `using (true)` / `with check (true)` policies in `supabase/schema.sql` with Supabase Auth + owner-based RLS, and add authentication to the app. Do not deploy the public version expecting privacy.
