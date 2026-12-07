import React from 'react';
import { MessageSquarePlus, HelpCircle, X } from 'lucide-react';
import { HIGHLIGHT_COLORS, type HighlightColor } from '../types/reader';
import type { SelectionDraft } from './PdfPageView';

interface SelectionPopoverProps {
  draft: SelectionDraft;
  capturingQuizAnswer?: boolean;
  onHighlight: (color: HighlightColor) => void;
  onHighlightAndComment: (color: HighlightColor) => void;
  onAskKeyPoint: () => void;
  onAttachQuizAnswer?: () => void;
  onDismiss: () => void;
}

export const SelectionPopover: React.FC<SelectionPopoverProps> = ({
  draft,
  capturingQuizAnswer = false,
  onHighlight,
  onHighlightAndComment,
  onAskKeyPoint,
  onAttachQuizAnswer,
  onDismiss,
}) => {
  const clampedLeft = Math.min(
    typeof window !== 'undefined' ? window.innerWidth - 190 : 600,
    Math.max(190, draft.viewportRect.left)
  );
  const showBelow = draft.viewportRect.top < 78;
  const topPos = showBelow
    ? draft.viewportRect.top + draft.viewportRect.height + 10
    : draft.viewportRect.top - 52;

  return (
    <div
      style={{ left: clampedLeft, top: topPos }}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed z-50 -translate-x-1/2 flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FBF9F5] px-2.5 py-1.5 shadow-xl dark:border-stone-700 dark:bg-stone-900"
    >
      {capturingQuizAnswer && onAttachQuizAnswer && (
        <button
          type="button"
          onClick={onAttachQuizAnswer}
          className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 whitespace-nowrap shrink-0 transition-colors"
        >
          Use as Quiz Answer
        </button>
      )}

      <div className="flex items-center gap-1 pr-1.5 border-r border-stone-200 dark:border-stone-700">
        {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map((color) => (
          <button
            key={color}
            type="button"
            title={`Highlight ${HIGHLIGHT_COLORS[color].label}`}
            onClick={() => onHighlight(color)}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-stone-200/70 dark:hover:bg-stone-800 transition-colors"
          >
            <span
              style={{ backgroundColor: HIGHLIGHT_COLORS[color].swatchBg }}
              className="h-4 w-4 rounded-full ring-1 ring-black/10"
            />
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onHighlightAndComment('amber')}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200/70 dark:text-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0 transition-colors"
      >
        <MessageSquarePlus className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
        Comment
      </button>

      <button
        type="button"
        onClick={onAskKeyPoint}
        className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-200/70 dark:text-stone-100 dark:hover:bg-stone-800 whitespace-nowrap shrink-0 transition-colors"
      >
        <HelpCircle className="h-3.5 w-3.5 text-stone-600 dark:text-stone-300" />
        Key Point
      </button>

      <button
        type="button"
        aria-label="Close selection menu"
        onClick={onDismiss}
        className="flex h-7 w-7 items-center justify-center rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
