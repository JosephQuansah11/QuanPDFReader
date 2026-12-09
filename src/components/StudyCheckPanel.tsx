import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Highlighter,
  Lightbulb,
  RefreshCw,
} from 'lucide-react';
import type { PageTextData, PromptConfig, StudyQuestion } from '../types/reader';
import { resolvePromptInstruction } from './PromptConfigBar';

interface StudyCheckPanelProps {
  title: string;
  pageTexts: PageTextData[];
  currentSpreadPages: number[];
  questions: StudyQuestion[];
  scratchpad: string;
  capturingQuestionId: string | null;
  promptConfig: PromptConfig;
  isOnline: boolean;
  onQuestionsChange: (questions: StudyQuestion[]) => void;
  onScratchpadChange: (text: string) => void;
  onToggleCaptureAnswer: (questionId: string | null) => void;
  onJumpToPage: (page: number) => void;
}

export const StudyCheckPanel: React.FC<StudyCheckPanelProps> = ({
  title,
  pageTexts,
  currentSpreadPages,
  questions,
  scratchpad,
  capturingQuestionId,
  promptConfig,
  isOnline,
  onQuestionsChange,
  onScratchpadChange,
  onToggleCaptureAnswer,
  onJumpToPage,
}) => {
  const [scope, setScope] = useState<'spread' | 'document'>('document');
  const [generating, setGenerating] = useState(false);
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const generateQuestions = async () => {
    if (!isOnline) {
      setError('You are offline. Reconnect to generate comprehension questions.');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/check-understanding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          pages: pageTexts.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
          focusPages: scope === 'spread' ? currentSpreadPages : undefined,
          promptInstruction: resolvePromptInstruction(promptConfig),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create study check questions.');
      }
      const next: StudyQuestion[] = (data.questions || []).map(
        (q: { question: string; targetPage: number; conceptHint: string }) => ({
          id: crypto.randomUUID(),
          question: q.question,
          targetPage: q.targetPage,
          conceptHint: q.conceptHint,
          userJotDown: '',
        })
      );
      onQuestionsChange(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate questions.');
    } finally {
      setGenerating(false);
    }
  };

  const evaluateAnswer = async (q: StudyQuestion) => {
    if (!isOnline) {
      setError('You are offline. Reconnect to check your answer.');
      return;
    }
    if (!q.userJotDown.trim() && !q.highlightedAnswerText?.trim()) {
      setError('Jot down your understanding or highlight an answer in the book first.');
      return;
    }
    setEvaluatingId(q.id);
    setError(null);
    try {
      const res = await fetch('/api/ai/evaluate-understanding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          question: q.question,
          userJotDown: q.userJotDown,
          highlightedAnswerText: q.highlightedAnswerText,
          pages: pageTexts.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
          promptInstruction: resolvePromptInstruction(promptConfig),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to evaluate understanding.');
      }
      const updated = questions.map((item) =>
        item.id === q.id
          ? {
              ...item,
              feedback: {
                verdict: data.verdict,
                strengths: data.strengths,
                missingNuance: data.missingNuance,
                reviewPage: data.reviewPage,
              },
            }
          : item
      );
      onQuestionsChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluatingId(null);
    }
  };

  const updateJotDown = (id: string, value: string) => {
    onQuestionsChange(
      questions.map((q) => (q.id === id ? { ...q, userJotDown: value } : q))
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 dark:border-stone-800">
        <div className="flex items-center gap-1 rounded-lg bg-stone-200/70 p-0.5 dark:bg-stone-800">
          <button
            type="button"
            onClick={() => setScope('document')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              scope === 'document'
                ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            Whole Book
          </button>
          <button
            type="button"
            onClick={() => setScope('spread')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              scope === 'spread'
                ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            Open Pages
          </button>
        </div>

        <button
          type="button"
          disabled={generating || pageTexts.length === 0}
          onClick={generateQuestions}
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50 dark:bg-amber-700 dark:hover:bg-amber-600 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`} />
          {generating ? 'Creating...' : questions.length > 0 ? 'New Questions' : 'Test Me'}
        </button>
      </div>

      {/* Scrollable Study Check & Scratchpad Body */}
      <div className="flex-1 overflow-y-auto studio-scroll pt-4 space-y-5 pb-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Freeform Jot-Down Understanding Scratchpad */}
        <div>
          <label
            htmlFor="study-scratchpad"
            className="block text-xs font-semibold text-stone-800 dark:text-stone-200 mb-1.5"
          >
            Jot Down Your Understanding
          </label>
          <textarea
            id="study-scratchpad"
            rows={3}
            value={scratchpad}
            onChange={(e) => onScratchpadChange(e.target.value)}
            placeholder="Summarize what you have learned in your own words as you read..."
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          />
        </div>

        {/* Comprehension Questions */}
        <div className="pt-3 border-t border-stone-200 dark:border-stone-800">
          {questions.length === 0 && !generating ? (
            <div className="py-6 text-center px-2">
              <ClipboardCheck className="mx-auto h-7 w-7 text-stone-400 dark:text-stone-500" />
              <p className="mt-2.5 text-sm font-medium text-stone-700 dark:text-stone-300">
                Check your comprehension
              </p>
              <p className="mt-1 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
                Generate quick understanding checks and answer by either jotting down your thoughts
                or highlighting the supporting passage right in the book.
              </p>
              <button
                type="button"
                onClick={generateQuestions}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 dark:bg-amber-700 dark:hover:bg-amber-600"
              >
                Generate Check Questions
              </button>
            </div>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-stone-800">
              {questions.map((q, idx) => {
                const isCapturing = capturingQuestionId === q.id;
                const isEvaluating = evaluatingId === q.id;
                const showHint = Boolean(revealedHints[q.id]);

                return (
                  <div key={q.id} className="py-4 first:pt-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold leading-snug text-stone-900 dark:text-stone-100">
                        {idx + 1}. {q.question}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        title="Toggle hint"
                        className="shrink-0 p-1 rounded text-stone-400 hover:text-amber-700 dark:hover:text-amber-400"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {showHint && (
                      <div className="rounded-lg bg-stone-100 px-3 py-2 text-[11px] text-stone-600 dark:bg-stone-800/80 dark:text-stone-300">
                        Hint: {q.conceptHint}{' '}
                        <button
                          type="button"
                          onClick={() => onJumpToPage(q.targetPage)}
                          className="ml-1 inline-flex items-center gap-0.5 font-mono text-amber-700 hover:underline dark:text-amber-400"
                        >
                          p.{q.targetPage}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}

                    {/* Highlighted Answer Preview */}
                    {q.highlightedAnswerText && (
                      <div className="rounded-lg bg-emerald-50/80 px-3 py-2 text-xs text-stone-800 dark:bg-emerald-950/30 dark:text-stone-200">
                        <div className="flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-400 mb-0.5">
                          <span>Highlighted Answer</span>
                          {q.highlightedAnswerPage && (
                            <button
                              type="button"
                              onClick={() => onJumpToPage(q.highlightedAnswerPage!)}
                              className="font-mono hover:underline"
                            >
                              p.{q.highlightedAnswerPage}
                            </button>
                          )}
                        </div>
                        <p className="italic line-clamp-3">“{q.highlightedAnswerText}”</p>
                      </div>
                    )}

                    {/* Jot Down Answer Box */}
                    <textarea
                      rows={2}
                      value={q.userJotDown}
                      onChange={(e) => updateJotDown(q.id, e.target.value)}
                      placeholder="Jot down your answer in your own words..."
                      className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
                    />

                    {/* Action Row: Highlight in Book OR Check Understanding */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleCaptureAnswer(isCapturing ? null : q.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isCapturing
                            ? 'border-amber-700 bg-amber-700 text-white'
                            : 'border-stone-300 text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800'
                        }`}
                      >
                        <Highlighter className="h-3.5 w-3.5" />
                        {isCapturing ? 'Select Text in Book...' : 'Highlight Answer'}
                      </button>

                      <button
                        type="button"
                        disabled={
                          isEvaluating ||
                          (!q.userJotDown.trim() && !q.highlightedAnswerText?.trim())
                        }
                        onClick={() => evaluateAnswer(q)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-stone-800 disabled:opacity-40 dark:bg-amber-700 dark:hover:bg-amber-600 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isEvaluating ? 'Checking...' : 'Check Answer'}
                      </button>
                    </div>

                    {/* Evaluation Feedback */}
                    {q.feedback && (
                      <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs space-y-1.5 dark:border-stone-800 dark:bg-stone-900/70">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-stone-900 dark:text-stone-100">
                            {q.feedback.verdict}
                          </span>
                          <button
                            type="button"
                            onClick={() => onJumpToPage(q.feedback!.reviewPage)}
                            className="inline-flex items-center gap-0.5 font-mono text-[11px] text-amber-700 hover:underline dark:text-amber-400"
                          >
                            Review p.{q.feedback.reviewPage}
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="text-stone-700 dark:text-stone-300">
                          {q.feedback.strengths}
                        </p>
                        {q.feedback.missingNuance && (
                          <p className="text-stone-500 dark:text-stone-400">
                            {q.feedback.missingNuance}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
