import type { Worker } from 'tesseract.js';
import { createLocalOcr } from './ocr';

type TextItem = { str: string; transform: number[] };
function recoverLines(items: TextItem[]) {
  const sorted = [...items]
    .filter((item) => item.str.trim())
    .sort((a, b) => b.transform[5] - a.transform[5]);
  const lines: TextItem[][] = [];
  for (const item of sorted) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0].transform[5] - item.transform[5]) <= 3)
      line.push(item);
    else lines.push([item]);
  }
  return lines
    .map((line) =>
      line
        .sort((a, b) => a.transform[4] - b.transform[4])
        .map((item) => item.str.trim())
        .join(' '),
    )
    .join('\n');
}

export async function extractPdf(
  data: ArrayBuffer,
  progress: (percent: number) => void,
) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  GlobalWorkerOptions.workerSrc = '/engine/pdf.worker.min.mjs';
  const task = getDocument({
    data: new Uint8Array(data),
    cMapUrl: '/engine/pdf/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/engine/pdf/standard_fonts/',
    wasmUrl: '/engine/pdf/wasm/',
  });
  let worker: Worker | undefined;
  let ocrProgress = (_ratio: number) => {};
  try {
    const doc = await task.promise;
    if (doc.numPages > 30)
      throw new Error('This PDF exceeds the 30-page limit.');
    const pages: string[] = [];
    const warnings: string[] = [];
    let usedOcr = false;
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      const items = (await page.getTextContent()).items.filter(
        (item): item is Extract<typeof item, { str: string }> => 'str' in item,
      );
      let text = recoverLines(items);
      if (text.replace(/\s/g, '').length < 55) {
        const viewport = page.getViewport({ scale: 1 });
        const scaled = page.getViewport({
          scale: Math.min(
            2.7,
            2200 / Math.max(viewport.width, viewport.height),
          ),
        });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(scaled.width);
        canvas.height = Math.ceil(scaled.height);
        try {
          await page.render({ canvas, viewport: scaled }).promise;
          ocrProgress = (ratio) =>
            progress((pageNumber - 1 + ratio) / doc.numPages);
          // Keep a single recognition worker and route its progress to the active page.
          if (!worker)
            worker = await createLocalOcr((ratio) => ocrProgress(ratio));
          const imageText = (await worker.recognize(canvas)).data.text.trim();
          if (imageText.length > text.length) text = imageText;
          usedOcr = true;
        } catch {
          warnings.push(
            'Page ' +
              pageNumber +
              ': OCR did not complete. View the source and enter missing results manually.',
          );
        } finally {
          canvas.width = canvas.height = 0;
        }
      }
      pages.push(text);
      page.cleanup();
      progress(pageNumber / doc.numPages);
    }
    return { pages, ocr: usedOcr, warnings };
  } finally {
    await Promise.allSettled([worker?.terminate(), task.destroy()]);
  }
}
