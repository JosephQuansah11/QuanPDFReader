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

export type PromptStylePreset = 'plain' | 'coach' | 'analytical' | 'custom';

export interface PromptConfig {
  style: PromptStylePreset;
  customInstruction: string;
}

export const PROMPT_PRESETS: Record<
  Exclude<PromptStylePreset, 'custom'>,
  { label: string; description: string; instruction: string }
> = {
  plain: {
    label: 'Plain & Simple',
    description: 'Clear everyday language and simple analogies with zero jargon.',
    instruction:
      'Explain concepts in clear, everyday plain English using concrete analogies. Avoid unnecessary jargon and make every idea effortless to grasp.',
  },
  coach: {
    label: 'Study Coach',
    description: 'Step-by-step breakdown focused on mastery and exam recall.',
    instruction:
      'Act as a supportive study coach. Break ideas down step-by-step, highlight why each concept matters, and emphasize memorable mental models.',
  },
  analytical: {
    label: 'Deep Analytical',
    description: 'Thorough structure, evidence, and logical implications.',
    instruction:
      'Provide a rigorous analytical breakdown focusing on underlying arguments, supporting evidence, nuances, and logical connections.',
  },
};

export interface AISummaryKeyPoint {
  point: string;
  page: number;
  theme: string;
}

export interface AISummaryPageDigest {
  page: number;
  summary: string;
}

export interface StudyGuideConcept {
  term: string;
  definition: string;
  page: number;
}

export interface StudyGuideStep {
  stepTitle: string;
  focus: string;
  pages: string;
}

export interface AISummaryResult {
  headline: string;
  executiveSummary: string;
  keyPoints: AISummaryKeyPoint[];
  pageDigests: AISummaryPageDigest[];
  studyGuide?: {
    learningObjectives: string[];
    keyConcepts: StudyGuideConcept[];
    studyRoadmap: StudyGuideStep[];
    memoryTip: string;
  };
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
