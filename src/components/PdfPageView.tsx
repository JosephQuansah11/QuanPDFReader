import React, { useEffect, useRef, useState } from 'react';
import { TextLayer, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import { MessageSquare } from 'lucide-react';
import {
  HIGHLIGHT_COLORS,
  type NormalizedRect,
  type PageNote,
  type PdfHighlight,
} from '../types/reader';

export interface SelectionDraft {
  page: number;
  text: string;
  rects: NormalizedRect[];
  viewportRect: { left: number; top: number; width: number; height: number };
}

interface PdfPageViewProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  displayWidth: number;
  highlights: PdfHighlight[];
  pageNotes: PageNote[];
  activeHighlightId: string | null;
  activeNoteId: string | null;
  pinMode: boolean;
  isDarkPaper?: boolean;
  onTextSelected: (draft: SelectionDraft) => void;
  onSelectHighlight: (highlight: PdfHighlight) => void;
  onSelectNote: (note: PageNote) => void;
  onPlaceNotePin: (page: number, x: number, y: number) => void;
  onCanvasReady?: (pageNumber: number, dataUrl: string) => void;
}

function mergeLineRects(rects: NormalizedRect[]): NormalizedRect[] {
  if (rects.length <= 1) return rects;
  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: NormalizedRect[] = [];

  for (const r of sorted) {
    if (r.width < 0.002 || r.height < 0.002) continue;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Math.abs(prev.y - r.y) < 0.012 &&
      Math.abs(prev.height - r.height) < 0.015 &&
      r.x <= prev.x + prev.width + 0.015
    ) {
      const right = Math.max(prev.x + prev.width, r.x + r.width);
      const bottom = Math.max(prev.y + prev.height, r.y + r.height);
      prev.x = Math.min(prev.x, r.x);
      prev.y = Math.min(prev.y, r.y);
      prev.width = right - prev.x;
      prev.height = bottom - prev.y;
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

export const PdfPageView: React.FC<PdfPageViewProps> = ({
  pdfDoc,
  pageNumber,
  displayWidth,
  highlights,
  pageNotes,
  activeHighlightId,
  activeNoteId,
  pinMode,
  isDarkPaper = false,
  onTextSelected,
  onSelectHighlight,
  onSelectNote,
  onPlaceNotePin,
  onCanvasReady,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [pageSize, setPageSize] = useState<{ width: number; height: number }>({
    width: displayWidth,
    height: Math.round(displayWidth * 1.294),
  });
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    let textLayer: TextLayer | null = null;

    async function renderPage() {
      try {
        setRendered(false);
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = displayWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });
        // Supersample at least 2x for crisp, print-sharp typography on all displays
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);

        const cssWidth = Math.floor(viewport.width);
        const cssHeight = Math.floor(viewport.height);
        setPageSize({ width: cssWidth, height: cssHeight });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        canvas.width = Math.floor(cssWidth * dpr);
        canvas.height = Math.floor(cssHeight * dpr);
        canvas.style.width = `${cssWidth}px`;
        canvas.style.height = `${cssHeight}px`;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#FDFBF7';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
          transform: [dpr, 0, 0, dpr, 0, 0],
        });

        await renderTask.promise;
        if (cancelled) return;

        // Render PDF.js TextLayer for accurate text selection
        const textContainer = textLayerRef.current;
        if (textContainer) {
          textContainer.innerHTML = '';
          textContainer.style.setProperty('--scale-factor', String(viewport.scale));
          textContainer.style.setProperty('--total-scale-factor', String(viewport.scale));
          textContainer.style.width = `${cssWidth}px`;
          textContainer.style.height = `${cssHeight}px`;

          const textContent = await page.getTextContent();
          if (cancelled) return;

          textLayer = new TextLayer({
            textContentSource: textContent,
            container: textContainer,
            viewport,
          });
          await textLayer.render();
        }

        if (!cancelled) {
          setRendered(true);
          if (onCanvasReady && canvasRef.current) {
            try {
              onCanvasReady(pageNumber, canvasRef.current.toDataURL('image/png'));
            } catch {
              // Ignore snapshot errors on tainted canvases
            }
          }
        }
      } catch (err) {
        if (!cancelled && !(err instanceof Error && err.name === 'RenderingCancelledException')) {
          console.error(`Failed to render page ${pageNumber}:`, err);
        }
      }
    }

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
      if (textLayer) {
        try {
          textLayer.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, displayWidth]);

  const handleSelectionCapture = () => {
    if (pinMode) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;

    const text = selection.toString().replace(/\s+/g, ' ').trim();
    if (!text) return;

    const container = containerRef.current;
    const textLayer = textLayerRef.current;
    if (!container || !textLayer) return;

    const range = selection.getRangeAt(0);
    if (!textLayer.contains(range.commonAncestorContainer)) return;

    const containerBox = container.getBoundingClientRect();
    if (containerBox.width === 0 || containerBox.height === 0) return;

    const clientRects = Array.from(range.getClientRects());
    const rawNormalized: NormalizedRect[] = clientRects
      .filter((r) => r.width > 2 && r.height > 2)
      .map((r) => ({
        x: Math.max(0, (r.left - containerBox.left) / containerBox.width),
        y: Math.max(0, (r.top - containerBox.top) / containerBox.height),
        width: Math.min(1, r.width / containerBox.width),
        height: Math.min(1, r.height / containerBox.height),
      }));

    const rects = mergeLineRects(rawNormalized);
    if (rects.length === 0) return;

    const bounding = range.getBoundingClientRect();
    onTextSelected({
      page: pageNumber,
      text,
      rects,
      viewportRect: {
        left: bounding.left + bounding.width / 2,
        top: bounding.top,
        width: bounding.width,
        height: bounding.height,
      },
    });
  };

  const handlePageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode) return;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
    const y = Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height));
    onPlaceNotePin(pageNumber, x, y);
  };

  return (
    <div
      ref={containerRef}
      onMouseUp={handleSelectionCapture}
      onTouchEnd={() => {
        setTimeout(handleSelectionCapture, 60);
      }}
      onClick={handlePageClick}
      style={{ width: pageSize.width, height: pageSize.height }}
      className={`relative select-none overflow-hidden bg-[#FDFBF7] shadow-sm transition-opacity duration-200 ${
        pinMode ? 'cursor-crosshair' : ''
      }`}
    >
      {/* PDF Canvas */}
      <canvas
        ref={canvasRef}
        className={`block w-full h-full ${
          isDarkPaper ? 'invert-[0.88] hue-rotate-180 contrast-[0.95]' : ''
        }`}
      />

      {!rendered && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#FBF9F5] dark:bg-[#1E1C1A]">
          <div className="h-6 w-6 rounded-full border-2 border-stone-300 border-t-amber-700 animate-spin" />
        </div>
      )}

      {/* Highlight Layer */}
      <div className="pointer-events-none absolute inset-0 z-10">
        {highlights.map((hl) => {
          const palette = HIGHLIGHT_COLORS[hl.color];
          const isActive = hl.id === activeHighlightId;
          return (
            <React.Fragment key={hl.id}>
              {hl.rects.map((r, idx) => (
                <button
                  key={`${hl.id}-${idx}`}
                  type="button"
                  title={hl.comment ? `Comment: ${hl.comment}` : hl.text}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onSelectHighlight(hl);
                  }}
                  style={{
                    left: `${r.x * 100}%`,
                    top: `${r.y * 100}%`,
                    width: `${r.width * 100}%`,
                    height: `${r.height * 100}%`,
                    backgroundColor: palette.fillRgba,
                    boxShadow: isActive ? `0 0 0 1.5px ${palette.borderRgba}` : undefined,
                  }}
                  className="pointer-events-auto absolute rounded-[2px] mix-blend-multiply dark:mix-blend-screen transition-shadow hover:brightness-95 focus:outline-none"
                />
              ))}
            </React.Fragment>
          );
        })}
      </div>

      {/* Native Selectable Text Layer */}
      <div
        ref={textLayerRef}
        className={`pdf-text-layer ${pinMode ? 'pointer-events-none' : ''}`}
      />

      {/* Comment Pin Layer */}
      <div className="pointer-events-none absolute inset-0 z-30">
        {pageNotes.map((note, idx) => {
          const isActive = note.id === activeNoteId;
          return (
            <button
              key={note.id}
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                onSelectNote(note);
              }}
              style={{
                left: `${note.x * 100}%`,
                top: `${note.y * 100}%`,
              }}
              title={note.text}
              className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border shadow-md transition-transform hover:scale-110 ${
                isActive
                  ? 'bg-amber-600 text-white border-amber-700 scale-110'
                  : 'bg-[#FBF9F5] text-stone-800 border-stone-300 dark:bg-stone-800 dark:text-stone-100 dark:border-stone-600'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="sr-only">Comment {idx + 1}</span>
            </button>
          );
        })}
      </div>

      {/* Subtle Folio Page Number Footer */}
      <div className="pointer-events-none absolute bottom-1.5 right-3 z-20 font-mono text-[10px] text-stone-400/80">
        {pageNumber}
      </div>
    </div>
  );
};
