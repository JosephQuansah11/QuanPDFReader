import React, { useState } from 'react';
import { Download, FileText, X, CheckCircle2 } from 'lucide-react';
import type { AISummaryResult, PageNote, PdfHighlight, StudyQuestion } from '../types/reader';
import { exportAnnotatedPdf, exportAnnotationsMarkdown } from '../utils/pdfExport';

interface ExportModalProps {
  isOpen: boolean;
  pdfBytes: ArrayBuffer;
  title: string;
  fileName: string;
  highlights: PdfHighlight[];
  pageNotes: PageNote[];
  summary?: AISummaryResult;
  studyScratchpad?: string;
  studyQuestions?: StudyQuestion[];
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  pdfBytes,
  title,
  fileName,
  highlights,
  pageNotes,
  summary,
  studyScratchpad,
  studyQuestions,
  onClose,
}) => {
  const [exporting, setExporting] = useState(false);
  const [exportedType, setExportedType] = useState<'pdf' | 'md' | null>(null);

  if (!isOpen) return null;

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportAnnotatedPdf({
        pdfBytes,
        fileName,
        title,
        highlights,
        pageNotes,
        summary,
      });
      setExportedType('pdf');
    } finally {
      setExporting(false);
    }
  };

  const handleExportMarkdown = () => {
    exportAnnotationsMarkdown({
      title,
      fileName,
      highlights,
      pageNotes,
      summary,
      studyScratchpad,
      studyQuestions,
    });
    setExportedType('md');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-[#FBF9F5] p-6 shadow-2xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Export Annotated Document
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400">
          Includes {highlights.length} highlight{highlights.length === 1 ? '' : 's'},{' '}
          {pageNotes.length} pinned note{pageNotes.length === 1 ? '' : 's'}
          {summary ? ', and your AI summary' : ''}.
        </p>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 text-left hover:border-amber-600 transition-colors dark:border-stone-800 dark:bg-stone-800/70 dark:hover:border-amber-500"
          >
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Annotated PDF (.pdf)
              </p>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                Embeds vector highlights, sticky-note comments, and a summary appendix page.
              </p>
            </div>
            <Download className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 text-left hover:border-amber-600 transition-colors dark:border-stone-800 dark:bg-stone-800/70 dark:hover:border-amber-500"
          >
            <div>
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Study & Review Digest (.md)
              </p>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                Clean Markdown export of quotes, margin notes, and AI key takeaways.
              </p>
            </div>
            <FileText className="h-4 w-4 shrink-0 text-stone-600 dark:text-stone-300" />
          </button>
        </div>

        {exportedType && (
          <div className="mt-4 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {exportedType === 'pdf'
                ? 'Annotated PDF downloaded successfully.'
                : 'Markdown digest downloaded successfully.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
