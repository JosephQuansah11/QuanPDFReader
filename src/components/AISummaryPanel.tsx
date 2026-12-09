import React, { useState } from 'react';
import { BookOpen, RefreshCw, AlertCircle, ArrowUpRight, GraduationCap } from 'lucide-react';
import type { AISummaryResult, PageTextData, PromptConfig } from '../types/reader';
import { PromptConfigBar, resolvePromptInstruction } from './PromptConfigBar';

interface AISummaryPanelProps {
  title: string;
  pageTexts: PageTextData[];
  currentSpreadPages: number[];
  summary?: AISummaryResult;
  promptConfig: PromptConfig;
  isOnline: boolean;
  onPromptConfigChange: (next: PromptConfig) => void;
  onSummaryGenerated: (summary: AISummaryResult) => void;
  onJumpToPage: (page: number) => void;
}

export const AISummaryPanel: React.FC<AISummaryPanelProps> = ({
  title,
  pageTexts,
  currentSpreadPages,
  summary,
  promptConfig,
  isOnline,
  onPromptConfigChange,
  onSummaryGenerated,
  onJumpToPage,
}) => {
  const [scope, setScope] = useState<'document' | 'spread'>('document');
  const [subView, setSubView] = useState<'summary' | 'guide'>('summary');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generateSummary = async (targetScope: 'document' | 'spread') => {
    if (!isOnline) {
      setError('You are offline. Connect to the internet to generate a summary & study guide.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          pages: pageTexts.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
          scope: targetScope,
          currentPages: currentSpreadPages,
          promptInstruction: resolvePromptInstruction(promptConfig),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI summary & study guide.');
      }
      onSummaryGenerated({
        ...data,
        scope: targetScope,
        generatedAt: Date.now(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate summary.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Scope Selector, Prompt Config & Generate Trigger */}
      <div className="space-y-2.5 pb-3 border-b border-stone-200 dark:border-stone-800">
        <PromptConfigBar config={promptConfig} onChange={onPromptConfigChange} />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-stone-200/70 p-0.5 dark:bg-stone-800">
            <button
              type="button"
              onClick={() => setScope('document')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scope === 'document'
                  ? 'bg-[#FBF9F5] text-stone-900 shadow-sm dark:bg-stone-700 dark:text-stone-100'
                  : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              Full Book
            </button>
            <button
              type="button"
              onClick={() => setScope('spread')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                scope === 'spread'
                  ? 'bg-[#FBF9F5] text-stone-900 shadow-sm dark:bg-stone-700 dark:text-stone-100'
                  : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              Open {currentSpreadPages.length > 1 ? 'Spread' : 'Page'}
            </button>
          </div>

          <button
            type="button"
            disabled={loading || pageTexts.length === 0}
            onClick={() => generateSummary(scope)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50 dark:bg-amber-700 dark:hover:bg-amber-600 whitespace-nowrap shrink-0 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Building...' : summary ? 'Regenerate' : 'Generate'}
          </button>
        </div>

        {/* Toggle between Summary and Study Guide when generated */}
        {summary && (
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-stone-200/60 p-0.5 dark:bg-stone-800/80">
            <button
              type="button"
              onClick={() => setSubView('summary')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium transition-colors ${
                subView === 'summary'
                  ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Summary
            </button>
            <button
              type="button"
              onClick={() => setSubView('guide')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium transition-colors ${
                subView === 'guide'
                  ? 'bg-[#FBF9F5] text-stone-900 shadow-xs dark:bg-stone-700 dark:text-stone-100'
                  : 'text-stone-600 dark:text-stone-400'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              Study Guide
            </button>
          </div>
        )}
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto studio-scroll pt-4 space-y-5 pb-4">
        {error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {loading && !summary && (
          <div className="space-y-3 animate-pulse">
            <div className="h-4 w-3/4 rounded bg-stone-200 dark:bg-stone-800" />
            <div className="h-3 w-full rounded bg-stone-200 dark:bg-stone-800" />
            <div className="h-3 w-5/6 rounded bg-stone-200 dark:bg-stone-800" />
            <div className="h-3 w-2/3 rounded bg-stone-200 dark:bg-stone-800" />
          </div>
        )}

        {!summary && !loading ? (
          <div className="py-8 px-2 text-center">
            <GraduationCap className="mx-auto h-7 w-7 text-stone-400 dark:text-stone-500" />
            <p className="mt-3 text-sm font-medium text-stone-700 dark:text-stone-300">
              Generate Summary & Study Guide
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
              Get a clear executive summary plus a structured study guide with key concepts,
              learning objectives, and a page-by-page roadmap tailored to your chosen AI style.
            </p>
            <button
              type="button"
              onClick={() => generateSummary(scope)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 dark:bg-amber-700 dark:hover:bg-amber-600"
            >
              Build Summary & Study Guide
            </button>
          </div>
        ) : null}

        {summary && subView === 'summary' && (
          <>
            <div>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {summary.scope === 'document' ? 'Full Book Summary' : 'Spread Summary'}
                <span aria-hidden="true"> · </span>
                <span className="font-mono">
                  {new Date(summary.generatedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </p>
              <h3 className="mt-1.5 font-display text-base font-semibold leading-snug text-stone-900 dark:text-stone-100">
                {summary.headline}
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-stone-700 dark:text-stone-300 whitespace-pre-line">
                {summary.executiveSummary}
              </p>
            </div>

            {summary.keyPoints.length > 0 && (
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
                <h4 className="text-xs font-semibold text-stone-800 dark:text-stone-200 mb-3">
                  Key Takeaways
                </h4>
                <ul className="space-y-3">
                  {summary.keyPoints.map((kp, i) => (
                    <li
                      key={i}
                      className="text-xs leading-relaxed text-stone-700 dark:text-stone-300"
                    >
                      <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400 mb-0.5">
                        <span>{kp.theme}</span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onJumpToPage(kp.page)}
                          className="inline-flex items-center gap-0.5 font-mono text-amber-700 hover:underline dark:text-amber-400"
                        >
                          Page {kp.page}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </div>
                      <p>{kp.point}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {summary.pageDigests.length > 0 && (
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
                <h4 className="text-xs font-semibold text-stone-800 dark:text-stone-200 mb-3">
                  Page-by-Page Breakdown
                </h4>
                <div className="space-y-2.5">
                  {summary.pageDigests.map((pd) => (
                    <div
                      key={pd.page}
                      className="flex items-baseline gap-2.5 text-xs leading-relaxed"
                    >
                      <button
                        type="button"
                        onClick={() => onJumpToPage(pd.page)}
                        className="shrink-0 font-mono text-[11px] text-amber-700 hover:underline dark:text-amber-400"
                      >
                        p.{pd.page}
                      </button>
                      <p className="text-stone-700 dark:text-stone-300">{pd.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {summary && subView === 'guide' && (
          <>
            {!summary.studyGuide ? (
              <div className="py-8 text-center">
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Click <strong>Regenerate</strong> above to build a structured study guide for
                  this document.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Learning Objectives */}
                <div>
                  <h4 className="text-xs font-semibold text-stone-900 dark:text-stone-100 mb-2">
                    What You Will Master
                  </h4>
                  <ul className="space-y-2 list-disc list-inside text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                    {summary.studyGuide.learningObjectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>
                </div>

                {/* Study Roadmap */}
                <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
                  <h4 className="text-xs font-semibold text-stone-900 dark:text-stone-100 mb-2.5">
                    Study Roadmap
                  </h4>
                  <div className="space-y-3">
                    {summary.studyGuide.studyRoadmap.map((step, idx) => (
                      <div key={idx} className="text-xs leading-relaxed">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-stone-800 dark:text-stone-200">
                            0{idx + 1}. {step.stepTitle}
                          </span>
                          <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                            {step.pages}
                          </span>
                        </div>
                        <p className="mt-0.5 text-stone-600 dark:text-stone-400">{step.focus}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Key Concepts & Definitions */}
                <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
                  <h4 className="text-xs font-semibold text-stone-900 dark:text-stone-100 mb-2.5">
                    Key Concepts & Glossary
                  </h4>
                  <dl className="divide-y divide-stone-200/70 dark:divide-stone-800">
                    {summary.studyGuide.keyConcepts.map((kc, idx) => (
                      <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                            {kc.term}
                          </dt>
                          <button
                            type="button"
                            onClick={() => onJumpToPage(kc.page)}
                            className="inline-flex items-center gap-0.5 font-mono text-[11px] text-amber-700 hover:underline dark:text-amber-400 shrink-0"
                          >
                            p.{kc.page}
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        </div>
                        <dd className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                          {kc.definition}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Memory & Recall Tip */}
                {summary.studyGuide.memoryTip && (
                  <div className="rounded-lg border border-stone-200 bg-stone-100/80 p-3 text-xs leading-relaxed text-stone-700 dark:border-stone-800 dark:bg-stone-800/60 dark:text-stone-300">
                    <span className="font-semibold text-stone-900 dark:text-stone-100">
                      Recall Tip:{' '}
                    </span>
                    {summary.studyGuide.memoryTip}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
