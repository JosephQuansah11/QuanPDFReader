import React, { useState } from 'react';
import { SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';
import {
  PROMPT_PRESETS,
  type PromptConfig,
  type PromptStylePreset,
} from '../types/reader';

interface PromptConfigBarProps {
  config: PromptConfig;
  onChange: (next: PromptConfig) => void;
}

export function resolvePromptInstruction(config: PromptConfig): string {
  if (config.style === 'custom') {
    return (
      config.customInstruction.trim() ||
      PROMPT_PRESETS.plain.instruction
    );
  }
  return PROMPT_PRESETS[config.style].instruction;
}

export const PromptConfigBar: React.FC<PromptConfigBarProps> = ({
  config,
  onChange,
}) => {
  const [expanded, setExpanded] = useState(false);

  const activeLabel =
    config.style === 'custom'
      ? 'Custom Prompt'
      : PROMPT_PRESETS[config.style].label;

  return (
    <div className="rounded-lg border border-stone-200 bg-white/70 px-3 py-2 dark:border-stone-800 dark:bg-stone-900/60">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center justify-between gap-2 text-left text-xs"
      >
        <span className="flex items-center gap-1.5 font-medium text-stone-700 dark:text-stone-200">
          <SlidersHorizontal className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
          <span>AI Style: {activeLabel}</span>
        </span>
        <span className="flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400">
          <span>Configure</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="mt-2.5 pt-2.5 border-t border-stone-200 dark:border-stone-800 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            {(['plain', 'coach', 'analytical', 'custom'] as PromptStylePreset[]).map(
              (preset) => {
                const isSelected = config.style === preset;
                const label =
                  preset === 'custom' ? 'Custom' : PROMPT_PRESETS[preset].label;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChange({ ...config, style: preset })}
                    className={`rounded-md px-2.5 py-1.5 text-left text-[11px] font-medium border transition-colors ${
                      isSelected
                        ? 'border-amber-700 bg-amber-50/80 text-stone-900 dark:border-amber-500 dark:bg-amber-950/40 dark:text-stone-100'
                        : 'border-stone-200 text-stone-600 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-400 dark:hover:bg-stone-800'
                    }`}
                  >
                    {label}
                  </button>
                );
              }
            )}
          </div>

          {config.style !== 'custom' ? (
            <p className="text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
              {PROMPT_PRESETS[config.style].description}
            </p>
          ) : (
            <div>
              <label
                htmlFor="custom-ai-prompt"
                className="block text-[11px] font-medium text-stone-600 dark:text-stone-300 mb-1"
              >
                Custom Prompt Instruction
              </label>
              <textarea
                id="custom-ai-prompt"
                rows={2}
                value={config.customInstruction}
                onChange={(e) =>
                  onChange({ ...config, customInstruction: e.target.value })
                }
                placeholder="e.g., Explain with everyday metaphors and highlight practical takeaways..."
                className="w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
