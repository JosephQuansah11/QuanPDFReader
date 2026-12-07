export type HighlightColor = 'amber' | 'sage' | 'sky' | 'rose';

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HighlightReply {
  id: string;
  text: string;
  createdAt: number;
}

export interface PdfHighlight {
  id: string;
  page: number;
  text: string;
  color: HighlightColor;
  rects: NormalizedRect[];
  comment?: string;
  replies?: HighlightReply[];
  createdAt: number;
}

export interface PageNote {
  id: string;
  page: number;
  x: number;
  y: number;
  text: string;
  createdAt: number;
}

export interface PageTextData {
  pageNumber: number;
  text: string;
  width: number;
  height: number;
}

export interface AISummaryKeyPoint {
  point: string;
  page: number;
  theme: string;
}

export interface AISummaryPageDigest {
  page: number;
  summary: string;
}

export interface AISummaryResult {
  headline: string;
  executiveSummary: string;
  keyPoints: AISummaryKeyPoint[];
  pageDigests: AISummaryPageDigest[];
  scope: 'document' | 'spread';
  generatedAt: number;
}

export interface AICitation {
  page: number;
  excerpt: string;
}

export interface AIAskEntry {
  id: string;
  question: string;
  selectedText?: string;
  activePage?: number;
  keyPoint: string;
  explanation: string;
  foundInContext: boolean;
  citations: AICitation[];
  createdAt: number;
}

export interface BookChapter {
  id: string;
  title: string;
  fileName: string;
  startPage: number;
  endPage: number;
}

export interface StudyQuestion {
  id: string;
  question: string;
  targetPage: number;
  conceptHint: string;
  userJotDown: string;
  highlightedAnswerText?: string;
  highlightedAnswerPage?: number;
  feedback?: {
    verdict: string;
    strengths: string;
    missingNuance: string;
    reviewPage: number;
  };
}

export interface SavedDocumentRecord {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  updatedAt: number;
  pdfBytes: ArrayBuffer;
  chapters?: BookChapter[];
  highlights: PdfHighlight[];
  pageNotes: PageNote[];
  summary?: AISummaryResult;
  askHistory: AIAskEntry[];
  studyQuestions?: StudyQuestion[];
  studyScratchpad?: string;
}

export interface DocumentMetaSummary {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  updatedAt: number;
  highlightCount: number;
  noteCount: number;
}

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  {
    label: string;
    fillRgba: string;
    borderRgba: string;
    swatchBg: string;
    pdfRgb: [number, number, number];
  }
> = {
  amber: {
    label: 'Warm Amber',
    fillRgba: 'rgba(245, 158, 11, 0.30)',
    borderRgba: 'rgba(217, 119, 6, 0.65)',
    swatchBg: '#F59E0B',
    pdfRgb: [0.96, 0.72, 0.16],
  },
  sage: {
    label: 'Sage Mint',
    fillRgba: 'rgba(16, 185, 129, 0.25)',
    borderRgba: 'rgba(5, 150, 105, 0.6)',
    swatchBg: '#10B981',
    pdfRgb: [0.22, 0.78, 0.56],
  },
  sky: {
    label: 'Lapis Sky',
    fillRgba: 'rgba(59, 130, 246, 0.24)',
    borderRgba: 'rgba(37, 99, 235, 0.6)',
    swatchBg: '#3B82F6',
    pdfRgb: [0.35, 0.62, 0.96],
  },
  rose: {
    label: 'Terracotta Rose',
    fillRgba: 'rgba(244, 63, 94, 0.24)',
    borderRgba: 'rgba(225, 29, 72, 0.6)',
    swatchBg: '#F43F5E',
    pdfRgb: [0.95, 0.38, 0.48],
  },
};
