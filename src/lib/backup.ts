import { Category, categories, isCategory } from "./types";
import { sanitizeHtml } from "./sanitize";

export type BackupFile = {
  app?: string;
  version?: number;
  exported_at?: string;
  entries: EntryExport[];
  attachments?: AttachmentExport[];
};

export type EntryExport = {
  id: string;
  title: string;
  category: Category;
  entry_date: string;
  tags: string[];
  body: string;
  created_at?: string;
  updated_at?: string;
};

export type AttachmentExport = {
  id: string;
  entry_id: string;
  file_name: string;
  file_path: string;
  public_url: string;
  created_at?: string;
};

export type ImportResult = {
  entries: EntryExport[];
  attachments: AttachmentExport[];
  skipped: number;
  warnings: string[];
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const looksLikeEntry = (v: unknown): boolean =>
  isObject(v) &&
  (typeof v.title === "string" ||
    typeof v.name === "string" ||
    typeof v.heading === "string" ||
    typeof v.body === "string" ||
    typeof v.content === "string" ||
    typeof v.html === "string" ||
    typeof v.text === "string" ||
    typeof v.notes === "string");

const looksLikeAttachment = (v: unknown): boolean =>
  isObject(v) &&
  typeof v.entry_id === "string" &&
  (typeof v.file_name === "string" || typeof v.file_path === "string" || typeof v.public_url === "string");

function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function parseTags(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((t) => String(t).trim()).filter(Boolean);
  if (typeof value === "string")
    return value.split(",").map((t) => t.trim()).filter(Boolean);
  return [];
}

function parseDate(value: unknown): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

/**
 * Normalizes one loosely-shaped record (current export, legacy HTML-journal
 * localStorage entry, or hand-written JSON) into a valid EntryExport.
 * Returns null when the record cannot be salvaged.
 */
export function normalizeEntry(raw: unknown, warnings: string[]): EntryExport | null {
  if (!isObject(raw)) return null;

  const titleRaw = raw.title ?? raw.name ?? raw.heading;
  const bodyRaw = raw.body ?? raw.content ?? raw.html ?? raw.text ?? raw.notes;
  const title = typeof titleRaw === "string" ? titleRaw.trim() : "";

  let body = "";
  if (typeof bodyRaw === "string" && bodyRaw.trim()) {
    const trimmed = bodyRaw.trim();
    // Treat values that already contain tags as HTML; otherwise escape text.
    body = /<\/?[a-z][\s\S]*>/i.test(trimmed)
      ? trimmed
      : textToHtml(trimmed.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"));
    body = sanitizeHtml(body);
  }

  if (!title && !body) return null;
  if (!title) {
    warnings.push("An entry had no title; a placeholder title was used.");
  }

  const categoryRaw = raw.category ?? raw.type ?? raw.section;
  const category: Category = isCategory(categoryRaw) ? categoryRaw : "Reflections";
  if (categoryRaw !== undefined && !isCategory(categoryRaw)) {
    warnings.push(`Entry "${title || "untitled"}" had an unknown category and was set to Reflections.`);
  }

  const id =
    typeof raw.id === "string" && raw.id.trim()
      ? raw.id.trim()
      : crypto.randomUUID();

  const now = new Date().toISOString();
  return {
    id,
    title: title || "Untitled entry",
    category,
    entry_date: parseDate(raw.entry_date ?? raw.date ?? raw.created ?? raw.created_at),
    tags: parseTags(raw.tags ?? raw.labels),
    body,
    created_at: typeof raw.created_at === "string" ? raw.created_at : now,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : now,
  };
}

function normalizeAttachment(raw: unknown): AttachmentExport | null {
  if (!looksLikeAttachment(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    id: typeof r.id === "string" && r.id.trim() ? r.id.trim() : crypto.randomUUID(),
    entry_id: String(r.entry_id),
    file_name: typeof r.file_name === "string" ? r.file_name : "attachment",
    file_path: typeof r.file_path === "string" ? r.file_path : "",
    public_url: typeof r.public_url === "string" ? r.public_url : "",
    created_at: typeof r.created_at === "string" ? r.created_at : new Date().toISOString(),
  };
}

function collectEntries(value: unknown, warnings: string[], depth = 0): EntryExport[] {
  if (depth > 6 || value === null || value === undefined) return [];

  if (Array.isArray(value)) {
    const out: EntryExport[] = [];
    for (const item of value) {
      if (looksLikeEntry(item)) {
        const e = normalizeEntry(item, warnings);
        if (e) out.push(e);
      } else {
        // Nested arrays (e.g. paginated exports) are flattened.
        out.push(...collectEntries(item, warnings, depth + 1));
      }
    }
    return out;
  }

  if (isObject(value)) {
    // Common wrapper keys first.
    for (const key of ["entries", "journal", "journals", "data", "items", "posts"]) {
      if (key in value) {
        const found = collectEntries(value[key], warnings, depth + 1);
        if (found.length) return found;
      }
    }
    // A localStorage dump: { "someKey": "[{...}]", ... }
    for (const v of Object.values(value)) {
      if (typeof v === "string") {
        const trimmed = v.trim();
        if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
          try {
            const parsed = JSON.parse(trimmed);
            const found = collectEntries(parsed, warnings, depth + 1);
            if (found.length) return found;
          } catch {
            // not JSON — ignore
          }
        }
      }
    }
    // Single entry object.
    if (looksLikeEntry(value)) {
      const e = normalizeEntry(value, warnings);
      return e ? [e] : [];
    }
    // Unknown object: scan values for entry-like records.
    for (const v of Object.values(value)) {
      const found = collectEntries(v, warnings, depth + 1);
      if (found.length) return found;
    }
  }
  return [];
}

/**
 * Parses a JSON backup/restore file. Accepts the app's own export format,
 * a bare array of entries, a single entry, wrapper objects like {entries:[...]},
 * and localStorage-style dumps produced by the legacy HTML journal.
 */
export function parseBackup(json: unknown): ImportResult {
  const warnings: string[] = [];
  let rawEntries: unknown[] = [];
  let rawAttachments: unknown[] = [];

  if (Array.isArray(json)) {
    rawEntries = json;
  } else if (isObject(json)) {
    if (Array.isArray(json.entries)) rawEntries = json.entries;
    if (Array.isArray(json.attachments)) rawAttachments = json.attachments;
    if (!rawEntries.length) rawEntries = collectEntries(json, warnings);
  }

  const seen = new Set<string>();
  const entries: EntryExport[] = [];
  let skipped = 0;
  for (const raw of rawEntries) {
    const e = normalizeEntry(raw, warnings);
    if (!e || seen.has(e.id)) {
      skipped += 1;
      continue;
    }
    seen.add(e.id);
    entries.push(e);
  }

  const attachments: AttachmentExport[] = [];
  for (const raw of rawAttachments) {
    const a = normalizeAttachment(raw);
    if (a) attachments.push(a);
  }

  return { entries, attachments, skipped, warnings };
}

export function buildBackup(entries: EntryExport[], attachments: AttachmentExport[] = []) {
  return {
    app: "The Quiet Place",
    version: 1,
    exported_at: new Date().toISOString(),
    entries,
    attachments,
  };
}

export { categories };
