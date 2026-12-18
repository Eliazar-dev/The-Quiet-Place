 "use client";
import { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import { Bold, Italic, Underline as UnderlineIcon, List, ListOrdered, Quote, Heading2, Heading3, RemoveFormatting } from "lucide-react";
import { sanitizeHtml } from "@/lib/sanitize";

export function Editor({content,onChange}:{content:string;onChange:(value:string)=>void}) {
  // Tracks the last HTML this editor emitted (or was given) so the
  // content -> onUpdate -> content loop cannot retrigger setContent.
  const lastSynced = useRef<string | null>(null);
  const editor=useEditor({
    extensions:[StarterKit,Underline,Placeholder.configure({placeholder:"Begin writing here…"})],
    content: typeof window === "undefined" ? "" : sanitizeHtml(content),
    immediatelyRender:false,
    onUpdate:({editor})=>{
      const html=editor.getHTML();
      lastSynced.current=html;
      onChange(html);
    }
  });
  useEffect(()=>{
    if(!editor) return;
    if(lastSynced.current===null){ lastSynced.current=content; return; }
    if(content===lastSynced.current) return;
    lastSynced.current=content;
    const safe=typeof window === "undefined" ? "" : sanitizeHtml(content);
    if(editor.getHTML()!==safe) editor.commands.setContent(safe||"",false);
  },[editor,content]);
  if(!editor) return <div className="editor-area">Loading editor…</div>;
  const controls=[
    {label:"Bold",icon:Bold,run:()=>editor.chain().focus().toggleBold().run()},
    {label:"Italic",icon:Italic,run:()=>editor.chain().focus().toggleItalic().run()},
    {label:"Underline",icon:UnderlineIcon,run:()=>editor.chain().focus().toggleUnderline().run()},
    {label:"Heading",icon:Heading2,run:()=>editor.chain().focus().toggleHeading({level:2}).run()},
    {label:"Subheading",icon:Heading3,run:()=>editor.chain().focus().toggleHeading({level:3}).run()},
    {label:"Bullet list",icon:List,run:()=>editor.chain().focus().toggleBulletList().run()},
    {label:"Numbered list",icon:ListOrdered,run:()=>editor.chain().focus().toggleOrderedList().run()},
    {label:"Quote",icon:Quote,run:()=>editor.chain().focus().toggleBlockquote().run()},
    {label:"Clear formatting",icon:RemoveFormatting,run:()=>editor.chain().focus().clearNodes().unsetAllMarks().run()}
  ];
  return <><div className="formatbar" role="toolbar" aria-label="Text formatting">{controls.map(c=>{const Icon=c.icon;return <button type="button" key={c.label} title={c.label} aria-label={c.label} onClick={c.run}><Icon size={16}/></button>})}</div><EditorContent editor={editor} className="editor-area"/></>;
}
