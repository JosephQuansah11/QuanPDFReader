import React, { useEffect, useState } from 'react';
import { Send, AlertCircle, ArrowUpRight, X, Compass } from 'lucide-react';
import type { AIAskEntry, PageTextData, PromptConfig } from '../types/reader';
import { PromptConfigBar, resolvePromptInstruction } from './PromptConfigBar';

interface AskKeyPointPanelProps {
  title: string;
  pageTexts: PageTextData[];
  activePage: number;
  prefillContext?: { text: string; page: number } | null;
  history: AIAskEntry[];
  promptConfig: PromptConfig;
  isOnline: boolean;
  onPromptConfigChange: (next: PromptConfig) => void;
  onClearPrefill: () => void;
  onAskSuccess: (entry: AIAskEntry) => void;
  onJumpToPage: (page: number) => void;
}

const SUGGESTED_PROMPTS = [
  'Explain the core argument of this page in simple terms.',
  'What is the single most important key point in this document?',
  'Give a real-world example of the concept on the current page.',
  'Break down any complex terms or claims so I understand them fully.',
];

export const AskKeyPointPanel: React.FC<AskKeyPointPanelProps> = ({
  title,
  pageTexts,
  activePage,
  prefillContext,
  history,
  promptConfig,
  isOnline,
  onPromptConfigChange,
  onClearPrefill,
  onAskSuccess,
  onJumpToPage,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (prefillContext) {
      setQuestion('Help me understand the key point and meaning of this highlighted passage.');
    }
  }, [prefillContext]);

  const submitQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    if (!isOnline) {
      setError('You are offline. Reconnect to ask Gemini for a key point.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          question: trimmed,
          selectedText: prefillContext?.text,
          activePage: prefillContext?.page ?? activePage,
          pages: pageTexts.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
          promptInstruction: resolvePromptInstruction(promptConfig),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to extract key point.');
      }

      onAskSuccess({
        id: crypto.randomUUID(),
        question: trimmed,
        selectedText: prefillContext?.text,
        activePage: prefillContext?.page ?? activePage,
        keyPoint: data.keyPoint,
        explanation: data.explanation,
        foundInContext: Boolean(data.foundInContext),
        citations: Array.isArray(data.citations) ? data.citations : [],
        createdAt: Date.now(),
      });
      setQuestion('');
      onClearPrefill();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Prompt Config & Input Box */}
      <div className="pb-3 border-b border-stone-200 dark:border-stone-800 space-y-2.5">
        <PromptConfigBar config={promptConfig} onChange={onPromptConfigChange} />

        {prefillContext && (
          <div className="flex items-start justify-between gap-2 rounded-lg bg-amber-50/70 px-3 py-2 text-xs text-stone-700 dark:bg-amber-950/30 dark:text-stone-300">
            <div className="min-w-0">
              <p className="font-mono text-[10px] text-amber-800 dark:text-amber-400">
                Context · Page {prefillContext.page}
              </p>
              <p className="mt-0.5 line-clamp-2 italic">“{prefillContext.text}”</p>
            </div>
            <button
              type="button"
              onClick={onClearPrefill}
              className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitQuestion(question);
              }
            }}
            placeholder="Ask anything to understand this book..."
            className="flex-1 resize-none rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
          />
          <button
            type="button"
            disabled={loading || !question.trim()}
            onClick={() => submitQuestion(question)}
            aria-label="Ask reading assistant"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-40 dark:bg-amber-700 dark:hover:bg-amber-600 transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Results & History */}
      <div className="flex-1 overflow-y-auto studio-scroll pt-4 space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading && (
          <div className="rounded-lg border border-stone-200 p-3.5 space-y-2 animate-pulse dark:border-stone-800">
            <div className="h-3.5 w-2/3 rounded bg-stone-200 dark:bg-stone-800" />
            <div className="h-3 w-full rounded bg-stone-200 dark:bg-stone-800" />
            <div className="h-3 w-4/5 rounded bg-stone-200 dark:bg-stone-800" />
          </div>
        )}

        {history.length === 0 && !loading ? (
          <div className="py-4 space-y-4">
            <div className="text-center px-2">
              <Compass className="mx-auto h-7 w-7 text-stone-400 dark:text-stone-500" />
              <p className="mt-2.5 text-sm font-medium text-stone-700 dark:text-stone-300">
                Reading Assistant
              </p>
              <p className="mt-1 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
                Ask about any concept, passage, or page. Responses adapt to your chosen AI style and
                cite exact pages.
              </p>
            </div>
            <div className="space-y-1.5">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => submitQuestion(prompt)}
                  className="block w-full rounded-lg border border-stone-200 px-3 py-2 text-left text-xs text-stone-700 hover:border-amber-600/60 hover:bg-stone-100/80 dark:border-stone-800 dark:text-stone-300 dark:hover:bg-stone-800/60 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-stone-800">
            {history.map((item) => (
              <div key={item.id} className="py-4 first:pt-0 space-y-2.5">
                <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                  {item.question}
                </p>

                <div className="space-y-1.5">
                  <p className="text-sm font-semibold leading-snug text-stone-900 dark:text-stone-100">
                    {item.keyPoint}
                  </p>
                  <p className="text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                    {item.explanation}
                  </p>
                </div>

                {!item.foundInContext && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    Note: Not directly verified in the loaded PDF text.
                  </p>
                )}

                {item.citations.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {item.citations.map((cit, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onJumpToPage(cit.page)}
                        className="flex w-full items-start gap-2 rounded-lg bg-stone-100/90 px-2.5 py-2 text-left text-xs hover:bg-stone-200/70 dark:bg-stone-800/70 dark:hover:bg-stone-800 transition-colors"
                      >
                        <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] text-amber-700 dark:text-amber-400">
                          p.{cit.page}
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                        <span className="text-stone-600 dark:text-stone-300 line-clamp-2">
                          “{cit.excerpt}”
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
