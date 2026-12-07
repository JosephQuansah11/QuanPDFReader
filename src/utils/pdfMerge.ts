import { PDFDocument } from 'pdf-lib';
import type { BookChapter } from '../types/reader';

export interface MergedBookBundle {
  bytes: ArrayBuffer;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  chapters: BookChapter[];
}

function cleanFileTitle(name: string): string {
  return name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'Untitled Chapter';
}

export async function mergePdfFilesIntoBook(
  files: File[],
  customTitle?: string
): Promise<MergedBookBundle> {
  if (files.length === 0) {
    throw new Error('Select at least one PDF file.');
  }

  // Single PDF fast path
  if (files.length === 1) {
    const file = files[0];
    const buffer = await file.arrayBuffer();
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const count = doc.getPageCount();
    const title = customTitle?.trim() || cleanFileTitle(file.name);
    return {
      bytes: buffer,
      title,
      fileName: file.name,
      fileSize: buffer.byteLength,
      pageCount: count,
      chapters: [
        {
          id: crypto.randomUUID(),
          title,
          fileName: file.name,
          startPage: 1,
          endPage: count,
        },
      ],
    };
  }

  // Multi-PDF Book Merge
  const mergedPdf = await PDFDocument.create();
  const chapters: BookChapter[] = [];
  let cursorPage = 1;

  for (const file of files) {
    const bytes = await file.arrayBuffer();
    const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const indices = srcDoc.getPageIndices();
    const copiedPages = await mergedPdf.copyPages(srcDoc, indices);

    for (const p of copiedPages) {
      mergedPdf.addPage(p);
    }

    const startPage = cursorPage;
    const endPage = cursorPage + copiedPages.length - 1;
    chapters.push({
      id: crypto.randomUUID(),
      title: cleanFileTitle(file.name),
      fileName: file.name,
      startPage,
      endPage,
    });
    cursorPage = endPage + 1;
  }

  const outUint8 = await mergedPdf.save();
  const outBuffer = outUint8.buffer.slice(
    outUint8.byteOffset,
    outUint8.byteOffset + outUint8.byteLength
  ) as ArrayBuffer;

  const bookTitle =
    customTitle?.trim() ||
    `${cleanFileTitle(files[0].name)} (+${files.length - 1} more)`;

  return {
    bytes: outBuffer,
    title: bookTitle,
    fileName: `${bookTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
    fileSize: outBuffer.byteLength,
    pageCount: mergedPdf.getPageCount(),
    chapters,
  };
}

export async function appendPdfsToBook(
  existingBytes: ArrayBuffer,
  existingTitle: string,
  existingChapters: BookChapter[] | undefined,
  files: File[]
): Promise<MergedBookBundle> {
  const mergedPdf = await PDFDocument.load(existingBytes, { ignoreEncryption: true });
  const initialCount = mergedPdf.getPageCount();

  const chapters: BookChapter[] =
    existingChapters && existingChapters.length > 0
      ? [...existingChapters]
      : [
          {
            id: crypto.randomUUID(),
            title: existingTitle,
            fileName: `${existingTitle}.pdf`,
            startPage: 1,
            endPage: initialCount,
          },
        ];

  let cursorPage = initialCount + 1;

  for (const file of files) {
    const bytes = await file.arrayBuffer();
    const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const indices = srcDoc.getPageIndices();
    const copiedPages = await mergedPdf.copyPages(srcDoc, indices);

    for (const p of copiedPages) {
      mergedPdf.addPage(p);
    }

    const startPage = cursorPage;
    const endPage = cursorPage + copiedPages.length - 1;
    chapters.push({
      id: crypto.randomUUID(),
      title: cleanFileTitle(file.name),
      fileName: file.name,
      startPage,
      endPage,
    });
    cursorPage = endPage + 1;
  }

  const outUint8 = await mergedPdf.save();
  const outBuffer = outUint8.buffer.slice(
    outUint8.byteOffset,
    outUint8.byteOffset + outUint8.byteLength
  ) as ArrayBuffer;

  return {
    bytes: outBuffer,
    title: existingTitle,
    fileName: `${existingTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
    fileSize: outBuffer.byteLength,
    pageCount: mergedPdf.getPageCount(),
    chapters,
  };
}
