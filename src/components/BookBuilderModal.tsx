import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookPlus, FileText, Trash2, Upload, X } from 'lucide-react';

interface BookBuilderModalProps {
  isOpen: boolean;
  hasActiveBook: boolean;
  activeBookTitle: string;
  initialFiles?: File[];
  onClose: () => void;
  onBuildBook: (files: File[], customTitle: string, mode: 'new' | 'append') => Promise<void>;
}

export const BookBuilderModal: React.FC<BookBuilderModalProps> = ({
  isOpen,
  hasActiveBook,
  activeBookTitle,
  initialFiles = [],
  onClose,
  onBuildBook,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [customTitle, setCustomTitle] = useState('');
  const [mode, setMode] = useState<'new' | 'append'>('new');
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setFiles(initialFiles);
      setCustomTitle('');
      setMode('new');
      setError(null);
    }
  }, [isOpen, initialFiles]);

  if (!isOpen) return null;

  const addPdfFiles = (incoming: FileList | File[]) => {
    const valid = Array.from(incoming).filter(
      (f) => f.type.includes('pdf') || f.name.toLowerCase().endsWith('.pdf')
    );
    if (valid.length === 0) {
      setError('Only PDF (.pdf) files can be added.');
      return;
    }
    setError(null);
    setFiles((prev) => [...prev, ...valid]);
  };

  const moveFile = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= files.length) return;
    const copy = [...files];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setFiles(copy);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleConfirm = async () => {
    if (files.length === 0) return;
    setBuilding(true);
    setError(null);
    try {
      await onBuildBook(files, customTitle, mode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to combine PDF files.');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-2xl border border-stone-200 bg-[#FBF9F5] shadow-2xl dark:border-stone-800 dark:bg-stone-900">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addPdfFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 dark:border-stone-800">
          <div>
            <h2 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              Open or Combine PDFs into a Book
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Select one PDF or combine multiple PDFs in order to form a single book.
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

        <div className="flex-1 overflow-y-auto studio-scroll p-6 space-y-4">
          {hasActiveBook && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200/70 p-1 dark:bg-stone-800">
              <button
                type="button"
                onClick={() => setMode('new')}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  mode === 'new'
                    ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                Create New Book
              </button>
              <button
                type="button"
                onClick={() => setMode('append')}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors truncate px-2 ${
                  mode === 'append'
                    ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                Append to Current
              </button>
            </div>
          )}

          {mode === 'new' && (
            <div>
              <label
                htmlFor="book-title-input"
                className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1"
              >
                Book Title (optional)
              </label>
              <input
                id="book-title-input"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={
                  files.length > 1
                    ? 'e.g., Collected Research Essays'
                    : 'Defaults to PDF filename'
                }
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
              />
            </div>
          )}

          {mode === 'append' && (
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Selected PDFs will be appended as new chapters at the end of{' '}
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                {activeBookTitle}
              </span>
              .
            </p>
          )}

          {/* File Drop / Pick Area */}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (e.dataTransfer.files) addPdfFiles(e.dataTransfer.files);
            }}
            className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-stone-300 bg-white/70 px-4 py-6 text-center hover:border-amber-600 transition-colors dark:border-stone-700 dark:bg-stone-800/40"
          >
            <Upload className="h-6 w-6 text-amber-700 dark:text-amber-400" />
            <p className="mt-2 text-xs font-medium text-stone-800 dark:text-stone-200">
              Click to select one or multiple PDFs, or drop them here
            </p>
            <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
              You can reorder chapters before building your book
            </p>
          </button>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          {/* Queued PDF Chapters */}
          {files.length > 0 && (
            <div className="divide-y divide-stone-200 dark:divide-stone-800 border-t border-b border-stone-200 dark:border-stone-800">
              {files.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono text-[11px] text-stone-400 w-5">
                      {idx + 1}.
                    </span>
                    <FileText className="h-4 w-4 shrink-0 text-stone-500" />
                    <span className="truncate text-xs font-medium text-stone-800 dark:text-stone-200">
                      {file.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveFile(idx, -1)}
                      aria-label="Move chapter up"
                      className="p-1.5 rounded text-stone-400 hover:text-stone-800 disabled:opacity-25 dark:hover:text-stone-200"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === files.length - 1}
                      onClick={() => moveFile(idx, 1)}
                      aria-label="Move chapter down"
                      className="p-1.5 rounded text-stone-400 hover:text-stone-800 disabled:opacity-25 dark:hover:text-stone-200"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      aria-label="Remove file"
                      className="p-1.5 rounded text-stone-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-stone-200 dark:border-stone-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={files.length === 0 || building}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-40 dark:bg-amber-700 dark:hover:bg-amber-600"
          >
            <BookPlus className="h-3.5 w-3.5" />
            {building
              ? 'Combining...'
              : mode === 'append'
                ? `Append ${files.length} PDF${files.length === 1 ? '' : 's'}`
                : files.length > 1
                  ? `Form Book (${files.length} PDFs)`
                  : 'Open PDF'}
          </button>
        </div>
      </div>
    </div>
  );
};
