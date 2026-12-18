# Devin task: Initialize and finish The Quiet Place

You are working in the supplied repository for **The Quiet Place**, a personal spiritual journal. Initialize the project, inspect every file, fix incomplete or incompatible code, and make it production-ready for deployment to Vercel with Supabase.

## Product requirements

- No login or registration.
- Public access was explicitly selected. The current SQL therefore allows anonymous read/create/update/delete for all journal content and public file access. Preserve this only after clearly documenting the risk in the UI and README. Do not silently introduce authentication.
- Cream/beige paper aesthetic, calm editorial styling, elegant serif headings, responsive desktop/mobile layout.
- Preserve these areas: Home, Sermons, SOP Studies, Bible Study, Prayer Journal, Reflections, Library.
- Rich text: bold, italic, underline, H2/H3 headings, bullet/numbered lists, blockquotes.
- Entry fields: title, category, date, tags, rich HTML body, created/updated timestamps.
- Supabase PostgreSQL persistence, Supabase Storage attachments, search, edit, delete, JSON backup.
- Deploy target: Vercel; eventual custom subdomain such as journal.<user-domain>.

## Required implementation work

1. Read `README.md`, `supabase/schema.sql`, and all source files.
2. Run `npm install`, `npm run lint`, and `npm run build`. Fix all errors and warnings that affect deployment.
3. Confirm Supabase client is only created when environment variables exist. Never place a service-role key in client code.
4. Verify schema and RLS policies match the app's queries. Keep the public access behavior as explicitly chosen, but add a clear warning banner in the site explaining that anyone can read, add, modify and delete all journal content. Do not claim this is private.
5. Verify rich-text editor content loads correctly when editing an existing entry; avoid editor synchronization loops.
6. Verify attachment upload, metadata insertion, file links, and deletion behavior. If deleting an entry, ensure related storage objects are cleaned up or document orphan cleanup.
7. Add robust loading, empty, error and success states. Avoid silently swallowing Supabase errors.
8. Implement JSON backup export and JSON restore/import with validation and duplicate handling. If import is not currently present, add it.
9. Add a migration/import utility for the legacy `the_quiet_place_journal.html` localStorage export format. Do not assume legacy data has been uploaded; provide a manual JSON import workflow.
10. Add accessible labels, keyboard focus styles, semantic buttons and mobile navigation behavior.
11. Sanitize or safely render rich HTML content. Since public users can write HTML, prevent stored XSS: use a strict HTML sanitizer allowlist before rendering any stored content. Do not rely on editor controls alone.
12. Add `vercel.json` only if actually required. Keep secrets in environment variables.
13. Update README with exact setup and deployment steps, database SQL application, environment variable names, custom subdomain/DNS setup, and security warning.

## Acceptance tests

- A fresh clone can run `npm install` and `npm run build`.
- Without Supabase env vars, the app shows useful setup instructions rather than crashing.
- With Supabase configured, entries persist across reloads and devices.
- Create, edit, view, delete and category search work.
- Rich text formatting survives save/reload/edit.
- File attachments upload and open.
- JSON backup downloads and can be restored.
- Layout works on phone and desktop.
- The public-access warning is visible and accurate.

Do not invent the user's domain, Supabase credentials, or DNS values. Ask the user to supply or configure those when needed. Do not deploy to production or change DNS without explicit user approval. Report exact commands run, tests passed/failed, and any remaining manual setup steps.
