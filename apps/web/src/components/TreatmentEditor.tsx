"use client";

import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Highlight from "@tiptap/extension-highlight";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import {
  Bold,
  CheckSquare,
  Heading1,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Table2,
  Underline as UnderlineIcon,
} from "lucide-react";

export interface DocTemplateOption {
  id: string;
  name: string;
  slash_command: string;
  description: string | null;
  content_html: string;
}

interface TreatmentEditorProps {
  templates: DocTemplateOption[];
  initialHtml: string;
  disabled?: boolean;
  onChange: (payload: { json: Record<string, unknown>; html: string }) => void;
}

export function TreatmentEditor({
  templates,
  initialHtml,
  disabled = false,
  onChange,
}: TreatmentEditorProps) {
  const [selectedTemplate, setSelectedTemplate] = useState("");

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      Highlight,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        class:
          "min-h-[240px] max-w-none p-4 text-[14px] leading-relaxed text-charcoal-ink focus:outline-none [&_h1]:font-display [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-botanical-teal [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-botanical-teal [&_h3]:font-display [&_h3]:text-base [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_mark]:bg-yellow-200 [&_mark]:px-0.5 [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-hairline-border [&_th]:bg-soft-sage [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_td]:border [&_td]:border-hairline-border [&_td]:px-2.5 [&_td]:py-1.5 [&_ul[data-type=taskList]]:list-none [&_ul[data-type=taskList]]:pl-1 [&_li[data-type=taskItem]]:flex [&_li[data-type=taskItem]]:items-start [&_li[data-type=taskItem]]:gap-2",
      },
    },
    onUpdate({ editor: ed }) {
      onChange({
        json: ed.getJSON() as Record<string, unknown>,
        html: ed.getHTML(),
      });
    },
  });

  useEffect(() => {
    if (editor) {
      editor.setEditable(!disabled);
    }
  }, [editor, disabled]);

  const insertTemplate = (templateId: string) => {
    if (!editor || !templateId) return;
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    editor.chain().focus().insertContent(tpl.content_html).run();
    setSelectedTemplate("");
  };

  if (!editor) {
    return (
      <div className="rounded-xl border border-hairline-border bg-white p-6 text-[13px] text-muted-gray">
        Initializing editor...
      </div>
    );
  }

  const btnCls = (active: boolean) =>
    `inline-flex h-8 w-8 items-center justify-center rounded-md border text-[12px] transition-colors ${
      active
        ? "border-botanical-teal bg-soft-sage text-botanical-teal"
        : "border-transparent text-slate-gray hover:bg-warm-alabaster hover:text-charcoal-ink"
    }`;

  return (
    <div className="overflow-hidden rounded-xl border border-hairline-border bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline-border bg-warm-alabaster/70 px-3 py-2">
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            disabled={disabled}
            title="Heading 1"
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={btnCls(editor.isActive("heading", { level: 1 }))}
          >
            <Heading1 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            title="Heading 2"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={btnCls(editor.isActive("heading", { level: 2 }))}
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <span className="mx-1 h-4 w-px bg-hairline-border" />
          <button
            type="button"
            disabled={disabled}
            title="Bold"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={btnCls(editor.isActive("bold"))}
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            title="Italic"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={btnCls(editor.isActive("italic"))}
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            title="Underline"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={btnCls(editor.isActive("underline"))}
          >
            <UnderlineIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            title="Highlight"
            onClick={() => editor.chain().focus().toggleHighlight().run()}
            className={btnCls(editor.isActive("highlight"))}
          >
            <Highlighter className="h-4 w-4" />
          </button>
          <span className="mx-1 h-4 w-px bg-hairline-border" />
          <button
            type="button"
            disabled={disabled}
            title="Bullet List"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={btnCls(editor.isActive("bulletList"))}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            title="Numbered List"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={btnCls(editor.isActive("orderedList"))}
          >
            <ListOrdered className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            title="Checklist"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={btnCls(editor.isActive("taskList"))}
          >
            <CheckSquare className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            title="Insert Table"
            onClick={() =>
              editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
            }
            className={btnCls(editor.isActive("table"))}
          >
            <Table2 className="h-4 w-4" />
          </button>
        </div>

        <select
          disabled={disabled}
          value={selectedTemplate}
          onChange={(e) => insertTemplate(e.target.value)}
          className="rounded-lg border border-hairline-border bg-white px-2.5 py-1.5 text-[12px] font-medium text-charcoal-ink focus:border-botanical-teal focus:outline-none"
        >
          <option value="">/ Templates: Insert Protocol</option>
          {templates.map((tpl) => (
            <option key={tpl.id} value={tpl.id}>
              {tpl.slash_command} — {tpl.name}
            </option>
          ))}
        </select>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
