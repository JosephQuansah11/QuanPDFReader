import React from 'react';
import { FolderOpen, Trash2, Upload, X, FileText } from 'lucide-react';
import type { DocumentMetaSummary } from '../types/reader';

interface LibraryModalProps {
  isOpen: boolean;
  documents: DocumentMetaSummary[];
  activeDocId: string | null;
  onClose: () => void;
  onSelectDoc: (id: string) => void;
  onDeleteDoc: (id: string) => void;
  onTriggerUpload: () => void;
  onLoadSample: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const LibraryModal: React.FC<LibraryModalProps> = ({
  isOpen,
  documents,
  activeDocId,
  onClose,
  onSelectDoc,
  onDeleteDoc,
  onTriggerUpload,
  onLoadSample,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl border border-stone-200 bg-[#FBF9F5] shadow-2xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800">
          <div>
            <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              Saved Document Library
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              PDFs, highlights, comments, and summaries are saved locally on this device.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-stone-200 dark:divide-stone-800 px-6">
          {documents.length === 0 ? (
            <div className="py-12 text-center">
              <FolderOpen className="mx-auto h-8 w-8 text-stone-400" />
              <p className="mt-3 text-sm font-medium text-stone-700 dark:text-stone-300">
                Your saved library is empty
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                Upload any PDF or open the sample monograph to begin annotating.
              </p>
            </div>
          ) : (
            documents.map((doc) => {
              const isCurrent = doc.id === activeDocId;
              return (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-4 py-4"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDoc(doc.id);
                      onClose();
                    }}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left group"
                  >
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 group-hover:border-amber-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-stone-900 group-hover:text-amber-700 dark:text-stone-100 dark:group-hover:text-amber-400">
                        {doc.title}
                        {isCurrent && (
                          <span className="ml-2 text-xs font-normal text-amber-700 dark:text-amber-400">
                            · Open
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400 font-mono">
                        {doc.pageCount} pages · {formatBytes(doc.fileSize)} ·{' '}
                        {doc.highlightCount} highlights · {doc.noteCount} pins
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Remove ${doc.title}`}
                    onClick={() => onDeleteDoc(doc.id)}
                    className="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-stone-200 dark:border-stone-800">
          <button
            type="button"
            onClick={() => {
              onLoadSample();
              onClose();
            }}
            className="text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
          >
            Load Sample Monograph
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onTriggerUpload();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 dark:bg-amber-700 dark:hover:bg-amber-600"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload PDF
          </button>
        </div>
      </div>
    </div>
  );
};
