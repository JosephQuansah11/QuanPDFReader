import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageTextData } from '../types/reader';

// Point PDF.js to the local worker precached in public/
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export interface LoadedPdfBundle {
  pdfDoc: PDFDocumentProxy;
  pageCount: number;
  pageTexts: PageTextData[];
  detectedTitle?: string;
}

export async function loadPdfFromBytes(bytes: ArrayBuffer): Promise<LoadedPdfBundle> {
  // Clone bytes so PDF.js worker transfer doesn't detach our stored ArrayBuffer
  const copy = bytes.slice(0);
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(copy),
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;

  let detectedTitle: string | undefined;
  try {
    const meta = await pdfDoc.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (info && typeof info.Title === 'string' && info.Title.trim()) {
      detectedTitle = info.Title.trim();
    }
  } catch {
    // Metadata optional
  }

  const pageTexts: PageTextData[] = [];
  for (let i = 1; i <= pageCount; i++) {
    const page = await pdfDoc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    pageTexts.push({
      pageNumber: i,
      text,
      width: viewport.width,
      height: viewport.height,
    });
  }

  return {
    pdfDoc,
    pageCount,
    pageTexts,
    detectedTitle,
  };
}
