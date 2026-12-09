import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BookOpen,
  ClipboardCheck,
  Compass,
  FileText,
  Highlighter,
  Layers,
  Minus,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Square,
  Sun,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { BookFlipReader } from './components/BookFlipReader';
import type { SelectionDraft } from './components/PdfPageView';
import { SelectionPopover } from './components/SelectionPopover';
import { AnnotationsPanel } from './components/AnnotationsPanel';
import { AISummaryPanel } from './components/AISummaryPanel';
import { AskKeyPointPanel } from './components/AskKeyPointPanel';
import { StudyCheckPanel } from './components/StudyCheckPanel';
import { BookBuilderModal } from './components/BookBuilderModal';
import { LibraryModal } from './components/LibraryModal';
import { ExportModal } from './components/ExportModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { loadPdfFromBytes } from './utils/pdfLoader';
import { appendPdfsToBook, mergePdfFilesIntoBook } from './utils/pdfMerge';
import { createSampleEditorialPdf } from './utils/samplePdf';
import {
  deleteDocumentRecord,
  getDocumentRecord,
  listDocumentSummaries,
  saveDocumentRecord,
} from './utils/storage';
import type {
  AIAskEntry,
  AISummaryResult,
  BookChapter,
  DocumentMetaSummary,
  HighlightColor,
  PageNote,
  PageTextData,
  PdfHighlight,
  PromptConfig,
  SavedDocumentRecord,
  StudyQuestion,
} from './types/reader';

type StudioTab = 'notes' | 'study' | 'ask' | 'summary';

export default function App() {
  const isOnline = useOnlineStatus();

  // Theme & Desk Paper State
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('foliopress-theme') === 'dark';
  });
  const [darkPaper, setDarkPaper] = useState(false);

  // Active Book / Document State
  const [docId, setDocId] = useState<string | null>(null);
  const [title, setTitle] = useState('Loading Folio...');
  const [fileName, setFileName] = useState('document.pdf');
  const [fileSize, setFileSize] = useState(0);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageTexts, setPageTexts] = useState<PageTextData[]>([]);
  const [chapters, setChapters] = useState<BookChapter[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  // Annotations, Study Check & AI Insights State
  const [highlights, setHighlights] = useState<PdfHighlight[]>([]);
  const [pageNotes, setPageNotes] = useState<PageNote[]>([]);
  const [summary, setSummary] = useState<AISummaryResult | undefined>(undefined);
  const [askHistory, setAskHistory] = useState<AIAskEntry[]>([]);
  const [studyQuestions, setStudyQuestions] = useState<StudyQuestion[]>([]);
  const [studyScratchpad, setStudyScratchpad] = useState('');

  // Library & Save State
  const [libraryDocs, setLibraryDocs] = useState<DocumentMetaSummary[]>([]);
  const [saveLabel, setSaveLabel] = useState<'Saved' | 'Saving...'>('Saved');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  // UI Controls
  const [spreadMode, setSpreadMode] = useState<'spread' | 'single'>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 900 ? 'spread' : 'single'
  );
  const [zoomScale, setZoomScale] = useState(1);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<StudioTab>('notes');
  const [mobileSheetTab, setMobileSheetTab] = useState<StudioTab | null>(null);
  const [pinMode, setPinMode] = useState(false);
  const [capturingQuestionId, setCapturingQuestionId] = useState<string | null>(null);
  const [selectionDraft, setSelectionDraft] = useState<SelectionDraft | null>(null);
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [askPrefill, setAskPrefill] = useState<{ text: string; page: number } | null>(null);
  const [promptConfig, setPromptConfig] = useState<PromptConfig>(() => {
    if (typeof window === 'undefined') {
      return { style: 'plain', customInstruction: '' };
    }
    try {
      const saved = localStorage.getItem('foliopress-prompt-config');
      if (saved) return JSON.parse(saved) as PromptConfig;
    } catch {
      // ignore
    }
    return { style: 'plain', customInstruction: '' };
  });

  const handlePromptConfigChange = useCallback((next: PromptConfig) => {
    setPromptConfig(next);
    try {
      localStorage.setItem('foliopress-prompt-config', JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  // Modals & Drag-Drop
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderInitialFiles, setBuilderInitialFiles] = useState<File[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [docError, setDocError] = useState<string | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('foliopress-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('foliopress-theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) {
        setSpreadMode('single');
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const refreshLibraryList = useCallback(async () => {
    try {
      const list = await listDocumentSummaries();
      setLibraryDocs(list);
    } catch {
      // IndexedDB unavailable
    }
  }, []);

  const hydrateFromRecord = useCallback(
    async (record: SavedDocumentRecord, preservePage?: number) => {
      setLoadingDoc(true);
      setDocError(null);
      try {
        const bundle = await loadPdfFromBytes(record.pdfBytes);
        setDocId(record.id);
        setTitle(record.title);
        setFileName(record.fileName);
        setFileSize(record.fileSize);
        setPdfBytes(record.pdfBytes);
        setPdfDoc(bundle.pdfDoc);
        setPageCount(bundle.pageCount);
        setPageTexts(bundle.pageTexts);
        setChapters(record.chapters || []);
        setHighlights(record.highlights || []);
        setPageNotes(record.pageNotes || []);
        setSummary(record.summary);
        setAskHistory(record.askHistory || []);
        setStudyQuestions(record.studyQuestions || []);
        setStudyScratchpad(record.studyScratchpad || '');
        setCurrentPage(preservePage ? Math.min(preservePage, bundle.pageCount) : 1);
        setSelectionDraft(null);
        setActiveHighlightId(null);
        setActiveNoteId(null);
        setCapturingQuestionId(null);
        setLastSavedAt(record.updatedAt);
        await refreshLibraryList();
      } catch (err) {
        setDocError(err instanceof Error ? err.message : 'Unable to open PDF document.');
      } finally {
        setLoadingDoc(false);
      }
    },
    [refreshLibraryList]
  );

  const loadSampleDocument = useCallback(async () => {
    setLoadingDoc(true);
    setDocError(null);
    try {
      const sample = await createSampleEditorialPdf();
      const bundle = await loadPdfFromBytes(sample.bytes);
      const record: SavedDocumentRecord = {
        id: 'sample-architecture-of-deep-reading',
        title: sample.title,
        fileName: sample.fileName,
        fileSize: sample.bytes.byteLength,
        pageCount: bundle.pageCount,
        updatedAt: Date.now(),
        pdfBytes: sample.bytes,
        chapters: [
          {
            id: 'sample-ch-1',
            title: 'The Architecture of Deep Reading',
            fileName: sample.fileName,
            startPage: 1,
            endPage: bundle.pageCount,
          },
        ],
        highlights: [],
        pageNotes: [],
        askHistory: [],
        studyQuestions: [],
        studyScratchpad: '',
      };
      await saveDocumentRecord(record);
      await hydrateFromRecord(record);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to initialize sample PDF.');
      setLoadingDoc(false);
    }
  }, [hydrateFromRecord]);

  // Initial load: restore latest saved PDF from IndexedDB, or create sample PDF
  useEffect(() => {
    let mounted = true;
    async function boot() {
      try {
        const list = await listDocumentSummaries();
        if (!mounted) return;
        setLibraryDocs(list);
        if (list.length > 0) {
          const latest = await getDocumentRecord(list[0].id);
          if (latest && mounted) {
            await hydrateFromRecord(latest);
            return;
          }
        }
      } catch {
        // Fallback to sample
      }
      if (mounted) {
        await loadSampleDocument();
      }
    }
    boot();
    return () => {
      mounted = false;
    };
  }, [hydrateFromRecord, loadSampleDocument]);

  // Persist changes automatically to IndexedDB
  const persistCurrentDocument = useCallback(
    async (
      override?: Partial<
        Pick<
          SavedDocumentRecord,
          | 'highlights'
          | 'pageNotes'
          | 'summary'
          | 'askHistory'
          | 'studyQuestions'
          | 'studyScratchpad'
          | 'chapters'
        >
      >
    ) => {
      if (!docId || !pdfBytes) return;
      setSaveLabel('Saving...');
      const now = Date.now();
      const record: SavedDocumentRecord = {
        id: docId,
        title,
        fileName,
        fileSize,
        pageCount,
        updatedAt: now,
        pdfBytes,
        chapters: override?.chapters ?? chapters,
        highlights: override?.highlights ?? highlights,
        pageNotes: override?.pageNotes ?? pageNotes,
        summary: override?.summary !== undefined ? override.summary : summary,
        askHistory: override?.askHistory ?? askHistory,
        studyQuestions: override?.studyQuestions ?? studyQuestions,
        studyScratchpad:
          override?.studyScratchpad !== undefined ? override.studyScratchpad : studyScratchpad,
      };
      try {
        await saveDocumentRecord(record);
        setLastSavedAt(now);
        setSaveLabel('Saved');
        await refreshLibraryList();
      } catch {
        setSaveLabel('Saved');
      }
    },
    [
      docId,
      pdfBytes,
      title,
      fileName,
      fileSize,
      pageCount,
      chapters,
      highlights,
      pageNotes,
      summary,
      askHistory,
      studyQuestions,
      studyScratchpad,
      refreshLibraryList,
    ]
  );

  // Build single or multi-PDF book
  const handleBuildBook = async (
    files: File[],
    customTitle: string,
    mode: 'new' | 'append'
  ) => {
    setLoadingDoc(true);
    setDocError(null);
    try {
      if (mode === 'append' && docId && pdfBytes) {
        const merged = await appendPdfsToBook(pdfBytes, title, chapters, files);
        const updatedRecord: SavedDocumentRecord = {
          id: docId,
          title: merged.title,
          fileName: merged.fileName,
          fileSize: merged.fileSize,
          pageCount: merged.pageCount,
          updatedAt: Date.now(),
          pdfBytes: merged.bytes,
          chapters: merged.chapters,
          highlights,
          pageNotes,
          summary,
          askHistory,
          studyQuestions,
          studyScratchpad,
        };
        await saveDocumentRecord(updatedRecord);
        const firstNewChapterPage = merged.chapters[merged.chapters.length - files.length]?.startPage;
        await hydrateFromRecord(updatedRecord, firstNewChapterPage || currentPage);
      } else {
        const merged = await mergePdfFilesIntoBook(files, customTitle);
        const record: SavedDocumentRecord = {
          id: `${merged.fileName}-${Date.now()}`,
          title: merged.title,
          fileName: merged.fileName,
          fileSize: merged.fileSize,
          pageCount: merged.pageCount,
          updatedAt: Date.now(),
          pdfBytes: merged.bytes,
          chapters: merged.chapters,
          highlights: [],
          pageNotes: [],
          askHistory: [],
          studyQuestions: [],
          studyScratchpad: '',
        };
        await saveDocumentRecord(record);
        await hydrateFromRecord(record);
      }
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to process PDF files.');
      setLoadingDoc(false);
    }
  };

  // Drag-and-Drop listeners across entire window (supports 1 or multiple PDFs)
  const dragDepthRef = useRef(0);
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingFile(true);
    }
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDraggingFile(false);
    }
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    const dropped = Array.from(e.dataTransfer.files || []).filter(
      (f) => f.type.includes('pdf') || f.name.toLowerCase().endsWith('.pdf')
    );
    if (dropped.length === 0) {
      setDocError('Please drop valid PDF (.pdf) files.');
      return;
    }
    if (dropped.length === 1 && !pdfBytes) {
      await handleBuildBook(dropped, '', 'new');
    } else {
      // Open Book Builder modal so user can create a multi-PDF book or append chapters
      setBuilderInitialFiles(dropped);
      setBuilderOpen(true);
    }
  };

  // Highlight, Comment, & Quiz-Answer Capture Handlers
  const createHighlightFromDraft = (color: HighlightColor, focusComment: boolean) => {
    if (!selectionDraft) return;
    const newHl: PdfHighlight = {
      id: crypto.randomUUID(),
      page: selectionDraft.page,
      text: selectionDraft.text,
      color,
      rects: selectionDraft.rects,
      createdAt: Date.now(),
    };
    const nextHighlights = [...highlights, newHl];
    setHighlights(nextHighlights);
    setSelectionDraft(null);
    window.getSelection()?.removeAllRanges();
    persistCurrentDocument({ highlights: nextHighlights });

    if (focusComment) {
      setActiveHighlightId(newHl.id);
      setActiveTab('notes');
      setSidebarOpen(true);
      if (window.innerWidth < 1024) {
        setMobileSheetTab('notes');
      }
    }
  };

  const handleAttachQuizAnswerFromDraft = () => {
    if (!selectionDraft || !capturingQuestionId) return;
    // Also save a sage highlight on the book page so the answer stays visually highlighted
    const answerHighlight: PdfHighlight = {
      id: crypto.randomUUID(),
      page: selectionDraft.page,
      text: selectionDraft.text,
      color: 'sage',
      rects: selectionDraft.rects,
      comment: 'Highlighted as Study Check answer',
      createdAt: Date.now(),
    };
    const nextHighlights = [...highlights, answerHighlight];
    const nextQuestions = studyQuestions.map((q) =>
      q.id === capturingQuestionId
        ? {
            ...q,
            highlightedAnswerText: selectionDraft.text,
            highlightedAnswerPage: selectionDraft.page,
          }
        : q
    );

    setHighlights(nextHighlights);
    setStudyQuestions(nextQuestions);
    setCapturingQuestionId(null);
    setSelectionDraft(null);
    window.getSelection()?.removeAllRanges();
    setActiveTab('study');
    setSidebarOpen(true);
    if (window.innerWidth < 1024) setMobileSheetTab('study');

    persistCurrentDocument({
      highlights: nextHighlights,
      studyQuestions: nextQuestions,
    });
  };

  const handleUpdateHighlightComment = (id: string, comment: string) => {
    const next = highlights.map((h) => (h.id === id ? { ...h, comment } : h));
    setHighlights(next);
    persistCurrentDocument({ highlights: next });
  };

  const handleUpdateHighlightColor = (id: string, color: HighlightColor) => {
    const next = highlights.map((h) => (h.id === id ? { ...h, color } : h));
    setHighlights(next);
    persistCurrentDocument({ highlights: next });
  };

  const handleAddReply = (highlightId: string, text: string) => {
    const next = highlights.map((h) =>
      h.id === highlightId
        ? {
            ...h,
            replies: [...(h.replies || []), { id: crypto.randomUUID(), text, createdAt: Date.now() }],
          }
        : h
    );
    setHighlights(next);
    persistCurrentDocument({ highlights: next });
  };

  const handleDeleteHighlight = (id: string) => {
    const next = highlights.filter((h) => h.id !== id);
    setHighlights(next);
    if (activeHighlightId === id) setActiveHighlightId(null);
    persistCurrentDocument({ highlights: next });
  };

  const handlePlaceNotePin = (page: number, x: number, y: number) => {
    const note: PageNote = {
      id: crypto.randomUUID(),
      page,
      x,
      y,
      text: 'Margin note — click edit to write your thoughts.',
      createdAt: Date.now(),
    };
    const next = [...pageNotes, note];
    setPageNotes(next);
    setPinMode(false);
    setActiveNoteId(note.id);
    setActiveTab('notes');
    setSidebarOpen(true);
    if (window.innerWidth < 1024) {
      setMobileSheetTab('notes');
    }
    persistCurrentDocument({ pageNotes: next });
  };

  const handleUpdatePageNote = (id: string, text: string) => {
    const next = pageNotes.map((n) => (n.id === id ? { ...n, text } : n));
    setPageNotes(next);
    persistCurrentDocument({ pageNotes: next });
  };

  const handleDeletePageNote = (id: string) => {
    const next = pageNotes.filter((n) => n.id !== id);
    setPageNotes(next);
    if (activeNoteId === id) setActiveNoteId(null);
    persistCurrentDocument({ pageNotes: next });
  };

  const handleSummaryGenerated = (newSummary: AISummaryResult) => {
    setSummary(newSummary);
    persistCurrentDocument({ summary: newSummary });
  };

  const handleAskSuccess = (entry: AIAskEntry) => {
    const next = [entry, ...askHistory];
    setAskHistory(next);
    persistCurrentDocument({ askHistory: next });
  };

  const handleStudyQuestionsChange = (nextQuestions: StudyQuestion[]) => {
    setStudyQuestions(nextQuestions);
    persistCurrentDocument({ studyQuestions: nextQuestions });
  };

  const handleStudyScratchpadChange = (text: string) => {
    setStudyScratchpad(text);
    persistCurrentDocument({ studyScratchpad: text });
  };

  const jumpToPage = useCallback(
    (page: number) => {
      const clamped = Math.min(Math.max(1, page), Math.max(1, pageCount));
      setCurrentPage(clamped);
    },
    [pageCount]
  );

  const currentSpreadPages = useMemo(() => {
    if (spreadMode === 'single') return [currentPage];
    const left = currentPage % 2 === 1 ? currentPage : Math.max(1, currentPage - 1);
    return left + 1 <= pageCount ? [left, left + 1] : [left];
  }, [currentPage, pageCount, spreadMode]);

  const activeChapter = useMemo(() => {
    return chapters.find(
      (c) => currentPage >= c.startPage && currentPage <= c.endPage
    );
  }, [chapters, currentPage]);

  const handleSelectLibraryDoc = async (id: string) => {
    const rec = await getDocumentRecord(id);
    if (rec) {
      await hydrateFromRecord(rec);
    }
  };

  const handleDeleteLibraryDoc = async (id: string) => {
    await deleteDocumentRecord(id);
    await refreshLibraryList();
  };

  const openBookBuilder = () => {
    setBuilderInitialFiles([]);
    setBuilderOpen(true);
  };

  const studioContent = (tab: StudioTab) => {
    if (tab === 'notes') {
      return (
        <AnnotationsPanel
          highlights={highlights}
          pageNotes={pageNotes}
          activeHighlightId={activeHighlightId}
          activeNoteId={activeNoteId}
          pinMode={pinMode}
          onTogglePinMode={() => setPinMode((p) => !p)}
          onJumpToPage={jumpToPage}
          onUpdateHighlightComment={handleUpdateHighlightComment}
          onUpdateHighlightColor={handleUpdateHighlightColor}
          onAddReply={handleAddReply}
          onDeleteHighlight={handleDeleteHighlight}
          onUpdatePageNote={handleUpdatePageNote}
          onDeletePageNote={handleDeletePageNote}
          onAskAboutText={(text, page) => {
            setAskPrefill({ text, page });
            setActiveTab('ask');
            if (window.innerWidth < 1024) setMobileSheetTab('ask');
          }}
        />
      );
    }
    if (tab === 'study') {
      return (
        <StudyCheckPanel
          title={title}
          pageTexts={pageTexts}
          currentSpreadPages={currentSpreadPages}
          questions={studyQuestions}
          scratchpad={studyScratchpad}
          capturingQuestionId={capturingQuestionId}
          promptConfig={promptConfig}
          isOnline={isOnline}
          onQuestionsChange={handleStudyQuestionsChange}
          onScratchpadChange={handleStudyScratchpadChange}
          onToggleCaptureAnswer={(qId) => {
            setCapturingQuestionId(qId);
            if (qId && window.innerWidth < 1024) {
              // Collapse sheet on mobile so user can select text on the PDF page
              setMobileSheetTab(null);
            }
          }}
          onJumpToPage={jumpToPage}
        />
      );
    }
    if (tab === 'ask') {
      return (
        <AskKeyPointPanel
          title={title}
          pageTexts={pageTexts}
          activePage={currentPage}
          prefillContext={askPrefill}
          history={askHistory}
          promptConfig={promptConfig}
          isOnline={isOnline}
          onPromptConfigChange={handlePromptConfigChange}
          onClearPrefill={() => setAskPrefill(null)}
          onAskSuccess={handleAskSuccess}
          onJumpToPage={jumpToPage}
        />
      );
    }
    return (
      <AISummaryPanel
        title={title}
        pageTexts={pageTexts}
        currentSpreadPages={currentSpreadPages}
        summary={summary}
        promptConfig={promptConfig}
        isOnline={isOnline}
        onPromptConfigChange={handlePromptConfigChange}
        onSummaryGenerated={handleSummaryGenerated}
        onJumpToPage={jumpToPage}
      />
    );
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onMouseDown={() => {
        if (selectionDraft) setSelectionDraft(null);
      }}
      className="flex h-[100dvh] flex-col overflow-hidden bg-[#EFECE4] text-[#1C1917] dark:bg-[#121110] dark:text-[#F5F2EC]"
    >
      {/* Top Navigation Bar (3-Zone Contract) */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-stone-300/70 bg-[#FBF9F5] px-4 md:px-6 dark:border-stone-800 dark:bg-[#191816]">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setLibraryOpen(true);
          }}
          className="font-display text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0"
        >
          FolioPress
        </a>

        {/* Zone 2: Concise Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600 dark:text-stone-300">
          <button
            type="button"
            onClick={() => setLibraryOpen(true)}
            className="hover:text-stone-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Library ({libraryDocs.length})
          </button>
          <button
            type="button"
            onClick={() => persistCurrentDocument()}
            className="hover:text-stone-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Save Progress
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            disabled={!pdfBytes}
            className="hover:text-stone-950 disabled:opacity-40 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="inline-flex items-center gap-1.5 hover:text-stone-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{darkMode ? 'Light' : 'Dark'}</span>
          </button>
        </nav>

        {/* Zone 3: Primary Action & Install Prompt */}
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setLibraryOpen(true)}
            className="md:hidden px-2 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 whitespace-nowrap shrink-0"
          >
            Library
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            disabled={!pdfBytes}
            className="md:hidden px-2 py-1.5 text-xs font-medium text-stone-700 disabled:opacity-40 dark:text-stone-200 whitespace-nowrap shrink-0"
          >
            Export
          </button>
          <button
            type="button"
            onClick={openBookBuilder}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-stone-800 dark:bg-amber-700 dark:hover:bg-amber-600 whitespace-nowrap shrink-0 transition-colors"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Open PDFs</span>
          </button>
        </div>
      </header>

      {/* Secondary Workspace Toolbar */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-4 border-b border-stone-300/60 bg-[#F7F4EE]/95 px-4 md:px-6 text-xs dark:border-stone-800 dark:bg-[#171614]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="truncate max-w-[150px] sm:max-w-xs font-medium text-stone-800 dark:text-stone-200">
            {title}
          </span>

          {/* Chapter Jump Selector when book combines multiple PDFs */}
          {chapters.length > 1 && (
            <select
              aria-label="Jump to book chapter"
              value={activeChapter?.id || chapters[0]?.id}
              onChange={(e) => {
                const chosen = chapters.find((c) => c.id === e.target.value);
                if (chosen) jumpToPage(chosen.startPage);
              }}
              className="hidden sm:block max-w-[170px] truncate rounded-md border border-stone-300/80 bg-white px-2 py-0.5 text-[11px] text-stone-700 focus:outline-none dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
            >
              {chapters.map((ch, idx) => (
                <option key={ch.id} value={ch.id}>
                  Ch. {idx + 1}: {ch.title} (p.{ch.startPage})
                </option>
              ))}
            </select>
          )}

          {pageCount > 0 && (
            <>
              <span className="text-stone-400" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-stone-500 dark:text-stone-400 whitespace-nowrap shrink-0">
                Page {currentSpreadPages.join('–')} / {pageCount}
              </span>
            </>
          )}
          {lastSavedAt && (
            <span className="hidden xl:inline text-stone-400 dark:text-stone-500 whitespace-nowrap shrink-0">
              · {saveLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Spread vs Single Toggle */}
          <div className="hidden md:flex items-center rounded-lg bg-stone-200/70 p-0.5 dark:bg-stone-800">
            <button
              type="button"
              onClick={() => setSpreadMode('spread')}
              title="Two-page book spread"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                spreadMode === 'spread'
                  ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <Layers className="h-3 w-3" />
              Spread
            </button>
            <button
              type="button"
              onClick={() => setSpreadMode('single')}
              title="Single-page larger text view"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                spreadMode === 'single'
                  ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <Square className="h-3 w-3" />
              Single
            </button>
          </div>

          {/* Zoom Controls (up to 180% for effortless legibility) */}
          <div className="hidden sm:flex items-center gap-1 rounded-lg border border-stone-300/70 px-1.5 py-0.5 dark:border-stone-700">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoomScale((z) => Math.max(0.75, +(z - 0.1).toFixed(2)))}
              className="p-1 text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-10 text-center font-mono text-[11px] text-stone-700 dark:text-stone-300">
              {Math.round(zoomScale * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoomScale((z) => Math.min(1.8, +(z + 0.1).toFixed(2)))}
              className="p-1 text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setDarkPaper((p) => !p)}
            title="Toggle warm/inverted reading paper"
            className={`hidden sm:inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              darkPaper
                ? 'border-amber-700 bg-stone-800 text-amber-300'
                : 'border-stone-300/80 text-stone-700 hover:bg-stone-200/50 dark:border-stone-700 dark:text-stone-300'
            }`}
          >
            {darkPaper ? 'Night Ink' : 'Paper'}
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label="Toggle theme"
            className="md:hidden p-1.5 rounded-lg text-stone-600 dark:text-stone-300"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-stone-300/80 px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-200/50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800 whitespace-nowrap shrink-0"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-3.5 w-3.5" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5" />
            )}
            <span>Studio</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Reading Stage */}
        <main className="relative flex flex-1 flex-col min-w-0 min-h-0">
          {/* Active Answer Capture Banner when linking highlight to Study Check */}
          {capturingQuestionId && (
            <div className="flex items-center justify-between gap-3 bg-emerald-800 px-4 py-2 text-xs text-white">
              <span>
                Select and highlight the supporting passage in the book, then click{' '}
                <strong>Use as Quiz Answer</strong>.
              </span>
              <button
                type="button"
                onClick={() => setCapturingQuestionId(null)}
                className="rounded px-2 py-0.5 text-[11px] bg-white/15 hover:bg-white/25 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}

          {docError && (
            <div className="mx-auto mt-6 max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
              {docError}
            </div>
          )}

          {loadingDoc ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="h-8 w-8 rounded-full border-2 border-stone-300 border-t-amber-700 animate-spin" />
              <p className="text-sm text-stone-600 dark:text-stone-400">
                Preparing paginated PDF book...
              </p>
            </div>
          ) : pdfDoc ? (
            <>
              <BookFlipReader
                pdfDoc={pdfDoc}
                pageCount={pageCount}
                currentPage={currentPage}
                spreadMode={spreadMode}
                zoomScale={zoomScale}
                isDarkPaper={darkPaper}
                pinMode={pinMode}
                highlights={highlights}
                pageNotes={pageNotes}
                activeHighlightId={activeHighlightId}
                activeNoteId={activeNoteId}
                onPageChange={setCurrentPage}
                onTextSelected={(draft) => setSelectionDraft(draft)}
                onSelectHighlight={(hl) => {
                  setActiveHighlightId(hl.id);
                  setActiveTab('notes');
                  setSidebarOpen(true);
                  if (window.innerWidth < 1024) setMobileSheetTab('notes');
                }}
                onSelectNote={(note) => {
                  setActiveNoteId(note.id);
                  setActiveTab('notes');
                  setSidebarOpen(true);
                  if (window.innerWidth < 1024) setMobileSheetTab('notes');
                }}
                onPlaceNotePin={handlePlaceNotePin}
              />

              {/* Bottom Page Scrubber */}
              {pageCount > 1 && (
                <div className="hidden sm:flex items-center justify-center gap-4 border-t border-stone-300/50 bg-[#F7F4EE]/90 px-6 py-2 dark:border-stone-800 dark:bg-[#171614]">
                  <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                    p. 1
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={pageCount}
                    value={currentPage}
                    onChange={(e) => jumpToPage(Number(e.target.value))}
                    aria-label="Page scrubber"
                    className="w-64 accent-amber-700 cursor-pointer"
                  />
                  <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                    p. {pageCount}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <FileText className="h-10 w-10 text-stone-400" />
              <h2 className="mt-4 font-display text-2xl font-semibold text-stone-900 dark:text-stone-100">
                Drop one or more PDFs to form a book
              </h2>
              <p className="mt-2 max-w-md text-sm text-stone-600 dark:text-stone-400">
                Combine multiple PDFs into chapters, highlight passages, test your understanding,
                and export annotated documents.
              </p>
              <button
                type="button"
                onClick={openBookBuilder}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800 dark:bg-amber-700"
              >
                <Upload className="h-4 w-4" />
                Open or Combine PDFs
              </button>
            </div>
          )}
        </main>

        {/* Desktop & Large Tablet Studio Sidebar */}
        {sidebarOpen && (
          <aside className="hidden lg:flex w-[392px] shrink-0 flex-col border-l border-stone-300/70 bg-[#FBF9F5] p-5 dark:border-stone-800 dark:bg-[#191816]">
            {/* 4 Segmented Studio Tabs */}
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-stone-200/70 p-1 mb-4 dark:bg-stone-800">
              <button
                type="button"
                onClick={() => setActiveTab('notes')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'notes'
                    ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <Highlighter className="h-3.5 w-3.5" />
                Notes
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('study')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'study'
                    ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Study
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ask')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'ask'
                    ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                Ask
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('summary')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'summary'
                    ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Guide
              </button>
            </div>

            <div className="flex-1 min-h-0">{studioContent(activeTab)}</div>
          </aside>
        )}
      </div>

      {/* Mobile & Compact Tablet Bottom Tab Bar */}
      <nav
        aria-label="Mobile reader tools"
        className="lg:hidden grid h-14 shrink-0 grid-cols-5 border-t border-stone-300/70 bg-[#FBF9F5]/95 backdrop-blur-md dark:border-stone-800 dark:bg-[#191816]/95"
      >
        <button
          type="button"
          onClick={() => setMobileSheetTab(null)}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            mobileSheetTab === null
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <FileText className="h-4 w-4 mb-0.5" />
          <span>Read</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSheetTab((t) => (t === 'notes' ? null : 'notes'))}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            mobileSheetTab === 'notes'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <Highlighter className="h-4 w-4 mb-0.5" />
          <span>Notes</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSheetTab((t) => (t === 'study' ? null : 'study'))}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            mobileSheetTab === 'study'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <ClipboardCheck className="h-4 w-4 mb-0.5" />
          <span>Study</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSheetTab((t) => (t === 'ask' ? null : 'ask'))}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            mobileSheetTab === 'ask'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <Compass className="h-4 w-4 mb-0.5" />
          <span>Ask</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileSheetTab((t) => (t === 'summary' ? null : 'summary'))}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium ${
            mobileSheetTab === 'summary'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <BookOpen className="h-4 w-4 mb-0.5" />
          <span>Guide</span>
        </button>
      </nav>

      {/* Mobile Slide-Up Bottom Sheet */}
      {mobileSheetTab && (
        <div className="lg:hidden fixed inset-x-0 bottom-14 top-16 z-40 flex flex-col justify-end bg-black/40 backdrop-blur-xs">
          <div className="flex h-[78%] flex-col rounded-t-3xl border-t border-stone-200 bg-[#FBF9F5] px-5 pt-2 pb-4 shadow-2xl dark:border-stone-800 dark:bg-[#191816]">
            <div className="mx-auto my-2 h-1 w-10 rounded-full bg-stone-300 dark:bg-stone-700" />
            <div className="flex items-center justify-between pb-2">
              <h3 className="font-display text-base font-semibold text-stone-900 dark:text-stone-100">
                {mobileSheetTab === 'notes'
                  ? 'Highlights & Comments'
                  : mobileSheetTab === 'study'
                    ? 'Study Check & Notes'
                    : mobileSheetTab === 'ask'
                      ? 'Ask Reading Assistant'
                      : 'Summary & Study Guide'}
              </h3>
              <button
                type="button"
                onClick={() => setMobileSheetTab(null)}
                className="p-2 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{studioContent(mobileSheetTab)}</div>
          </div>
        </div>
      )}

      {/* Text Selection Floating Popover */}
      {selectionDraft && (
        <SelectionPopover
          draft={selectionDraft}
          capturingQuizAnswer={Boolean(capturingQuestionId)}
          onAttachQuizAnswer={handleAttachQuizAnswerFromDraft}
          onHighlight={(color) => createHighlightFromDraft(color, false)}
          onHighlightAndComment={(color) => createHighlightFromDraft(color, true)}
          onAskKeyPoint={() => {
            setAskPrefill({ text: selectionDraft.text, page: selectionDraft.page });
            setSelectionDraft(null);
            window.getSelection()?.removeAllRanges();
            setActiveTab('ask');
            setSidebarOpen(true);
            if (window.innerWidth < 1024) setMobileSheetTab('ask');
          }}
          onDismiss={() => {
            setSelectionDraft(null);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}

      {/* Drag-and-Drop Full-Window Overlay */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/70 p-6 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-dashed border-amber-500 bg-[#FBF9F5] p-10 text-center shadow-2xl dark:bg-stone-900">
            <Upload className="mx-auto h-10 w-10 text-amber-700 dark:text-amber-400" />
            <h2 className="mt-4 font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
              Drop one or more PDFs
            </h2>
            <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400">
              Combine multiple PDFs into a single book or append chapters to your current book.
            </p>
          </div>
        </div>
      )}

      {/* Offline Status Toast */}
      {!isOnline && (
        <div className="fixed bottom-16 left-4 lg:bottom-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-stone-800 shadow-lg dark:border-amber-800 dark:bg-stone-900 dark:text-stone-200">
          <WifiOff className="h-3.5 w-3.5 text-amber-600" />
          <span>Offline Mode · Saved books & annotations work locally</span>
        </div>
      )}

      {/* Modals */}
      <BookBuilderModal
        isOpen={builderOpen}
        hasActiveBook={Boolean(pdfBytes)}
        activeBookTitle={title}
        initialFiles={builderInitialFiles}
        onClose={() => setBuilderOpen(false)}
        onBuildBook={handleBuildBook}
      />

      <LibraryModal
        isOpen={libraryOpen}
        documents={libraryDocs}
        activeDocId={docId}
        onClose={() => setLibraryOpen(false)}
        onSelectDoc={handleSelectLibraryDoc}
        onDeleteDoc={handleDeleteLibraryDoc}
        onTriggerUpload={openBookBuilder}
        onLoadSample={loadSampleDocument}
      />

      {pdfBytes && (
        <ExportModal
          isOpen={exportOpen}
          pdfBytes={pdfBytes}
          title={title}
          fileName={fileName}
          highlights={highlights}
          pageNotes={pageNotes}
          summary={summary}
          studyScratchpad={studyScratchpad}
          studyQuestions={studyQuestions}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
