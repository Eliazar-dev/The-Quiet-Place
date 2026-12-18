"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { Editor } from "@/components/Editor";
import { sanitizeHtml } from "@/lib/sanitize";
import { buildBackup, parseBackup } from "@/lib/backup";
import { Attachment, Category, Entry, categories } from "@/lib/types";
import {
  BookOpen, Home, PenLine, BookMarked, Heart, Feather, Library, Search,
  Plus, Download, Upload, Trash2, ArrowLeft, Cloud, RefreshCw, Paperclip,
  FileText, X, AlertTriangle, CheckCircle2
} from "lucide-react";

const navItems = [
  { label: "Home", icon: Home }, { label: "Sermons", icon: PenLine }, { label: "SOP Studies", icon: BookMarked },
  { label: "Bible Study", icon: BookOpen }, { label: "Prayer Journal", icon: Heart },
  { label: "Reflections", icon: Feather }, { label: "Library", icon: Library }
];
const today = () => new Date().toLocaleDateString("en-CA");
const prettyDate = (v: string) => v ? new Date(`${v}T12:00:00`).toLocaleDateString(undefined, { year:"numeric", month:"long", day:"numeric" }) : "";
const plainText = (html: string) => {
  if (typeof window === "undefined") return "";
  const d = document.createElement("div");
  d.innerHTML = sanitizeHtml(html);
  return d.textContent || "";
};

type NoticeKind = "info" | "success" | "error";

export default function Journal() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [page, setPage] = useState<"Home" | Category | "Editor" | "Detail">("Home");
  const [category, setCategory] = useState<Category>("Sermons");
  const [selected, setSelected] = useState<Entry | null>(null);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today());
  const [tags, setTags] = useState("");
  const [body, setBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeKind, setNoticeKind] = useState<NoticeKind>("info");
  const [mounted, setMounted] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setMounted(true); }, []);

  const say = useCallback((message: string, kind: NoticeKind = "info") => {
    setNotice(message); setNoticeKind(kind);
  }, []);

  const loadEntries = useCallback(async () => {
    if (!supabase) return;
    setLoading(true); setLoadError("");
    const { data, error } = await supabase.from("journal_entries").select("*").order("updated_at", { ascending:false });
    if (error) { setLoadError(error.message); say(`Could not load entries: ${error.message}`, "error"); }
    else setEntries((data || []) as Entry[]);
    setLoading(false);
  }, [say]);
  useEffect(() => { if (supabaseConfigured) void loadEntries(); else setLoading(false); }, [loadEntries]);

  const visible = useMemo(() => entries.filter(e => e.category === category &&
    `${e.title} ${plainText(e.body)} ${(e.tags || []).join(" ")}`.toLowerCase().includes(search.toLowerCase())), [entries, category, search]);
  const recent = useMemo(() => [...entries].sort((a,b)=>b.updated_at.localeCompare(a.updated_at)).slice(0,4), [entries]);
  const safeBody = mounted && selected ? sanitizeHtml(selected.body) : "";

  function startNew(target: Category) {
    setCategory(target); setEditingId(null); setTitle(""); setDate(today()); setTags(""); setBody("");
    setPage("Editor"); setNotice("");
  }
  function startEdit(e: Entry) {
    setEditingId(e.id); setCategory(e.category); setTitle(e.title); setDate(e.entry_date);
    setTags((e.tags || []).join(", ")); setBody(e.body); setPage("Editor"); setNotice("");
  }
  async function saveEntry() {
    if (!supabase) return;
    if (!title.trim() || !plainText(body).trim()) { say("Add a title and some journal content before saving.", "error"); return; }
    setBusy(true); setNotice("");
    const payload = { title:title.trim(), category, entry_date:date || today(),
      tags:tags.split(",").map(t=>t.trim()).filter(Boolean), body:sanitizeHtml(body), updated_at:new Date().toISOString() };
    const result = editingId
      ? await supabase.from("journal_entries").update(payload).eq("id", editingId).select().single()
      : await supabase.from("journal_entries").insert(payload).select().single();
    if (result.error) { say(result.error.message, "error"); }
    else {
      const saved = result.data as Entry;
      await loadEntries();
      setSelected(saved); setPage("Detail"); say("Entry saved to the online database.", "success");
    }
    setBusy(false);
  }
  async function deleteEntry(id: string) {
    if (!supabase || !confirm("Permanently delete this journal entry and its attachments?")) return;
    setBusy(true);
    // Remove stored files first so storage objects are not orphaned.
    const { data: files } = await supabase.from("journal_attachments").select("file_path").eq("entry_id", id);
    const paths = (files || []).map(f => f.file_path).filter(Boolean);
    if (paths.length) {
      const { error: storageError } = await supabase.storage.from("journal-files").remove(paths);
      if (storageError) console.warn("Attachment cleanup warning:", storageError.message);
    }
    const { error } = await supabase.from("journal_entries").delete().eq("id", id);
    if (error) say(error.message, "error");
    else {
      setEntries(prev => prev.filter(e => e.id !== id));
      setSelected(null); setPage(category); say("Entry deleted.", "success");
    }
    setBusy(false);
  }
  async function deleteAttachment(a: Attachment) {
    if (!supabase || !confirm(`Delete "${a.file_name}"?`)) return;
    if (a.file_path) await supabase.storage.from("journal-files").remove([a.file_path]);
    const { error } = await supabase.from("journal_attachments").delete().eq("id", a.id);
    if (error) say(error.message, "error");
    else setAttachments(prev => prev.filter(x => x.id !== a.id));
  }
  async function uploadFiles(files: FileList | null) {
    if (!supabase || !selected || !files?.length) return;
    setBusy(true);
    for (const file of Array.from(files)) {
      const path = `${selected.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
      const { error } = await supabase.storage.from("journal-files").upload(path, file, { upsert:false });
      if (!error) {
        const { data } = supabase.storage.from("journal-files").getPublicUrl(path);
        const { error: dbError } = await supabase.from("journal_attachments")
          .insert({ entry_id:selected.id, file_name:file.name, file_path:path, public_url:data.publicUrl });
        if (dbError) say(`Uploaded "${file.name}" but could not save its record: ${dbError.message}`, "error");
      } else say(`Could not upload "${file.name}": ${error.message}`, "error");
    }
    const { data, error } = await supabase.from("journal_attachments").select("*").eq("entry_id", selected.id).order("created_at");
    if (!error) setAttachments((data || []) as Attachment[]);
    setBusy(false);
  }
  async function showDetail(e: Entry) {
    setSelected(e); setCategory(e.category); setPage("Detail"); setNotice("");
    if (supabase) {
      const { data, error } = await supabase.from("journal_attachments").select("*").eq("entry_id",e.id).order("created_at");
      if (error) say(`Could not load attachments: ${error.message}`, "error");
      setAttachments((data || []) as Attachment[]);
    }
  }
  async function backup() {
    if (!supabase) return;
    setBusy(true);
    const { data: atts, error } = await supabase.from("journal_attachments").select("*");
    if (error) say(`Backup may be incomplete: ${error.message}`, "error");
    const payload = buildBackup(entries, (atts || []) as Attachment[]);
    const blob = new Blob([JSON.stringify(payload,null,2)], {type:"application/json"});
    const a = document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=`quiet-place-backup-${today()}.json`; a.click(); URL.revokeObjectURL(a.href);
    say(`Backup downloaded with ${entries.length} ${entries.length===1?"entry":"entries"}. Note: attachment files themselves are not included — only their links.`, "success");
    setBusy(false);
  }
  async function restoreFile(file: File | undefined) {
    if (!file || !supabase) return;
    setBusy(true); setNotice("");
    try {
      const json = JSON.parse(await file.text());
      const result = parseBackup(json);
      if (!result.entries.length && !result.attachments.length) {
        say("No journal entries were found in that file. Use a JSON backup from this app or an export from the old HTML journal.", "error");
        setBusy(false); return;
      }
      const { data: existingEntries } = await supabase.from("journal_entries").select("id");
      const existingEntryIds = new Set(((existingEntries || []) as {id:string}[]).map(e => e.id));
      const toInsert = result.entries.filter(e => !existingEntryIds.has(e.id));
      const duplicates = result.entries.length - toInsert.length;
      let inserted = 0;
      for (let i = 0; i < toInsert.length; i += 100) {
        const chunk = toInsert.slice(i, i + 100).map(e => ({
          id: e.id, title: e.title, category: e.category, entry_date: e.entry_date,
          tags: e.tags, body: e.body,
          ...(e.created_at ? { created_at: e.created_at } : {}),
          ...(e.updated_at ? { updated_at: e.updated_at } : {}),
        }));
        const { error } = await supabase.from("journal_entries").insert(chunk);
        if (error) { say(`Import stopped: ${error.message}`, "error"); setBusy(false); return; }
        inserted += chunk.length;
      }
      // Attachment records: only for entries that now exist, skipping duplicates.
      const { data: allEntries } = await supabase.from("journal_entries").select("id");
      const liveIds = new Set(((allEntries || []) as {id:string}[]).map(e => e.id));
      const { data: existingAtts } = await supabase.from("journal_attachments").select("id");
      const existingAttIds = new Set(((existingAtts || []) as {id:string}[]).map(a => a.id));
      let attsInserted = 0;
      for (const a of result.attachments) {
        if (!liveIds.has(a.entry_id) || existingAttIds.has(a.id) || !a.file_path) continue;
        const { error } = await supabase.from("journal_attachments")
          .insert({ id: a.id, entry_id: a.entry_id, file_name: a.file_name, file_path: a.file_path, public_url: a.public_url, created_at: a.created_at });
        if (!error) attsInserted += 1;
      }
      await loadEntries();
      const parts = [`Restored ${inserted} ${inserted===1?"entry":"entries"}`];
      if (duplicates) parts.push(`skipped ${duplicates} duplicate${duplicates===1?"":"s"}`);
      if (result.skipped) parts.push(`skipped ${result.skipped} invalid record${result.skipped===1?"":"s"}`);
      if (attsInserted) parts.push(`${attsInserted} attachment link${attsInserted===1?"":"s"}`);
      say(parts.join(" · ") + ". Attachment files are not included in JSON backups — re-upload files from each entry's Attachments panel." + (result.warnings.length ? ` (${result.warnings.length} record${result.warnings.length===1?"":"s"} needed adjustment.)` : ""), inserted ? "success" : "info");
    } catch (err) {
      say(`Could not read that file: ${err instanceof Error ? err.message : "invalid JSON"}`, "error");
    }
    setBusy(false);
    if (importRef.current) importRef.current.value = "";
  }

  if (!supabaseConfigured) return <main className="setup"><div className="setup-card"><div className="eyebrow">SETUP REQUIRED</div><h1>The Quiet Place.</h1><p>Connect your Supabase project to activate the online journal database.</p><ol><li>Create a Supabase project at supabase.com.</li><li>In the SQL Editor, run all of <code>supabase/schema.sql</code>.</li><li>Copy your project URL and anon/publishable key.</li><li>Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Vercel environment variables (and local <code>.env.local</code> for development).</li><li>Redeploy the site.</li></ol><p className="hint">Do not add a service-role key to frontend environment variables. See README.md for full instructions.</p></div></main>;

  return <div className="app">
    <aside className="sidebar">
      <div className="brand"><h1>The Quiet Place.</h1><p>A JOURNAL OF FAITH &amp; REFLECTION</p></div>
      <div><div className="nav-label">YOUR JOURNAL</div><nav aria-label="Journal sections">{navItems.map(item=>{const Icon=item.icon;const active=page===item.label || (page==="Editor" && category===item.label) || (page==="Detail" && selected?.category===item.label);return <button key={item.label} className={active?"active":""} aria-current={active?"page":undefined} onClick={()=>{if(item.label==="Home")setPage("Home");else {setCategory(item.label as Category);setSearch("");setPage(item.label as Category);}}}><Icon size={17} aria-hidden="true"/>{item.label}</button>})}</nav></div>
      <div className="side-bottom">A quiet space to listen, learn, remember and grow.<br/>“Grow in grace.”</div>
    </aside>
    <main className="main">
      <header className="topbar"><span className="crumb">PERSONAL JOURNAL / {page.toString().toUpperCase()}</span><div className="top-actions"><span className="online"><Cloud size={14}/> Online database</span><button className="btn" onClick={()=>void backup()} disabled={busy}><Download size={15}/> Backup</button><button className="btn" onClick={()=>importRef.current?.click()} disabled={busy}><Upload size={15}/> Restore</button><input ref={importRef} type="file" accept="application/json,.json" hidden aria-label="Restore journal from JSON file" onChange={e=>void restoreFile(e.target.files?.[0])}/><button className="btn" onClick={()=>void loadEntries()} disabled={busy}><RefreshCw size={15}/> Refresh</button></div></header>
      <div className="public-warning" role="note"><AlertTriangle size={15} aria-hidden="true"/><span><strong>Public journal:</strong> this site has no login. Anyone who finds it can read, add, edit and delete every entry and attachment. Do not store private or sensitive information here.</span></div>
      {notice && <div className={`notice notice-${noticeKind}`} role={noticeKind==="error"?"alert":"status"}>{noticeKind==="success"&&<CheckCircle2 size={15} aria-hidden="true"/>}{notice}<button onClick={()=>setNotice("")} aria-label="Dismiss message"><X size={14}/></button></div>}
      {page==="Home" && <><section className="welcome"><div className="eyebrow">YOUR PERSONAL SPACE</div><h2>Grow in grace.</h2><p>A place to preserve what God teaches you through His Word, through study, and through the quiet moments of reflection.</p></section>
        <div className="quote"><small>A THOUGHT TO CARRY</small><blockquote>“Draw nigh to God, and he will draw nigh to you.”</blockquote><cite>James 4:8 · King James Version</cite></div>
        <div className="stats"><div><strong>{entries.length}</strong><span>Journal entries</span></div><div><strong>{entries.filter(e=>e.category==="Sermons").length}</strong><span>Sermons saved</span></div><div><strong>{entries.filter(e=>e.category==="SOP Studies").length}</strong><span>SOP studies</span></div></div>
        <div className="section-head"><h3>Recently written</h3><button className="primary btn" onClick={()=>startNew("Sermons")}><Plus size={15}/> New entry</button></div>
        <EntryList loading={loading} error={loadError} entries={recent} onRetry={()=>void loadEntries()} onOpen={e=>void showDetail(e)}/></>}
      {categories.includes(page as Category) && <><div className="eyebrow">YOUR COLLECTION</div><h2 className="page-title">{page}</h2><p className="page-desc">Your notes, thoughts and study records, saved in your online database.</p>
        <div className="toolbar"><div className="searchbox"><Search size={16} aria-hidden="true"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search titles, notes and tags…" aria-label={`Search ${page} entries`}/></div><button className="primary btn" onClick={()=>startNew(category)}><Plus size={15}/> New entry</button></div>
        <EntryList loading={loading} error={loadError} entries={visible} onRetry={()=>void loadEntries()} onOpen={e=>void showDetail(e)}/></>}
      {page==="Editor" && <><div className="eyebrow">JOURNAL EDITOR</div><h2 className="page-title">{editingId?"Edit entry":"New entry"}</h2><p className="page-desc">Write, format and save your study. Changes are sent to the online database when you save.</p>
        <div className="toolbar"><button className="btn" onClick={()=>setPage(category)}><ArrowLeft size={15}/> Back</button></div>
        <div className="editor-wrap"><div className="editor-head"><label className="sr-only" htmlFor="entry-title">Entry title</label><input id="entry-title" className="title-input" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Give this entry a title…"/><div className="editor-meta"><label className="sr-only" htmlFor="entry-category">Category</label><select id="entry-category" value={category} onChange={e=>setCategory(e.target.value as Category)} aria-label="Category">{categories.map(c=><option key={c}>{c}</option>)}</select><label className="sr-only" htmlFor="entry-date">Entry date</label><input id="entry-date" type="date" value={date} onChange={e=>setDate(e.target.value)} aria-label="Entry date"/><label className="sr-only" htmlFor="entry-tags">Tags</label><input id="entry-tags" value={tags} onChange={e=>setTags(e.target.value)} placeholder="Tags (comma separated)" aria-label="Tags, comma separated"/></div></div><Editor content={body} onChange={setBody}/><div className="editor-footer"><span>Rich-text editor · Online database</span><div className="editor-actions"><button className="primary btn" disabled={busy} onClick={()=>void saveEntry()}>{busy?"Saving…":"Save entry"}</button></div></div></div></>}
      {page==="Detail" && selected && <><div className="eyebrow">{selected.category.toUpperCase()}</div><h2 className="page-title">{selected.title}</h2><p className="page-desc">{prettyDate(selected.entry_date)}{selected.tags.length?` · ${selected.tags.join(", ")}`:""}</p><div className="toolbar"><button className="btn" onClick={()=>setPage(selected.category)}><ArrowLeft size={15}/> Back</button><button className="primary btn" onClick={()=>startEdit(selected)}>Edit entry</button><button className="btn danger" onClick={()=>void deleteEntry(selected.id)} disabled={busy}><Trash2 size={15}/> Delete</button></div>{safeBody&&<article className="detail-content" dangerouslySetInnerHTML={{__html:safeBody}}/>}<div className="attachments"><div className="section-head"><h3>Attachments</h3><label className="btn"><Paperclip size={15}/> Add files<input type="file" multiple hidden onChange={e=>void uploadFiles(e.target.files)} aria-label="Upload attachment files"/></label></div>{attachments.map(a=><div className="file-row" key={a.id}><a href={a.public_url} target="_blank" rel="noreferrer"><FileText size={16}/>{a.file_name}</a><button className="btn danger icon-btn" onClick={()=>void deleteAttachment(a)} aria-label={`Delete ${a.file_name}`}><Trash2 size={14}/></button></div>)}{!attachments.length&&<p className="muted">No attachments yet.</p>}</div></>}
    </main>
  </div>;
}

function EntryList({loading,error,entries,onRetry,onOpen}:{loading:boolean;error:string;entries:Entry[];onRetry:()=>void;onOpen:(e:Entry)=>void}) {
  if (loading) return <div className="empty" role="status"><strong>Loading your journal…</strong>Please wait while entries are fetched from the database.</div>;
  if (error) return <div className="empty error-state" role="alert"><strong>Could not load entries.</strong>{error}<button className="btn" onClick={onRetry}><RefreshCw size={15}/> Try again</button></div>;
  return <div className="entries">{entries.length?entries.map(e=><EntryCard key={e.id} entry={e} onClick={()=>onOpen(e)}/>):<Empty/>}</div>;
}

function EntryCard({entry,onClick}:{entry:Entry;onClick:()=>void}) {
  const summary=plainText(entry.body);
  return <button className="entry-card" onClick={onClick}><span className="tag">{entry.category}</span><h4>{entry.title}</h4><p>{summary.slice(0,150)||"No writing yet."}</p><div className="entry-meta">{prettyDate(entry.entry_date)}{entry.tags?.length?` · ${entry.tags.join(", ")}`:""}</div></button>;
}
function Empty(){return <div className="empty"><strong>Your journal begins here.</strong>Create your first entry and keep the lesson close.</div>}
