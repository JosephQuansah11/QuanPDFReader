import React, { useState } from 'react';
import {
  MapPin,
  MessageSquare,
  Send,
  Trash2,
  Edit3,
  Check,
  X,
  HelpCircle,
} from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  type HighlightColor,
  type PageNote,
  type PdfHighlight,
} from '../types/reader';

interface AnnotationsPanelProps {
  highlights: PdfHighlight[];
  pageNotes: PageNote[];
  activeHighlightId: string | null;
  activeNoteId: string | null;
  pinMode: boolean;
  onTogglePinMode: () => void;
  onJumpToPage: (page: number) => void;
  onUpdateHighlightComment: (id: string, comment: string) => void;
  onUpdateHighlightColor: (id: string, color: HighlightColor) => void;
  onAddReply: (highlightId: string, text: string) => void;
  onDeleteHighlight: (id: string) => void;
  onUpdatePageNote: (id: string, text: string) => void;
  onDeletePageNote: (id: string) => void;
  onAskAboutText: (text: string, page: number) => void;
}

export const AnnotationsPanel: React.FC<AnnotationsPanelProps> = ({
  highlights,
  pageNotes,
  activeHighlightId,
  activeNoteId,
  pinMode,
  onTogglePinMode,
  onJumpToPage,
  onUpdateHighlightComment,
  onUpdateHighlightColor,
  onAddReply,
  onDeleteHighlight,
  onUpdatePageNote,
  onDeletePageNote,
  onAskAboutText,
}) => {
  const [filterPage, setFilterPage] = useState<'all' | 'notes'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftComment, setDraftComment] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraftText, setNoteDraftText] = useState('');

  const filteredHighlights = [...highlights]
    .filter((h) => (filterPage === 'notes' ? Boolean(h.comment?.trim()) : true))
    .sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);

  const sortedNotes = [...pageNotes].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);

  const startEditingHighlight = (hl: PdfHighlight) => {
    setEditingId(hl.id);
    setDraftComment(hl.comment || '');
  };

  const saveHighlightComment = (id: string) => {
    onUpdateHighlightComment(id, draftComment.trim());
    setEditingId(null);
  };

  const submitReply = (hlId: string) => {
    const val = (replyDrafts[hlId] || '').trim();
    if (!val) return;
    onAddReply(hlId, val);
    setReplyDrafts((prev) => ({ ...prev, [hlId]: '' }));
  };

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200 dark:border-stone-800">
        <div className="flex items-center gap-1 rounded-lg bg-stone-200/70 p-0.5 dark:bg-stone-800">
          <button
            type="button"
            onClick={() => setFilterPage('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterPage === 'all'
                ? 'bg-[#FBF9F5] text-stone-900 shadow-sm dark:bg-stone-700 dark:text-stone-100'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
            }`}
          >
            All ({highlights.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterPage('notes')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              filterPage === 'notes'
                ? 'bg-[#FBF9F5] text-stone-900 shadow-sm dark:bg-stone-700 dark:text-stone-100'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
            }`}
          >
            Commented
          </button>
        </div>

        <button
          type="button"
          onClick={onTogglePinMode}
          className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
            pinMode
              ? 'bg-amber-700 text-white border-amber-700'
              : 'border-stone-300 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          {pinMode ? 'Click Page...' : 'Pin Note'}
        </button>
      </div>

      {/* Scrollable Annotations List */}
      <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-stone-200/80 dark:divide-stone-800">
        {filteredHighlights.length === 0 && sortedNotes.length === 0 ? (
          <div className="py-10 px-2 text-center">
            <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
              No highlights or comments yet
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
              Select any text directly on a PDF page to highlight or attach a margin comment, or use{' '}
              <span className="font-medium text-stone-700 dark:text-stone-300">Pin Note</span> to
              place a sticky note anywhere.
            </p>
          </div>
        ) : null}

        {filteredHighlights.map((hl) => {
          const isEditing = editingId === hl.id || (activeHighlightId === hl.id && !hl.comment);
          const colorInfo = HIGHLIGHT_COLORS[hl.color];

          return (
            <div
              key={hl.id}
              className={`py-4 transition-colors ${
                activeHighlightId === hl.id
                  ? 'bg-amber-50/50 dark:bg-amber-950/20 -mx-2 px-2 rounded-lg'
                  : ''
              }`}
            >
              {/* Quiet unboxed metadata line */}
              <div className="flex items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
                <button
                  type="button"
                  onClick={() => onJumpToPage(hl.page)}
                  className="flex items-center gap-2 font-mono hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
                >
                  <span
                    style={{ backgroundColor: colorInfo.swatchBg }}
                    className="h-2.5 w-2.5 rounded-full inline-block"
                  />
                  <span>Page {hl.page}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans">{colorInfo.label}</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Ask Key Point about this highlight"
                    onClick={() => onAskAboutText(hl.text, hl.page)}
                    className="p-1.5 rounded-md text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 dark:hover:text-stone-200 dark:hover:bg-stone-800"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Edit comment"
                    onClick={() => startEditingHighlight(hl)}
                    className="p-1.5 rounded-md text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 dark:hover:text-stone-200 dark:hover:bg-stone-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete highlight"
                    onClick={() => onDeleteHighlight(hl.id)}
                    className="p-1.5 rounded-md text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Quoted Highlighted Text */}
              <button
                type="button"
                onClick={() => onJumpToPage(hl.page)}
                className="mt-2 block w-full text-left text-sm leading-relaxed text-stone-800 dark:text-stone-200 hover:text-stone-950 dark:hover:text-white"
              >
                “{hl.text}”
              </button>

              {/* Color Swatch Selector when active */}
              {activeHighlightId === hl.id && (
                <div className="mt-2 flex items-center gap-1.5">
                  {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onUpdateHighlightColor(hl.id, c)}
                      className={`h-4 w-4 rounded-full transition-transform ${
                        hl.color === c ? 'ring-2 ring-offset-1 ring-stone-700 scale-110' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: HIGHLIGHT_COLORS[c].swatchBg }}
                      aria-label={`Set color ${HIGHLIGHT_COLORS[c].label}`}
                    />
                  ))}
                </div>
              )}

              {/* Comment Editor or Display */}
              {isEditing ? (
                <div className="mt-2.5 space-y-2">
                  <textarea
                    rows={2}
                    value={editingId === hl.id ? draftComment : hl.comment || ''}
                    onFocus={() => {
                      if (editingId !== hl.id) {
                        setEditingId(hl.id);
                        setDraftComment(hl.comment || '');
                      }
                    }}
                    onChange={(e) => setDraftComment(e.target.value)}
                    placeholder="Add your margin comment..."
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-800 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs text-stone-600 hover:bg-stone-200/70 dark:text-stone-400 dark:hover:bg-stone-800"
                    >
                      <X className="h-3 w-3" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => saveHighlightComment(hl.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-stone-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-stone-800 dark:bg-amber-700 dark:hover:bg-amber-600"
                    >
                      <Check className="h-3 w-3" />
                      Save Note
                    </button>
                  </div>
                </div>
              ) : hl.comment ? (
                <div className="mt-2 rounded-lg bg-stone-100/90 px-3 py-2 text-xs leading-relaxed text-stone-700 dark:bg-stone-800/70 dark:text-stone-300">
                  {hl.comment}
                </div>
              ) : null}

              {/* Threaded Replies */}
              {hl.replies && hl.replies.length > 0 && (
                <div className="mt-2 space-y-1.5 pl-3 border-l border-stone-200 dark:border-stone-700">
                  {hl.replies.map((rep) => (
                    <p key={rep.id} className="text-xs text-stone-600 dark:text-stone-400">
                      {rep.text}
                    </p>
                  ))}
                </div>
              )}

              {/* Quick Reply Input if Highlight has a comment */}
              {hl.comment && !isEditing && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={replyDrafts[hl.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [hl.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitReply(hl.id);
                    }}
                    placeholder="Add a follow-up note..."
                    className="flex-1 rounded-md border border-stone-200 bg-transparent px-2.5 py-1 text-xs text-stone-800 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-stone-700 dark:text-stone-200"
                  />
                  <button
                    type="button"
                    onClick={() => submitReply(hl.id)}
                    aria-label="Add reply"
                    className="p-1.5 rounded-md text-stone-500 hover:text-amber-700 dark:hover:text-amber-400"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Pinned Page Notes Section */}
        {sortedNotes.length > 0 && (
          <div className="pt-4 pb-2">
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">
              Pinned Page Notes ({sortedNotes.length})
            </p>
            <div className="space-y-3">
              {sortedNotes.map((note) => {
                const isEditing = editingNoteId === note.id;
                return (
                  <div
                    key={note.id}
                    className={`rounded-lg border p-3 ${
                      activeNoteId === note.id
                        ? 'border-amber-600 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                      <button
                        type="button"
                        onClick={() => onJumpToPage(note.page)}
                        className="flex items-center gap-1.5 font-mono hover:text-amber-700 dark:hover:text-amber-400"
                      >
                        <MessageSquare className="h-3 w-3 text-amber-600" />
                        <span>Page {note.page}</span>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(note.id);
                            setNoteDraftText(note.text);
                          }}
                          className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePageNote(note.id)}
                          className="p-1 text-stone-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          value={noteDraftText}
                          onChange={(e) => setNoteDraftText(e.target.value)}
                          className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(null)}
                            className="px-2 py-1 text-xs text-stone-500"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdatePageNote(note.id, noteDraftText.trim() || note.text);
                              setEditingNoteId(null);
                            }}
                            className="rounded bg-stone-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-amber-700"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs leading-relaxed text-stone-800 dark:text-stone-200">
                        {note.text}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
