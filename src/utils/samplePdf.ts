import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

interface ChapterSpec {
  kicker: string;
  heading: string;
  paragraphs: string[];
  calloutTitle: string;
  calloutBody: string;
}

const SAMPLE_CHAPTERS: ChapterSpec[] = [
  {
    kicker: 'SECTION 01  /  SPATIAL COGNITION',
    heading: 'Why Spatial Pages Anchor Human Memory',
    paragraphs: [
      'When readers engage with a physical codex or paginated folio, comprehension relies on more than sequential decoding of sentences. Cognitive psychologists refer to this as spatial memory mapping: the brain remembers not only what an argument stated, but roughly where on the left or right leaf it appeared.',
      'Continuous vertical scrolling strips away those spatial landmarks. Every paragraph slides past the same viewport coordinates, leaving readers unable to recall whether an important definition occurred near the opening thesis or deep in the methodology.',
      'Paginated reading interfaces restore fixed planar geometry. By pairing left-to-right spread balance with tactile page transitions, digital documents regain the quiet permanence of printed books while unlocking instant search, fluid annotation, and contextual inquiry.',
    ],
    calloutTitle: 'Key Research Finding',
    calloutBody:
      'Controlled comprehension studies demonstrate a 19% improvement in structural recall when readers navigate fixed page spreads rather than infinite scroll streams.',
  },
  {
    kicker: 'SECTION 02  /  ACTIVE MARGINALIA',
    heading: 'Highlighting as Synthesis, Not Decoration',
    paragraphs: [
      'Passive highlighting often turns entire paragraphs neon without deepening understanding. Effective marginalia works differently: it pairs brief, selective phrase captures with short margin notes that translate an author claim into the reader own mental model.',
      'Color coding serves a structural purpose when constrained to a purposeful palette. Warm amber marks core claims and definitions; sage identifies supporting empirical evidence; lapis sky flags open questions; terracotta rose marks counterarguments worth revisiting.',
      'Exporting those layered annotations back into portable archival formats ensures that intellectual labor remains durable across devices, teams, and future research cycles.',
    ],
    calloutTitle: 'Annotation Discipline',
    calloutBody:
      'Attach a one-sentence margin comment to every highlight whenever possible. Even ten words of personal synthesis doubles long-term retention after fourteen days.',
  },
  {
    kicker: 'SECTION 03  /  CONTEXTUAL INQUIRY',
    heading: 'Interrogating Long Documents Without Losing Flow',
    paragraphs: [
      'In dense technical briefs, legal contracts, or academic papers, readers frequently encounter unfamiliar terminology or cross-referenced clauses. Jumping out to separate search tabs fractures attention and breaks reading cadence.',
      'A grounded contextual assistant solves this by answering questions strictly within the boundaries of the loaded manuscript. Every extracted key point points back to its exact source page, letting the reader verify claims directly inside the folio.',
      'Rather than replacing close reading, rapid executive summaries and targeted key-point queries act as scaffolding, helping readers orient before diving into primary evidence.',
    ],
    calloutTitle: 'Grounded Verification',
    calloutBody:
      'Reliable document intelligence always links synthesized insights back to verifiable page citations and verbatim excerpts rather than ungrounded paraphrases.',
  },
  {
    kicker: 'SECTION 04  /  CROSS-DEVICE CRAFT',
    heading: 'Designing One Folio for Desk, Tablet, and Pocket',
    paragraphs: [
      'Modern reading rarely stays confined to a single posture. A monograph begins on a wide desktop monitor during morning analysis, continues on a tablet held horizontally on a sofa, and concludes on a smartphone during an evening commute.',
      'Responsive typography and adaptive spreads keep each posture natural. Wide displays present an open two-page book spread with a central binding gutter; narrower screens transition seamlessly into a single-leaf folio with thumb-friendly navigation.',
      'Offline-first caching guarantees that annotated documents remain legible and interactive even in transit tunnels, aircraft cabins, or low-connectivity studios.',
    ],
    calloutTitle: 'Ergonomic Rule',
    calloutBody:
      'Touch targets on mobile reading tools should maintain at least 44 pixels of clear hit area while keeping navigation bars under 15 percent of screen height.',
  },
  {
    kicker: 'SECTION 05  /  ARCHIVAL PORTABILITY',
    heading: 'Open Standards for Long-Term Knowledge',
    paragraphs: [
      'Proprietary cloud lock-in turns personal reading notes into stranded assets. Annotations trapped inside closed web viewers lose value the moment a team switches platforms or archives a project.',
      'By embedding translucent vector highlights, sticky-note annotations, and structured summary appendices directly inside standard PDF files alongside clean Markdown digests, readers keep full ownership of their work.',
      'Whether shared with colleagues for peer review or filed in a personal reference vault, a well-annotated PDF remains readable decades from now.',
    ],
    calloutTitle: 'Portable Deliverables',
    calloutBody:
      'Every annotated document exported from this studio preserves original typography while embedding vector highlights and a consolidated comment appendix.',
  },
];

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function createSampleEditorialPdf(): Promise<{
  bytes: ArrayBuffer;
  title: string;
  fileName: string;
}> {
  const pdfDoc = await PDFDocument.create();
  const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const sans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 64;

  // Cover Page (Page 1)
  const cover = pdfDoc.addPage([pageWidth, pageHeight]);
  cover.drawRectangle({
    x: 0,
    y: 0,
    width: pageWidth,
    height: pageHeight,
    color: rgb(0.985, 0.976, 0.957),
  });
  cover.drawRectangle({
    x: margin,
    y: pageHeight - 96,
    width: pageWidth - margin * 2,
    height: 1,
    color: rgb(0.82, 0.78, 0.72),
  });

  cover.drawText('FOLIOPRESS MONOGRAPH  /  EDITION 2026', {
    x: margin,
    y: pageHeight - 80,
    size: 9.5,
    font: sansBold,
    color: rgb(0.47, 0.44, 0.41),
  });

  const titleLines = ['The Architecture', 'of Deep Reading'];
  let titleY = pageHeight - 210;
  for (const line of titleLines) {
    cover.drawText(line, {
      x: margin,
      y: titleY,
      size: 40,
      font: serifBold,
      color: rgb(0.11, 0.1, 0.09),
    });
    titleY -= 48;
  }

  cover.drawText(
    'Spatial pagination, active marginalia, and contextual synthesis for digital print.',
    {
      x: margin,
      y: titleY - 14,
      size: 13.5,
      font: serif,
      color: rgb(0.34, 0.31, 0.29),
    }
  );

  cover.drawRectangle({
    x: margin,
    y: 250,
    width: pageWidth - margin * 2,
    height: 150,
    color: rgb(0.95, 0.93, 0.89),
    borderColor: rgb(0.83, 0.79, 0.73),
    borderWidth: 1,
  });

  cover.drawText('INTERACTIVE SPECIMEN GUIDE', {
    x: margin + 22,
    y: 368,
    size: 9.5,
    font: sansBold,
    color: rgb(0.68, 0.34, 0.06),
  });

  const introLines = wrapText(
    'Select any sentence in this sample PDF to highlight in color, attach margin comments, ask Gemini for a grounded key point, generate an executive summary, or export an annotated PDF copy. Flip pages using the arrows, swipe gestures, or drop your own PDF anywhere.',
    66
  );
  let introY = 340;
  for (const line of introLines) {
    cover.drawText(line, {
      x: margin + 22,
      y: introY,
      size: 11.5,
      font: serif,
      color: rgb(0.2, 0.18, 0.17),
    });
    introY -= 18;
  }

  cover.drawText('Page 1 of 6', {
    x: pageWidth - margin - 58,
    y: 44,
    size: 9,
    font: sans,
    color: rgb(0.52, 0.49, 0.46),
  });

  // Content Pages (Pages 2 - 6)
  SAMPLE_CHAPTERS.forEach((chapter, index) => {
    const pageNum = index + 2;
    const page = pdfDoc.addPage([pageWidth, pageHeight]);

    page.drawRectangle({
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
      color: rgb(0.992, 0.988, 0.978),
    });

    page.drawText(chapter.kicker, {
      x: margin,
      y: pageHeight - 66,
      size: 9,
      font: sansBold,
      color: rgb(0.68, 0.34, 0.06),
    });

    page.drawRectangle({
      x: margin,
      y: pageHeight - 78,
      width: pageWidth - margin * 2,
      height: 0.75,
      color: rgb(0.86, 0.83, 0.78),
    });

    const headLines = wrapText(chapter.heading, 38);
    let y = pageHeight - 122;
    for (const hLine of headLines) {
      page.drawText(hLine, {
        x: margin,
        y,
        size: 24,
        font: serifBold,
        color: rgb(0.11, 0.1, 0.09),
      });
      y -= 30;
    }

    y -= 14;
    for (const para of chapter.paragraphs) {
      const pLines = wrapText(para, 66);
      for (const pLine of pLines) {
        page.drawText(pLine, {
          x: margin,
          y,
          size: 13,
          font: serif,
          color: rgb(0.08, 0.08, 0.07),
        });
        y -= 20.5;
      }
      y -= 13;
    }

    // Callout Box near bottom
    const boxTop = 198;
    page.drawRectangle({
      x: margin,
      y: 88,
      width: pageWidth - margin * 2,
      height: boxTop - 88,
      color: rgb(0.96, 0.94, 0.9),
      borderColor: rgb(0.84, 0.8, 0.74),
      borderWidth: 1,
    });

    page.drawText(chapter.calloutTitle.toUpperCase(), {
      x: margin + 18,
      y: boxTop - 26,
      size: 9.5,
      font: sansBold,
      color: rgb(0.36, 0.33, 0.3),
    });

    const calloutLines = wrapText(chapter.calloutBody, 64);
    let cy = boxTop - 48;
    for (const cLine of calloutLines) {
      page.drawText(cLine, {
        x: margin + 18,
        y: cy,
        size: 11.5,
        font: serif,
        color: rgb(0.09, 0.09, 0.08),
      });
      cy -= 17.5;
    }

    page.drawText(`Page ${pageNum} of 6`, {
      x: pageWidth - margin - 58,
      y: 44,
      size: 9,
      font: sans,
      color: rgb(0.52, 0.49, 0.46),
    });
  });

  const uint8 = await pdfDoc.save();
  const buffer = uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength) as ArrayBuffer;

  return {
    bytes: buffer,
    title: 'The Architecture of Deep Reading',
    fileName: 'architecture-of-deep-reading.pdf',
  };
}
