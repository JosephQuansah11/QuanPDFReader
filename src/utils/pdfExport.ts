import { PDFArray, PDFDocument, PDFName, PDFString, StandardFonts, rgb } from 'pdf-lib';
import {
  HIGHLIGHT_COLORS,
  type AISummaryResult,
  type PageNote,
  type PdfHighlight,
} from '../types/reader';

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function wrapLines(text: string, maxChars: number): string[] {
  const clean = sanitizeWinAnsi(text).replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportAnnotatedPdf(params: {
  pdfBytes: ArrayBuffer;
  fileName: string;
  title: string;
  highlights: PdfHighlight[];
  pageNotes: PageNote[];
  summary?: AISummaryResult;
}): Promise<void> {
  const { pdfBytes, fileName, title, highlights, pageNotes, summary } = params;
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();
  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);

  // 1. Draw vector highlights & native PDF sticky-note annotations onto original pages
  for (const hl of highlights) {
    const page = pages[hl.page - 1];
    if (!page) continue;
    const { width: pW, height: pH } = page.getSize();
    const [r, g, b] = HIGHLIGHT_COLORS[hl.color].pdfRgb;

    for (const rect of hl.rects) {
      const pdfX = rect.x * pW;
      const pdfW = rect.width * pW;
      const pdfH = rect.height * pH;
      const pdfY = pH - (rect.y + rect.height) * pH;

      page.drawRectangle({
        x: pdfX,
        y: pdfY,
        width: pdfW,
        height: pdfH,
        color: rgb(r, g, b),
        opacity: 0.34,
      });
    }

    if (hl.comment && hl.rects[0]) {
      const first = hl.rects[0];
      const noteX = Math.min(pW - 22, Math.max(12, (first.x + first.width) * pW + 4));
      const noteY = Math.min(pH - 22, Math.max(12, pH - first.y * pH - 12));

      const commentText = [
        hl.comment,
        ...(hl.replies || []).map((rep) => `Reply: ${rep.text}`),
      ].join('\n');

      const annotDict = pdfDoc.context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [noteX, noteY, noteX + 16, noteY + 16],
        Contents: PDFString.of(sanitizeWinAnsi(commentText)),
        T: PDFString.of('FolioPress Note'),
        C: [r, g, b],
        Name: 'Comment',
        Open: false,
      });
      const annotRef = pdfDoc.context.register(annotDict);
      const existingAnnots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      if (existingAnnots) {
        existingAnnots.push(annotRef);
      } else {
        page.node.set(PDFName.of('Annots'), pdfDoc.context.obj([annotRef]));
      }
    }
  }

  // 2. Render standalone pinned page notes visually + as PDF /Text annotations
  for (const note of pageNotes) {
    const page = pages[note.page - 1];
    if (!page) continue;
    const { width: pW, height: pH } = page.getSize();
    const pinX = note.x * pW;
    const pinY = pH - note.y * pH;

    page.drawCircle({
      x: pinX,
      y: pinY,
      size: 7,
      color: rgb(0.85, 0.47, 0.02),
      opacity: 0.9,
      borderColor: rgb(1, 1, 1),
      borderWidth: 1.5,
    });

    const annotDict = pdfDoc.context.obj({
      Type: 'Annot',
      Subtype: 'Text',
      Rect: [pinX - 8, pinY - 8, pinX + 8, pinY + 8],
      Contents: PDFString.of(sanitizeWinAnsi(note.text)),
      T: PDFString.of('FolioPress Pin Note'),
      C: [0.85, 0.47, 0.02],
      Name: 'Note',
      Open: false,
    });
    const annotRef = pdfDoc.context.register(annotDict);
    const existingAnnots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (existingAnnots) {
      existingAnnots.push(annotRef);
    } else {
      page.node.set(PDFName.of('Annots'), pdfDoc.context.obj([annotRef]));
    }
  }

  // 3. Append clean Annotations & Summary Appendix if there are any annotations or summary
  if (highlights.length > 0 || pageNotes.length > 0 || summary) {
    const pageW = 612;
    const pageH = 792;
    const margin = 54;
    let appendixPage = pdfDoc.addPage([pageW, pageH]);
    let y = pageH - margin;

    const ensureSpace = (needed: number) => {
      if (y - needed < margin) {
        appendixPage = pdfDoc.addPage([pageW, pageH]);
        y = pageH - margin;
      }
    };

    appendixPage.drawText('ANNOTATIONS & SUMMARY APPENDIX', {
      x: margin,
      y,
      size: 9,
      font: sansBold,
      color: rgb(0.62, 0.32, 0.05),
    });
    y -= 22;

    appendixPage.drawText(sanitizeWinAnsi(title), {
      x: margin,
      y,
      size: 18,
      font: serif,
      color: rgb(0.11, 0.1, 0.09),
    });
    y -= 14;

    appendixPage.drawRectangle({
      x: margin,
      y,
      width: pageW - margin * 2,
      height: 0.75,
      color: rgb(0.82, 0.79, 0.74),
    });
    y -= 24;

    if (summary) {
      ensureSpace(90);
      appendixPage.drawText('AI DOCUMENT SUMMARY', {
        x: margin,
        y,
        size: 9.5,
        font: sansBold,
        color: rgb(0.32, 0.29, 0.27),
      });
      y -= 16;

      for (const line of wrapLines(summary.headline, 78)) {
        ensureSpace(16);
        appendixPage.drawText(line, {
          x: margin,
          y,
          size: 11.5,
          font: sansBold,
          color: rgb(0.12, 0.11, 0.1),
        });
        y -= 15;
      }
      y -= 4;

      for (const line of wrapLines(summary.executiveSummary, 84)) {
        ensureSpace(15);
        appendixPage.drawText(line, {
          x: margin,
          y,
          size: 10.5,
          font: serif,
          color: rgb(0.22, 0.2, 0.18),
        });
        y -= 14;
      }
      y -= 10;

      if (summary.keyPoints.length > 0) {
        ensureSpace(24);
        appendixPage.drawText('Key Takeaways:', {
          x: margin,
          y,
          size: 9.5,
          font: sansBold,
          color: rgb(0.32, 0.29, 0.27),
        });
        y -= 14;
        for (const kp of summary.keyPoints) {
          const kpLines = wrapLines(`- [p.${kp.page}] ${kp.point}`, 82);
          for (const l of kpLines) {
            ensureSpace(14);
            appendixPage.drawText(l, {
              x: margin + 6,
              y,
              size: 10,
              font: serif,
              color: rgb(0.2, 0.18, 0.17),
            });
            y -= 13;
          }
          y -= 3;
        }
      }

      if (summary.studyGuide) {
        y -= 8;
        ensureSpace(32);
        appendixPage.drawText('STUDY GUIDE & KEY CONCEPTS', {
          x: margin,
          y,
          size: 9.5,
          font: sansBold,
          color: rgb(0.32, 0.29, 0.27),
        });
        y -= 15;
        for (const kc of summary.studyGuide.keyConcepts) {
          const cLines = wrapLines(`${kc.term} (p.${kc.page}): ${kc.definition}`, 82);
          for (const l of cLines) {
            ensureSpace(14);
            appendixPage.drawText(l, {
              x: margin + 6,
              y,
              size: 10,
              font: serif,
              color: rgb(0.2, 0.18, 0.17),
            });
            y -= 13;
          }
          y -= 3;
        }
      }
      y -= 14;
    }

    if (highlights.length > 0) {
      ensureSpace(32);
      appendixPage.drawText(`HIGHLIGHTS & MARGIN COMMENTS (${highlights.length})`, {
        x: margin,
        y,
        size: 9.5,
        font: sansBold,
        color: rgb(0.32, 0.29, 0.27),
      });
      y -= 18;

      const sortedHighlights = [...highlights].sort((a, b) => a.page - b.page);
      for (const hl of sortedHighlights) {
        ensureSpace(44);
        const [r, g, b] = HIGHLIGHT_COLORS[hl.color].pdfRgb;
        appendixPage.drawRectangle({
          x: margin,
          y: y - 2,
          width: 6,
          height: 10,
          color: rgb(r, g, b),
        });
        appendixPage.drawText(
          `Page ${hl.page}  |  ${HIGHLIGHT_COLORS[hl.color].label}`,
          {
            x: margin + 12,
            y,
            size: 8.5,
            font: sansBold,
            color: rgb(0.45, 0.42, 0.39),
          }
        );
        y -= 14;

        for (const qLine of wrapLines(`"${hl.text}"`, 82)) {
          ensureSpace(14);
          appendixPage.drawText(qLine, {
            x: margin + 12,
            y,
            size: 10.5,
            font: serif,
            color: rgb(0.14, 0.13, 0.12),
          });
          y -= 14;
        }

        if (hl.comment) {
          for (const cLine of wrapLines(`Note: ${hl.comment}`, 80)) {
            ensureSpace(13);
            appendixPage.drawText(cLine, {
              x: margin + 16,
              y,
              size: 9.5,
              font: sans,
              color: rgb(0.35, 0.32, 0.29),
            });
            y -= 13;
          }
        }

        for (const rep of hl.replies || []) {
          for (const rLine of wrapLines(`Reply: ${rep.text}`, 78)) {
            ensureSpace(13);
            appendixPage.drawText(rLine, {
              x: margin + 20,
              y,
              size: 9,
              font: sans,
              color: rgb(0.42, 0.39, 0.36),
            });
            y -= 12;
          }
        }
        y -= 10;
      }
    }

    if (pageNotes.length > 0) {
      ensureSpace(32);
      appendixPage.drawText(`PINNED PAGE NOTES (${pageNotes.length})`, {
        x: margin,
        y,
        size: 9.5,
        font: sansBold,
        color: rgb(0.32, 0.29, 0.27),
      });
      y -= 16;

      const sortedNotes = [...pageNotes].sort((a, b) => a.page - b.page);
      for (const note of sortedNotes) {
        ensureSpace(26);
        appendixPage.drawText(`Page ${note.page}:`, {
          x: margin,
          y,
          size: 8.5,
          font: sansBold,
          color: rgb(0.45, 0.42, 0.39),
        });
        y -= 13;
        for (const nLine of wrapLines(note.text, 82)) {
          ensureSpace(13);
          appendixPage.drawText(nLine, {
            x: margin + 12,
            y,
            size: 10,
            font: serif,
            color: rgb(0.18, 0.16, 0.15),
          });
          y -= 13;
        }
        y -= 8;
      }
    }
  }

  const outBytes = await pdfDoc.save();
  const baseName = fileName.replace(/\.pdf$/i, '');
  const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
  triggerDownload(blob, `${baseName}-annotated.pdf`);
}

export function exportAnnotationsMarkdown(params: {
  title: string;
  fileName: string;
  highlights: PdfHighlight[];
  pageNotes: PageNote[];
  summary?: AISummaryResult;
  studyScratchpad?: string;
  studyQuestions?: Array<{
    question: string;
    userJotDown: string;
    highlightedAnswerText?: string;
    highlightedAnswerPage?: number;
  }>;
}): void {
  const {
    title,
    fileName,
    highlights,
    pageNotes,
    summary,
    studyScratchpad,
    studyQuestions,
  } = params;
  const lines: string[] = [
    `# ${title}`,
    ``,
    `Exported from FolioPress`,
    ``,
  ];

  if (summary) {
    lines.push(`## AI Executive Summary`, ``, `**${summary.headline}**`, ``, summary.executiveSummary, ``);
    if (summary.keyPoints.length > 0) {
      lines.push(`### Key Takeaways`, ``);
      for (const kp of summary.keyPoints) {
        lines.push(`- **Page ${kp.page} (${kp.theme}):** ${kp.point}`);
      }
      lines.push(``);
    }
    if (summary.studyGuide) {
      lines.push(`## Study Guide`, ``, `### Learning Objectives`, ``);
      for (const obj of summary.studyGuide.learningObjectives) {
        lines.push(`- ${obj}`);
      }
      lines.push(``, `### Key Concepts & Glossary`, ``);
      for (const kc of summary.studyGuide.keyConcepts) {
        lines.push(`- **${kc.term}** (Page ${kc.page}): ${kc.definition}`);
      }
      lines.push(``, `### Study Roadmap`, ``);
      summary.studyGuide.studyRoadmap.forEach((step, idx) => {
        lines.push(`${idx + 1}. **${step.stepTitle}** (${step.pages}) — ${step.focus}`);
      });
      if (summary.studyGuide.memoryTip) {
        lines.push(``, `**Recall Tip:** ${summary.studyGuide.memoryTip}`);
      }
      lines.push(``);
    }
  }

  if (studyScratchpad?.trim()) {
    lines.push(`## My Understanding Notes`, ``, studyScratchpad.trim(), ``);
  }

  if (studyQuestions && studyQuestions.some((q) => q.userJotDown.trim() || q.highlightedAnswerText)) {
    lines.push(`## Study Check Reflections`, ``);
    for (const q of studyQuestions) {
      if (!q.userJotDown.trim() && !q.highlightedAnswerText) continue;
      lines.push(`### ${q.question}`);
      if (q.highlightedAnswerText) {
        lines.push(`> Highlighted (p.${q.highlightedAnswerPage ?? '?'}): ${q.highlightedAnswerText}`);
      }
      if (q.userJotDown.trim()) {
        lines.push(``, `**My Notes:** ${q.userJotDown.trim()}`);
      }
      lines.push(``);
    }
  }

  if (highlights.length > 0) {
    lines.push(`## Highlights & Margin Comments`, ``);
    const sorted = [...highlights].sort((a, b) => a.page - b.page);
    for (const hl of sorted) {
      lines.push(`### Page ${hl.page} · ${HIGHLIGHT_COLORS[hl.color].label}`);
      lines.push(`> ${hl.text}`);
      if (hl.comment) {
        lines.push(``, `**Comment:** ${hl.comment}`);
      }
      for (const rep of hl.replies || []) {
        lines.push(`- **Reply:** ${rep.text}`);
      }
      lines.push(``);
    }
  }

  if (pageNotes.length > 0) {
    lines.push(`## Pinned Page Notes`, ``);
    const sorted = [...pageNotes].sort((a, b) => a.page - b.page);
    for (const note of sorted) {
      lines.push(`- **Page ${note.page}:** ${note.text}`);
    }
    lines.push(``);
  }

  const baseName = fileName.replace(/\.pdf$/i, '');
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${baseName}-notes.md`);
}
