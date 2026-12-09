import type { Report } from '../types/labs';
import { parseReport } from '../engines/parser';
import { extractPdf } from './pdf-extraction';

export const maxBytes = 20 * 1024 * 1024;

export async function validatePdf(
  file: File,
  progress: (ratio: number) => void,
) {
  if (
    !file.name.toLowerCase().endsWith('.pdf') ||
    (file.type && file.type !== 'application/pdf')
  )
    throw new Error('Choose a PDF file.');
  if (!file.size || file.size > maxBytes)
    throw new Error('PDFs must be between 1 byte and 20 MB.');
  if (!(await file.slice(0, 1024).text()).includes('%PDF-'))
    throw new Error('The file does not have a PDF header.');
  const data = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) => {
      if (event.lengthComputable) progress(event.loaded / event.total);
    };
    reader.onload = () => {
      progress(1);
      resolve(reader.result as ArrayBuffer);
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error('The browser could not read this PDF.'));
    reader.onabort = () => reject(new Error('Reading the PDF was canceled.'));
    reader.readAsArrayBuffer(file);
  });
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return { hash, data };
}

export async function ingest(
  file: File,
  { hash, data }: Awaited<ReturnType<typeof validatePdf>>,
  demo: boolean,
  progress: (ratio: number) => void,
): Promise<Report> {
  const id = crypto.randomUUID();
  let extraction: Awaited<ReturnType<typeof extractPdf>>;
  try {
    extraction = await extractPdf(data, progress);
  } catch (error) {
    return {
      id,
      hash,
      demo,
      file,
      name: file.name,
      lab: '',
      reportDate: '',
      testDate: '',
      patientId: '',
      importedAt: new Date().toISOString(),
      status: 'Failed',
      ocr: false,
      pages: [],
      measurements: [],
      warnings: [
        error instanceof Error
          ? error.message
          : 'PDF extraction could not finish.',
      ],
    };
  }
  const { pages, ocr, warnings } = extraction;
  const parsed = parseReport(pages, id, ocr);
  return {
    ...parsed,
    id,
    hash,
    pages,
    ocr,
    demo,
    warnings: [...parsed.warnings, ...warnings],
    name: file.name,
    file,
    importedAt: new Date().toISOString(),
    status: 'Awaiting review',
  };
}
