"use client";

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Plus, Trash2, Filter, StickyNote, Calendar, Paperclip,
  Image as ImageIcon, FileText, X, ExternalLink, Search,
  ChevronDown, ChevronUp, Pin, BookHeart, Pencil, Edit3,
  CheckSquare, Square, Sparkles, Check, RotateCcw, Download,
  CalendarPlus, Link2, Eye, Heading1, Bold, Code
} from 'lucide-react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { format, parseISO } from 'date-fns';
import { saveAttachmentBlob, getAttachmentBlob, deleteAttachmentBlob } from '@/lib/db';
import PdfAnnotatorModal from '@/components/PdfAnnotatorModal';

type AttachmentMeta = {
  id: string;
  name: string;
  type: string;
  size: number;
};

type Note = {
  id: string;
  title: string;
  content: string;
  subject: string;
  dateAdded: string;
  isPinned?: boolean;
  deletedAt?: string | null;
  attachments?: AttachmentMeta[];
};

type PendingAttachment = {
  meta: AttachmentMeta;
  file: File;
};

const TEMPLATES = [
  {
    label: 'Study Summary',
    subject: 'Study',
    content: '# Core Concept\n\n# Key Takeaways\n- [ ] Review main formulas\n- [ ] Solve 5 practice problems\n\n# Questions to Revisit\n1. ',
  },
  {
    label: 'Daily Plan',
    subject: 'Tasks',
    content: '# Top Priorities\n- [ ] \n- [ ] \n- [ ] \n\n# Notes & Reminders\n',
  },
  {
    label: 'Code / Bug Log',
    subject: 'Dev',
    content: '# Issue / Goal\n\n# Root Cause\n\n```\n// Paste code snippet here\n```',
  },
];

const getSubjectColor = (subject: string) => {
  const colors = [
    'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
    'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400',
  ];
  let hash = 0;
  for (let i = 0; i < subject.length; i++) {
    hash = subject.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

const renderFormattedInline = (
  text: string,
  onSelectWikiLink?: (title: string) => void
) => {
  const parts = text.split(/(\*\*.*?\*\*|`.*?`|\[\[.*?\]\])/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-bold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-300 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('[[') && part.endsWith(']]') && part.length > 4) {
      const targetTitle = part.slice(2, -2);
      return (
        <button
          key={i}
          type="button"
          onClick={() => onSelectWikiLink?.(targetTitle)}
          className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400 underline decoration-indigo-400/50 hover:text-indigo-500 font-semibold"
        >
          <Link2 size={11} />
          {targetTitle}
        </button>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
};

const NoteCard = ({
  note,
  backlinks,
  isTrashView,
  onDelete,
  onRestore,
  onTogglePin,
  onEdit,
  onExportMd,
  onToggleChecklistLine,
  onAnnotatePdf,
  onSelectWikiLink,
  blobUrls,
  openAttachment,
}: {
  note: Note;
  backlinks: Note[];
  isTrashView: boolean;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  onTogglePin: (id: string) => void;
  onEdit: (note: Note) => void;
  onExportMd: (note: Note) => void;
  onToggleChecklistLine: (noteId: string, lineIndex: number) => void;
  onAnnotatePdf: (att: AttachmentMeta) => void;
  onSelectWikiLink: (title: string) => void;
  blobUrls: Record<string, string>;
  openAttachment: (att: AttachmentMeta) => void;
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const lines = note.content ? note.content.split('\n') : [];
  const isLongContent = lines.length > 6 || (note.content && note.content.length > 260);
  const visibleLines = isExpanded || !isLongContent ? lines : lines.slice(0, 6);

  const imageAttachments = (note.attachments || []).filter((a) => a.type.startsWith('image/'));
  const fileAttachments = (note.attachments || []).filter((a) => !a.type.startsWith('image/'));

  return (
    <div
      className={`bg-white dark:bg-slate-900 p-5 rounded-3xl flex flex-col group relative overflow-hidden transition-all duration-300 h-fit ${
        note.isPinned && !isTrashView
          ? 'border-2 border-indigo-400/60 dark:border-indigo-500/50 shadow-md'
          : 'border border-slate-200/70 dark:border-slate-800 shadow-sm'
      }`}
    >
      {/* Card Header */}
      <div className="flex justify-between items-center gap-2 mb-3">
        <span
          className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg ${getSubjectColor(
            note.subject
          )}`}
        >
          {note.subject}
        </span>

        <div className="flex items-center gap-1">
          {isTrashView ? (
            <>
              <button
                onClick={() => onRestore(note.id)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-400 hover:bg-emerald-100 transition-colors"
                title="Restore Note"
              >
                <RotateCcw size={13} /> Restore
              </button>
              <button
                onClick={() => onDelete(note.id)}
                className="p-2 rounded-xl text-rose-500 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 transition-colors"
                title="Delete Forever"
              >
                <Trash2 size={14} />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => onExportMd(note)}
                className="text-slate-400 hover:text-indigo-500 bg-slate-50 dark:bg-slate-800 p-2 rounded-xl transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100"
                title="Export as Markdown (.md)"
              >
                <Download size={14} />
              </button>
              <button
                onClick={() => onEdit(note)}
                className="text-slate-400 hover:text-indigo-500 bg-slate-50 dark:bg-slate-800 p-2 rounded-xl transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100"
                title="Edit Note"
              >
                <Pencil size={14} />
              </button>
              <button
                onClick={() => onTogglePin(note.id)}
                className={`p-2 rounded-xl transition-all ${
                  note.isPinned
                    ? 'text-indigo-500 bg-indigo-50 dark:bg-indigo-900/40 opacity-100'
                    : 'text-slate-400 hover:text-indigo-500 bg-slate-50 dark:bg-slate-800 opacity-100 md:opacity-0 md:group-hover:opacity-100'
                }`}
                title={note.isPinned ? 'Unpin Note' : 'Pin Note'}
              >
                <Pin size={14} className={note.isPinned ? 'fill-current' : ''} />
              </button>
              <button
                onClick={() => onDelete(note.id)}
                className="text-slate-400 hover:text-rose-500 bg-slate-50 dark:bg-slate-800 p-2 rounded-xl transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100"
                title="Move to Trash"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}
        </div>
      </div>

      <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white mb-2.5">
        {note.title}
      </h3>

      {/* Formatted Body Content */}
      {note.content && (
        <div className="mb-4 flex-1 space-y-1.5">
          {visibleLines.map((line, idx) => {
            const uncheckedMatch = line.match(/^-\s\[\s\]\s(.*)$/);
            const checkedMatch = line.match(/^-\s[x]\s(.*)$/i);

            if (uncheckedMatch || checkedMatch) {
              const isChecked = Boolean(checkedMatch);
              const label = uncheckedMatch ? uncheckedMatch[1] : checkedMatch![1];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => !isTrashView && onToggleChecklistLine(note.id, idx)}
                  className="flex items-start gap-2 text-left w-full py-0.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:text-indigo-500 transition-colors"
                >
                  {isChecked ? (
                    <CheckSquare size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <Square size={15} className="text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span className={isChecked ? 'line-through text-slate-400' : ''}>
                    {renderFormattedInline(label, onSelectWikiLink)}
                  </span>
                </button>
              );
            }

            if (line.startsWith('# ')) {
              return (
                <h4
                  key={idx}
                  className="text-sm font-bold text-slate-900 dark:text-white pt-1"
                >
                  {renderFormattedInline(line.slice(2), onSelectWikiLink)}
                </h4>
              );
            }

            if (line.startsWith('```')) return null;

            return (
              <p
                key={idx}
                className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed"
              >
                {renderFormattedInline(line, onSelectWikiLink)}
              </p>
            );
          })}

          {isLongContent && (
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="mt-1.5 text-indigo-500 hover:text-indigo-400 text-xs font-bold flex items-center gap-1 transition-colors"
            >
              {isExpanded ? (
                <>
                  <ChevronUp size={14}/> Show Less
                </>
              ) : (
                <>
                  <ChevronDown size={14}/> Read More
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Image Attachments Grid */}
      {imageAttachments.length > 0 && (
        <div className="grid grid-cols-2 gap-2 mb-3">
          {imageAttachments.map((att) => {
            const url = blobUrls[att.id];
            return (
              <button
                key={att.id}
                onClick={() => openAttachment(att)}
                className="group/att relative aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800"
              >
                {url ? (
                  <img
                    src={url}
                    alt={att.name}
                    className="w-full h-full object-cover group-hover/att:scale-105 transition-transform"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    Loading...
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Full-Width Document / PDF Attachment Rows */}
      {fileAttachments.length > 0 && (
        <div className="space-y-2 mb-4">
          {fileAttachments.map((att) => {
            const isPdf =
              att.type === 'application/pdf' || att.name.toLowerCase().endsWith('.pdf');
            return (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <FileText className="text-indigo-500 shrink-0" size={16}/>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                    {att.name}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openAttachment(att)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200/70 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold transition-colors"
                    title="Open file in new tab"
                  >
                    <ExternalLink size={12}/>
                    View
                  </button>

                  {isPdf && !isTrashView && (
                    <button
                      type="button"
                      onClick={() => onAnnotatePdf(att)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold transition-colors shadow-sm"
                      title="Draw & annotate on this PDF"
                    >
                      <Edit3 size={12}/>
                      Annotate
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bi-Directional Backlinks Footer */}
      {backlinks.length > 0 && (
        <div className="mb-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Linked Mentions ({backlinks.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {backlinks.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectWikiLink(b.title)}
                className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 font-medium"
              >
                ← {b.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Card Footer */}
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] sm:text-xs text-slate-400 font-medium mt-auto">
        <div className="flex items-center gap-1.5">
          <Calendar size={13}/>
          {format(parseISO(note.dateAdded), 'MMM dd, yyyy - h:mm a')}
        </div>
        {note.attachments && note.attachments.length > 0 && (
          <div className="flex items-center gap-1 text-indigo-500">
            <Paperclip size={12}/>
            <span>{note.attachments.length}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default function NotesClient() {
  const [notes, setNotes] = useLocalStorage<Note[]>('hub-notes', []);

  // Form & Editing State
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [subject, setSubject] = useState('');
  const [existingAttachments, setExistingAttachments] = useState<AttachmentMeta[]>([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<string[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);

  // Clean Editor UI Toggles
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [showTemplatesMenu, setShowTemplatesMenu] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Active PDF Annotator Modal State
const [annotatingPdf, setAnnotatingPdf] = useState<AttachmentMeta | null>(null);
  // Object URLs Cache
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  // Search, Filter & Trash View State
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<string>('All');
  const [viewTrash, setViewTrash] = useState<boolean>(false);
const searchInputRef = useRef<HTMLInputElement | null>(null);
  const activeNotes = notes.filter((n) => !n.deletedAt);
  const trashedNotes = notes.filter((n) => Boolean(n.deletedAt));

  const uniqueSubjects = Array.from(new Set(activeNotes.map((n) => n.subject)));
  if (uniqueSubjects.length === 0) uniqueSubjects.push('General', 'Thoughts');

  // Ctrl+K / Cmd+K shortcut to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Load attachment blobs from IndexedDB
  useEffect(() => {
    let active = true;

    async function loadAttachmentUrls() {
      const newUrls: Record<string, string> = {};
      for (const note of notes) {
        if (!note.attachments) continue;
        for (const att of note.attachments) {
          if (!blobUrls[att.id]) {
            try {
              const blob = await getAttachmentBlob(att.id);
              if (blob && active) {
                newUrls[att.id] = URL.createObjectURL(blob);
              }
            } catch (err) {
              console.error(`Error loading blob for ${att.id}`, err);
            }
          }
        }
      }
      if (active && Object.keys(newUrls).length > 0) {
        setBlobUrls((prev) => ({ ...prev, ...newUrls }));
      }
    }

    loadAttachmentUrls();
    return () => {
      active = false;
    };
  }, [notes]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsProcessingFiles(true);
    const newPending: PendingAttachment[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      newPending.push({
        meta: { id, name: file.name, type: file.type, size: file.size },
        file,
      });
    }

    setPendingAttachments((prev) => [...prev, ...newPending]);
    setIsProcessingFiles(false);
    e.target.value = '';
  };

  const openAttachmentInNewTab = async (att: AttachmentMeta) => {
    try {
      let url = blobUrls[att.id];
      if (!url) {
        const blob = await getAttachmentBlob(att.id);
        if (blob) {
          url = URL.createObjectURL(blob);
          setBlobUrls((prev) => ({ ...prev, [att.id]: url }));
        }
      }
      if (url) {
        window.open(url, '_blank');
      } else {
        alert('File binary not found in local storage database.');
      }
    } catch (e) {
      console.error('Failed to open attachment', e);
      alert('Could not open attachment.');
    }
  };

  const removePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((att) => att.meta.id !== id));
  };

  const removeExistingAttachment = (id: string) => {
    setExistingAttachments((prev) => prev.filter((att) => att.id !== id));
    setRemovedAttachmentIds((prev) => [...prev, id]);
  };

  const resetForm = () => {
    setEditingNoteId(null);
    setTitle('');
    setContent('');
    setSubject('');
    setExistingAttachments([]);
    setRemovedAttachmentIds([]);
    setPendingAttachments([]);
    setEditorMode('write');
  };

  const startEditingNote = (note: Note) => {
    setEditingNoteId(note.id);
    setTitle(note.title);
    setContent(note.content);
    setSubject(note.subject);
    setExistingAttachments(note.attachments || []);
    setRemovedAttachmentIds([]);
    setPendingAttachments([]);
    setEditorMode('write');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleContentChange = (val: string) => {
    const replaced = val
      .replace(/(^|\n)\/h1\s$/i, '$1# ')
      .replace(/(^|\n)\/todo\s$/i, '$1- [ ] ')
      .replace(/(^|\n)\/code\s$/i, '$1`code`');
    setContent(replaced);
  };

  const insertSnippet = (snippet: string) => {
    setEditorMode('write');
    setContent((prev) => {
      if (!prev) return snippet;
      const needsNewline = snippet.startsWith('# ') || snippet.startsWith('- [ ] ');
      return needsNewline ? `${prev}\n${snippet}` : `${prev} ${snippet}`;
    });
    textareaRef.current?.focus();
  };

  const handleOpenDailyNote = () => {
    const todayTitle = `Daily Note — ${format(new Date(), 'MMM dd, yyyy')}`;
    const existing = activeNotes.find((n) => n.title === todayTitle);
    if (existing) {
      startEditingNote(existing);
      return;
    }
    resetForm();
    setTitle(todayTitle);
    setSubject('Daily');
    setContent('# Focus Today\n- [ ] \n- [ ] \n\n# Quick Log\n');
    setViewTrash(false);
  };

  const handleExportMarkdown = (note: Note) => {
    const md = `# ${note.title}\nSubject: ${note.subject} | Date: ${format(
      parseISO(note.dateAdded),
      'PPP p'
    )}\n\n${note.content}`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'note'}.md`;
    a.click();
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !title.trim() &&
      !content.trim() &&
      pendingAttachments.length === 0 &&
      existingAttachments.length === 0
    ) {
      return;
    }

    for (const removedId of removedAttachmentIds) {
      await deleteAttachmentBlob(removedId);
    }

    for (const pending of pendingAttachments) {
      await saveAttachmentBlob(pending.meta.id, pending.file);
      const localUrl = URL.createObjectURL(pending.file);
      setBlobUrls((prev) => ({ ...prev, [pending.meta.id]: localUrl }));
    }

    const savedAttachmentsMeta: AttachmentMeta[] = pendingAttachments.map((p) => p.meta);

    if (editingNoteId) {
      setNotes(
        notes.map((n) =>
          n.id === editingNoteId
            ? {
                ...n,
                title: title.trim() || 'Untitled Note',
                content: content.trim(),
                subject: subject.trim() || 'General',
                attachments: [...existingAttachments, ...savedAttachmentsMeta],
              }
            : n
        )
      );
    } else {
      const newNote: Note = {
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        title: title.trim() || 'Untitled Note',
        content: content.trim(),
        subject: subject.trim() || 'General',
        dateAdded: new Date().toISOString(),
        isPinned: false,
        deletedAt: null,
        attachments: savedAttachmentsMeta,
      };
      setNotes([newNote, ...notes]);
    }

    resetForm();
  };

  const handleDeleteNote = async (id: string) => {
    const target = notes.find((n) => n.id === id);
    if (!target) return;

    if (target.deletedAt) {
      if (target.attachments) {
        for (const att of target.attachments) {
          await deleteAttachmentBlob(att.id);
        }
      }
      setNotes(notes.filter((n) => n.id !== id));
    } else {
      if (editingNoteId === id) resetForm();
      setNotes(
        notes.map((n) =>
          n.id === id ? { ...n, deletedAt: new Date().toISOString(), isPinned: false } : n
        )
      );
    }
  };

  const handleRestoreNote = (id: string) => {
    setNotes(notes.map((n) => (n.id === id ? { ...n, deletedAt: null } : n)));
  };

  const handleTogglePin = (id: string) => {
    setNotes(notes.map((n) => (n.id === id ? { ...n, isPinned: !n.isPinned } : n)));
  };

  const handleToggleChecklistLine = (noteId: string, lineIndex: number) => {
    setNotes(
      notes.map((note) => {
        if (note.id !== noteId) return note;
        const lines = note.content.split('\n');
        const target = lines[lineIndex];
        if (!target) return note;

        if (/^-\s\[\s\]\s/.test(target)) {
          lines[lineIndex] = target.replace(/^-\s\[\s\]\s/, '- [x] ');
        } else if (/^-\s\[x\]\s/i.test(target)) {
          lines[lineIndex] = target.replace(/^-\s\[x\]\s/i, '- [ ] ');
        }
        return { ...note, content: lines.join('\n') };
      })
    );
  };

  const applyTemplate = (tpl: (typeof TEMPLATES)[number]) => {
    if (!subject) setSubject(tpl.subject);
    setContent((prev) => (prev ? `${prev}\n\n${tpl.content}` : tpl.content));
    setShowTemplatesMenu(false);
    setEditorMode('write');
  };

  const sourceList = viewTrash ? trashedNotes : activeNotes;

  const processedNotes = sourceList
    .filter((note) => {
      const matchesSubject =
        viewTrash || activeFilter === 'All' || note.subject === activeFilter;

      const query = searchQuery.trim().toLowerCase();
      if (!query) return matchesSubject;

      const matchesTitle = note.title.toLowerCase().includes(query);
      const matchesContent = note.content.toLowerCase().includes(query);
      const matchesAttachmentName = note.attachments?.some((att) =>
        att.name.toLowerCase().includes(query)
      );

      return matchesSubject && (matchesTitle || matchesContent || matchesAttachmentName);
    })
    .sort((a, b) => {
      if (!viewTrash) {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
      }
      return new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime();
    });

  return (
    <main className="p-4 sm:p-6 md:p-8 w-full min-h-screen bg-slate-50 dark:bg-slate-950 pt-20 md:pt-8 transition-all">
      {/* On-Screen PDF Annotator Modal */}
      {annotatingPdf && (
  <PdfAnnotatorModal
    attachmentId={annotatingPdf.id}
    fileName={annotatingPdf.name}
    onClose={() => setAnnotatingPdf(null)}
    onSaved={(newBlobUrl) => {
      setBlobUrls((prev) => ({ ...prev, [annotatingPdf.id]: newBlobUrl }));
    }}
  />
)}

      {/* Page Header */}
      <header className="mb-6 md:mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 dark:text-white flex items-center gap-3">
            <StickyNote className="text-indigo-500 shrink-0" size={32}/>
            Notes & Thoughts
          </h1>
          <p className="text-sm sm:text-base text-slate-500 mt-1 sm:mt-2">
            Offline-first notes, wiki links, checklists, and on-screen PDF annotation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenDailyNote}
            className="flex items-center gap-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 dark:text-indigo-300 px-3.5 py-2.5 rounded-xl font-bold transition-colors text-xs sm:text-sm"
          >
            <CalendarPlus size={18}/>
            Today&apos;s Note
          </button>

          <Link className="flex items-center gap-2 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:hover:bg-rose-900/50 dark:text-rose-400 px-3.5 py-2.5 rounded-xl font-bold transition-colors text-xs sm:text-sm" href="/diary">
            <BookHeart size={18}/>
            Personal Diary
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 md:gap-8 items-start">
        {/* Left Column: Clean De-Clustered Editor */}
        <div className="xl:col-span-5 xl:sticky xl:top-8">
          <form
            onSubmit={handleSaveNote}
            className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col gap-3.5"
          >
            {/* Editor Top Bar */}
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white">
                {editingNoteId ? 'Edit Note' : 'New Note'}
              </h2>

              <div className="flex items-center gap-1.5">
                {/* Templates Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowTemplatesMenu((prev) => !prev)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors"
                  >
                    <Sparkles className="text-indigo-500" size={12}/>
                    Templates
                    <ChevronDown size={12}/>
                  </button>

                  {showTemplatesMenu && (
                    <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-white dark:bg-slate-800 shadow-xl border border-slate-200 dark:border-slate-700 py-1 z-20">
                      {TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.label}
                          type="button"
                          onClick={() => applyTemplate(tpl)}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-900/40 hover:text-indigo-600"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Write / Preview Toggle */}
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setEditorMode('write')}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      editorMode === 'write'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    Write
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('preview')}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      editorMode === 'preview'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <Eye size={11}/> Preview
                  </button>
                </div>

                {editingNoteId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="p-1 text-slate-400 hover:text-rose-500"
                    title="Cancel Edit"
                  >
                    <X size={16}/>
                  </button>
                )}
              </div>
            </div>

            {/* Title & Subject Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Note Title..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="sm:col-span-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white font-medium text-sm"
              />
              <div>
                <input
                  list="notes-subject-list"
                  placeholder="Subject..."
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white text-sm"
                />
                <datalist id="notes-subject-list">
                  {uniqueSubjects.map((sub) => (
                    <option key={sub} value={sub} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Unified Editor Box with Compact Toolbar */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden focus-within:ring-2 focus-within:ring-indigo-500">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => insertSnippet('# ')}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    title="Heading (/h1)"
                  >
                    <Heading1 size={14}/>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('**bold**')}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    title="Bold"
                  >
                    <Bold size={14}/>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('- [ ] ')}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    title="Checklist Task (/todo)"
                  >
                    <CheckSquare size={14}/>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('`code`')}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    title="Inline Code (/code)"
                  >
                    <Code size={14}/>
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet('[[Note Title]]')}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                    title="Link Another Note"
                  >
                    <Link2 size={14}/>
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 hidden sm:inline">
                  Tip: type /h1, /todo, or [[Note]]
                </span>
              </div>

              {editorMode === 'write' ? (
                <textarea
                  ref={textareaRef}
                  placeholder="Write your thoughts here..."
                  value={content}
                  onChange={(e) => handleContentChange(e.target.value)}
                  rows={6}
                  className="w-full bg-transparent px-4 py-3 outline-none dark:text-white resize-y text-sm leading-relaxed"
                />
              ) : (
                <div className="p-4 min-h-[164px] max-h-[280px] overflow-y-auto space-y-1.5 text-sm">
                  {content.trim() ? (
                    content.split('\n').map((line, i) => {
                      if (line.startsWith('# ')) {
                        return (
                          <h4 key={i} className="font-bold text-base text-slate-900 dark:text-white">
                            {renderFormattedInline(line.slice(2))}
                          </h4>
                        );
                      }
                      if (/^-\s\[(\s|x)\]\s/i.test(line)) {
                        const checked = /^-\s\[x\]/i.test(line);
                        return (
                          <div key={i} className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                            {checked ? (
                              <CheckSquare className="text-emerald-500" size={15}/>
                            ) : (
                              <Square className="text-slate-400" size={15}/>
                            )}
                            <span>{renderFormattedInline(line.slice(6))}</span>
                          </div>
                        );
                      }
                      return (
                        <p key={i} className="text-slate-600 dark:text-slate-300">
                          {renderFormattedInline(line)}
                        </p>
                      );
                    })
                  ) : (
                    <p className="text-slate-400 italic text-xs">Nothing to preview yet.</p>
                  )}
                </div>
              )}
            </div>

            {/* File Upload Trigger */}
            <label className="flex items-center justify-center gap-2 w-full py-2.5 px-3 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-600 dark:text-slate-300 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer transition-colors text-xs sm:text-sm font-medium">
              <Paperclip className="text-indigo-500 shrink-0" size={16}/>
              <span>
                {isProcessingFiles ? 'Processing...' : 'Attach Files or PDFs (Any size)'}
              </span>
              <input
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.txt"
                onChange={handleFileChange}
                className="hidden"
                disabled={isProcessingFiles}
              />
            </label>

            {/* Existing + Pending Attachment Chips */}
            {(existingAttachments.length > 0 || pendingAttachments.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {existingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2.5 py-1 rounded-lg text-xs font-medium"
                  >
                    <FileText className="text-indigo-500" size={13}/>
                    <span className="truncate max-w-[130px]">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => removeExistingAttachment(att.id)}
                      className="text-slate-400 hover:text-rose-500 ml-1"
                      title="Remove attachment"
                    >
                      <X size={13}/>
                    </button>
                  </div>
                ))}
                {pendingAttachments.map((att) => (
                  <div
                    key={att.meta.id}
                    className="flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-900 px-2.5 py-1 rounded-lg text-xs font-medium"
                  >
                    {att.meta.type.startsWith('image/') ? (
                      <ImageIcon size={13}/>
                    ) : (
                      <FileText size={13}/>
                    )}
                    <span className="truncate max-w-[130px]">{att.meta.name}</span>
                    <button
                      type="button"
                      onClick={() => removePendingAttachment(att.meta.id)}
                      className="text-slate-400 hover:text-rose-500 ml-1"
                    >
                      <X size={13}/>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors text-sm sm:text-base shadow-sm"
            >
              {editingNoteId ? (
                <>
                  <Check size={18}/> Update Note
                </>
              ) : (
                <>
                  <Plus size={18}/> Save Note
                </>
              )}
            </button>
          </form>
        </div>

        {/* Right Column: Search, Filter, Trash Toggle & Notes Grid */}
        <div className="xl:col-span-7 space-y-5">
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-2xl shadow-sm border border-slate-200/70 dark:border-slate-800">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16}/>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search notes or PDFs... (Ctrl+K)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-medium"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X size={14}/>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!viewTrash && (
                <div className="flex items-center gap-1.5">
                  <Filter className="text-slate-400 hidden sm:inline-block" size={15}/>
                  <select
                    value={activeFilter}
                    onChange={(e) => setActiveFilter(e.target.value)}
                    className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-xl outline-none border border-slate-200 dark:border-slate-800 focus:border-indigo-500 cursor-pointer font-medium text-xs sm:text-sm"
                  >
                    <option value="All">All Subjects</option>
                    {uniqueSubjects.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Trash Bin Toggle */}
              <button
                type="button"
                onClick={() => setViewTrash((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                  viewTrash
                    ? 'bg-rose-500 text-white border-rose-500'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:text-rose-500'
                }`}
                title="View Deleted Notes"
              >
                <Trash2 size={14}/>
                <span>Trash</span>
                {trashedNotes.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      viewTrash
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {trashedNotes.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Notes Grid */}
          {processedNotes.length === 0 ? (
            <div className="text-center py-16 bg-white/50 dark:bg-slate-900/50 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800">
              <StickyNote className="mx-auto text-slate-300 dark:text-slate-600 mb-3" size={44}/>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-1">
                {viewTrash ? 'Trash is empty' : 'No notes found'}
              </h3>
              <p className="text-slate-500 text-xs sm:text-sm">
                {viewTrash
                  ? 'Deleted notes appear here before permanent removal.'
                  : searchQuery || activeFilter !== 'All'
                  ? 'Try adjusting your search query or subject filter.'
                  : 'Jot something down or attach a PDF to annotate.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {processedNotes.map((note) => {
                const backlinks = activeNotes.filter(
                  (other) =>
                    other.id !== note.id &&
                    other.content.toLowerCase().includes(`[[${note.title.toLowerCase()}]]`)
                );

                return (
  <NoteCard
    key={note.id}
    note={note}
    backlinks={backlinks}
    isTrashView={viewTrash}
    onDelete={handleDeleteNote}
    onRestore={handleRestoreNote}
    onTogglePin={handleTogglePin}
    onEdit={startEditingNote}
    onExportMd={handleExportMarkdown}
    onToggleChecklistLine={handleToggleChecklistLine}
    onAnnotatePdf={(att) => setAnnotatingPdf(att)}
    onSelectWikiLink={(linkedTitle) => {
      setViewTrash(false);
      setSearchQuery(linkedTitle);
    }}
    blobUrls={blobUrls}
    openAttachment={openAttachmentInNewTab}
  />
);
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}