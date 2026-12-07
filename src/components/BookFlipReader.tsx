import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PdfPageView, type SelectionDraft } from './PdfPageView';
import type { PageNote, PdfHighlight } from '../types/reader';

interface BookFlipReaderProps {
  pdfDoc: PDFDocumentProxy;
  pageCount: number;
  currentPage: number;
  spreadMode: 'spread' | 'single';
  zoomScale: number;
  isDarkPaper: boolean;
  pinMode: boolean;
  highlights: PdfHighlight[];
  pageNotes: PageNote[];
  activeHighlightId: string | null;
  activeNoteId: string | null;
  onPageChange: (page: number) => void;
  onTextSelected: (draft: SelectionDraft) => void;
  onSelectHighlight: (highlight: PdfHighlight) => void;
  onSelectNote: (note: PageNote) => void;
  onPlaceNotePin: (page: number, x: number, y: number) => void;
}

interface FlipAnimationState {
  direction: 'next' | 'prev';
  targetPage: number;
  frontImg?: string;
  backImg?: string;
  progress: number; // 0 to 1
}

const FLIP_DURATION_MS = 1250; // Slow, deliberate page-turn cadence

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export const BookFlipReader: React.FC<BookFlipReaderProps> = ({
  pdfDoc,
  pageCount,
  currentPage,
  spreadMode,
  zoomScale,
  isDarkPaper,
  pinMode,
  highlights,
  pageNotes,
  activeHighlightId,
  activeNoteId,
  onPageChange,
  onTextSelected,
  onSelectHighlight,
  onSelectNote,
  onPlaceNotePin,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageBounds, setStageBounds] = useState({ width: 960, height: 700 });
  const pageSnapshotsRef = useRef<Record<number, string>>({});
  const [flipState, setFlipState] = useState<FlipAnimationState | null>(null);
  const rafRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  // Measure available stage width for crisp page sizing
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setStageBounds({
        width: el.clientWidth,
        height: el.clientHeight,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const spreadPages = useMemo(() => {
    if (spreadMode === 'single') {
      return { left: currentPage, right: null as number | null };
    }
    const left = currentPage % 2 === 1 ? currentPage : Math.max(1, currentPage - 1);
    const right = left + 1 <= pageCount ? left + 1 : null;
    return { left, right };
  }, [currentPage, pageCount, spreadMode]);

  const pageWidth = useMemo(() => {
    const horizontalPadding = spreadMode === 'spread' ? 120 : 32;
    const availableW = Math.max(260, stageBounds.width - horizontalPadding);
    const basePageW =
      spreadMode === 'spread'
        ? Math.min(620, Math.floor(availableW / 2) - 4)
        : Math.min(780, availableW);
    return Math.max(240, Math.round(basePageW * zoomScale));
  }, [stageBounds.width, spreadMode, zoomScale]);

  const canGoPrev = spreadPages.left > 1 && !flipState;
  const canGoNext =
    (spreadMode === 'spread'
      ? (spreadPages.right ?? spreadPages.left) < pageCount
      : spreadPages.left < pageCount) && !flipState;

  const handleSnapshotReady = useCallback((pageNum: number, dataUrl: string) => {
    pageSnapshotsRef.current[pageNum] = dataUrl;
  }, []);

  const triggerFlip = useCallback(
    (direction: 'next' | 'prev') => {
      if (flipState) return;
      const step = spreadMode === 'spread' ? 2 : 1;
      const nextTarget =
        direction === 'next'
          ? Math.min(pageCount, spreadPages.left + step)
          : Math.max(1, spreadPages.left - step);

      if (nextTarget === spreadPages.left) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        onPageChange(nextTarget);
        return;
      }

      const frontPage =
        spreadMode === 'spread'
          ? direction === 'next'
            ? spreadPages.right ?? spreadPages.left
            : spreadPages.left
          : spreadPages.left;

      const backPage =
        spreadMode === 'spread'
          ? direction === 'next'
            ? nextTarget
            : nextTarget + 1 <= pageCount
              ? nextTarget + 1
              : nextTarget
          : nextTarget;

      setFlipState({
        direction,
        targetPage: nextTarget,
        frontImg: pageSnapshotsRef.current[frontPage],
        backImg: pageSnapshotsRef.current[backPage],
        progress: 0,
      });

      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const raw = Math.min(1, elapsed / FLIP_DURATION_MS);
        const eased = easeInOutQuad(raw);

        if (raw < 1) {
          setFlipState((prev) => (prev ? { ...prev, progress: eased } : null));
          rafRef.current = requestAnimationFrame(tick);
        } else {
          onPageChange(nextTarget);
          setFlipState(null);
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [flipState, spreadMode, pageCount, spreadPages.left, spreadPages.right, onPageChange]
  );

  // Keyboard arrow shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (canGoNext) triggerFlip('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (canGoPrev) triggerFlip('prev');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canGoNext, canGoPrev, triggerFlip]);

  // Touch swipe navigation on mobile & tablet
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      time: Date.now(),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      touchStartRef.current = null;
      return;
    }

    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    const elapsed = Date.now() - touchStartRef.current.time;
    touchStartRef.current = null;

    if (elapsed < 450 && Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0 && canGoNext) {
        triggerFlip('next');
      } else if (dx > 0 && canGoPrev) {
        triggerFlip('prev');
      }
    }
  };

  // Underlying pages visible beneath the turning leaf
  const displayedLeftPage =
    flipState &&
    (spreadMode === 'single' || (spreadMode === 'spread' && flipState.direction === 'prev'))
      ? flipState.targetPage
      : spreadPages.left;

  const displayedRightPage =
    flipState && spreadMode === 'spread' && flipState.direction === 'next'
      ? flipState.targetPage + 1 <= pageCount
        ? flipState.targetPage + 1
        : null
      : spreadPages.right;

  // Compute physical 3D leaf kinematics from flipState.progress (0 -> 1)
  const p = flipState?.progress ?? 0;
  const arcLift = Math.sin(p * Math.PI); // peaks at 1.0 mid-turn
  const maxAngle = spreadMode === 'spread' ? 180 : 124;
  const leafAngle =
    flipState?.direction === 'next' ? -p * maxAngle : p * maxAngle;
  const leafLiftZ = arcLift * 32;
  const leafSkewY =
    flipState?.direction === 'next' ? -arcLift * 1.6 : arcLift * 1.6;

  return (
    <div
      ref={stageRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative flex flex-1 w-full items-center justify-center overflow-auto studio-scroll px-2 py-4 md:px-6 md:py-6"
    >
      {/* Left Flip Trigger Button */}
      <button
        type="button"
        aria-label="Previous page"
        disabled={!canGoPrev}
        onClick={() => triggerFlip('prev')}
        className="hidden sm:flex shrink-0 mr-3 h-11 w-11 items-center justify-center rounded-full border border-stone-300/80 bg-[#FBF9F5]/90 text-stone-700 shadow-sm transition-all hover:bg-white hover:scale-105 disabled:opacity-25 disabled:pointer-events-none dark:border-stone-700 dark:bg-stone-800/90 dark:text-stone-200 dark:hover:bg-stone-800"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      {/* Book Spread Container with 3D Perspective & Physical Page Stack */}
      <div className="book-stage-perspective relative flex items-center justify-center">
        <div
          className={`relative flex items-stretch rounded-sm shadow-[0_26px_70px_-16px_rgba(28,25,23,0.34)] dark:shadow-[0_26px_70px_-16px_rgba(0,0,0,0.75)] ring-1 ring-stone-300/90 dark:ring-stone-700/80 ${
            spreadMode === 'spread'
              ? 'bg-[#D6CFC2] dark:bg-[#23201D] px-[6px] py-[4px]'
              : 'bg-[#E3DDD1] dark:bg-[#1E1C1A] px-[4px] py-[3px]'
          }`}
        >
          {/* Left Page Stack Thickness Indicator */}
          {spreadMode === 'spread' && spreadPages.left > 1 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 left-0.5 w-[4px] bg-[repeating-linear-gradient(to_right,#ebe6dc_0px,#ebe6dc_1px,#c8c0b2_1px,#c8c0b2_2px)] dark:bg-[repeating-linear-gradient(to_right,#292524_0px,#292524_1px,#1c1917_1px,#1c1917_2px)]"
            />
          )}

          {/* Left Page Slot (or Single Page Slot) */}
          <div className="relative overflow-hidden">
            <PdfPageView
              pdfDoc={pdfDoc}
              pageNumber={displayedLeftPage}
              displayWidth={pageWidth}
              highlights={highlights.filter((h) => h.page === displayedLeftPage)}
              pageNotes={pageNotes.filter((n) => n.page === displayedLeftPage)}
              activeHighlightId={activeHighlightId}
              activeNoteId={activeNoteId}
              pinMode={pinMode}
              isDarkPaper={isDarkPaper}
              onTextSelected={onTextSelected}
              onSelectHighlight={onSelectHighlight}
              onSelectNote={onSelectNote}
              onPlaceNotePin={onPlaceNotePin}
              onCanvasReady={handleSnapshotReady}
            />

            {/* Book Spine Gutter Shadow */}
            {spreadMode === 'spread' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-stone-950/16 via-stone-900/5 to-transparent dark:from-black/45"
              />
            )}

            {/* Cast Shadow on Left Page during Flip */}
            {flipState && (
              <div
                aria-hidden="true"
                style={{
                  opacity:
                    flipState.direction === 'next'
                      ? Math.max(0, (p - 0.45) * 0.55)
                      : Math.max(0, (0.65 - p) * 0.65),
                }}
                className="pointer-events-none absolute inset-0 z-30 bg-gradient-to-l from-black/30 via-black/10 to-transparent"
              />
            )}
          </div>

          {/* Right Page Slot (Spread Mode Only) */}
          {spreadMode === 'spread' && (
            <div className="relative overflow-hidden border-l border-stone-400/50 dark:border-stone-700/80">
              {displayedRightPage ? (
                <PdfPageView
                  pdfDoc={pdfDoc}
                  pageNumber={displayedRightPage}
                  displayWidth={pageWidth}
                  highlights={highlights.filter((h) => h.page === displayedRightPage)}
                  pageNotes={pageNotes.filter((n) => n.page === displayedRightPage)}
                  activeHighlightId={activeHighlightId}
                  activeNoteId={activeNoteId}
                  pinMode={pinMode}
                  isDarkPaper={isDarkPaper}
                  onTextSelected={onTextSelected}
                  onSelectHighlight={onSelectHighlight}
                  onSelectNote={onSelectNote}
                  onPlaceNotePin={onPlaceNotePin}
                  onCanvasReady={handleSnapshotReady}
                />
              ) : (
                <div
                  style={{ width: pageWidth, height: Math.round(pageWidth * 1.294) }}
                  className="flex flex-col items-center justify-center bg-[#F7F4EE] px-8 text-center dark:bg-[#1B1917]"
                >
                  <p className="font-display text-lg text-stone-500 dark:text-stone-400">
                    End of Book
                  </p>
                  <p className="mt-2 text-xs text-stone-400 dark:text-stone-500">
                    All {pageCount} pages read
                  </p>
                </div>
              )}

              {/* Book Spine Gutter Shadow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-stone-950/16 via-stone-900/5 to-transparent dark:from-black/45"
              />

              {/* Cast Shadow on Right Page during Flip */}
              {flipState && (
                <div
                  aria-hidden="true"
                  style={{
                    opacity:
                      flipState.direction === 'next'
                        ? Math.max(0, (0.65 - p) * 0.65)
                        : Math.max(0, (p - 0.45) * 0.55),
                  }}
                  className="pointer-events-none absolute inset-0 z-30 bg-gradient-to-r from-black/30 via-black/10 to-transparent"
                />
              )}
            </div>
          )}

          {/* Right Page Stack Thickness Indicator */}
          {spreadMode === 'spread' && (spreadPages.right ?? spreadPages.left) < pageCount && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 right-0.5 w-[4px] bg-[repeating-linear-gradient(to_right,#ebe6dc_0px,#ebe6dc_1px,#c8c0b2_1px,#c8c0b2_2px)] dark:bg-[repeating-linear-gradient(to_right,#292524_0px,#292524_1px,#1c1917_1px,#1c1917_2px)]"
            />
          )}

          {/* 3D Animated Slow Turning Leaf Overlay */}
          {flipState && (
            <div
              style={{
                width: pageWidth,
                top: spreadMode === 'spread' ? 4 : 3,
                bottom: spreadMode === 'spread' ? 4 : 3,
                left:
                  spreadMode === 'spread'
                    ? flipState.direction === 'next'
                      ? pageWidth + 7
                      : 6
                    : 4,
                transformOrigin:
                  flipState.direction === 'next' ? 'left center' : 'right center',
                transform: `translateZ(${leafLiftZ}px) rotateY(${leafAngle}deg) skewY(${leafSkewY}deg)`,
                opacity:
                  spreadMode === 'single' && p > 0.72
                    ? Math.max(0, 1 - (p - 0.72) / 0.28)
                    : 1,
                boxShadow: `${
                  flipState.direction === 'next' ? -arcLift * 24 : arcLift * 24
                }px ${arcLift * 18}px ${18 + arcLift * 30}px rgba(18, 16, 14, ${
                  0.18 + arcLift * 0.24
                })`,
              }}
              className="flip-leaf-3d pointer-events-none absolute z-40"
            >
              {/* Front Face of Turning Leaf */}
              <div className="flip-face absolute inset-0 overflow-hidden bg-[#FDFBF7]">
                {flipState.frontImg && (
                  <img
                    src={flipState.frontImg}
                    alt=""
                    className={`h-full w-full object-cover ${
                      isDarkPaper ? 'invert-[0.88] hue-rotate-180 contrast-[0.95]' : ''
                    }`}
                  />
                )}
                {/* Travelling Paper Specular Sheen & Spine Crease */}
                <div
                  style={{
                    opacity: 0.2 + arcLift * 0.48,
                    background:
                      flipState.direction === 'next'
                        ? `linear-gradient(to right, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.26) ${
                            Math.round((1 - p) * 65 + 15)
                          }%, rgba(0,0,0,0.08) 100%)`
                        : `linear-gradient(to left, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.26) ${
                            Math.round((1 - p) * 65 + 15)
                          }%, rgba(0,0,0,0.08) 100%)`,
                  }}
                  className="absolute inset-0"
                />
              </div>

              {/* Back Face of Turning Leaf (Spread Mode) */}
              {spreadMode === 'spread' && (
                <div className="flip-face-back absolute inset-0 overflow-hidden bg-[#FDFBF7]">
                  {flipState.backImg && (
                    <img
                      src={flipState.backImg}
                      alt=""
                      className={`h-full w-full object-cover ${
                        isDarkPaper ? 'invert-[0.88] hue-rotate-180 contrast-[0.95]' : ''
                      }`}
                    />
                  )}
                  <div
                    style={{
                      opacity: 0.15 + arcLift * 0.42,
                      background:
                        flipState.direction === 'next'
                          ? `linear-gradient(to left, rgba(0,0,0,0.2) 0%, rgba(255,255,255,0.22) ${
                              Math.round(p * 65 + 15)
                            }%, rgba(0,0,0,0.06) 100%)`
                          : `linear-gradient(to right, rgba(0,0,0,0.2) 0%, rgba(255,255,255,0.22) ${
                              Math.round(p * 65 + 15)
                            }%, rgba(0,0,0,0.06) 100%)`,
                    }}
                    className="absolute inset-0"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Flip Trigger Button */}
      <button
        type="button"
        aria-label="Next page"
        disabled={!canGoNext}
        onClick={() => triggerFlip('next')}
        className="hidden sm:flex shrink-0 ml-3 h-11 w-11 items-center justify-center rounded-full border border-stone-300/80 bg-[#FBF9F5]/90 text-stone-700 shadow-sm transition-all hover:bg-white hover:scale-105 disabled:opacity-25 disabled:pointer-events-none dark:border-stone-700 dark:bg-stone-800/90 dark:text-stone-200 dark:hover:bg-stone-800"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
};
