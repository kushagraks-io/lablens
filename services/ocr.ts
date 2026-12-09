import type { Worker } from 'tesseract.js';

export async function createLocalOcr(
  progress: (percent: number) => void,
): Promise<Worker> {
  const { createWorker, OEM } = await import('tesseract.js');
  const path = new URL('/engine/ocr/', window.location.origin).href;
  return createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: path + 'worker.min.js',
    corePath: path,
    langPath: path,
    workerBlobURL: false,
    cacheMethod: 'none',
    logger: (message) => {
      if (message.status === 'recognizing text') progress(message.progress);
    },
  });
}
