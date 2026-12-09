import { copyFile, cp, mkdir, readdir } from 'node:fs/promises';

const copy = async (source, dest) => {
  await mkdir(dest.substring(0, dest.lastIndexOf('/')), { recursive: true });
  await copyFile(source, dest);
};
await copy(
  'node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
  'public/engine/pdf.worker.min.mjs',
);
for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
  await cp('node_modules/pdfjs-dist/' + dir, 'public/engine/pdf/' + dir, {
    recursive: true,
  });
}
await copy(
  'node_modules/tesseract.js/dist/worker.min.js',
  'public/engine/ocr/worker.min.js',
);
for (const file of await readdir('node_modules/tesseract.js-core')) {
  if (/^tesseract-core.*\.wasm(\.js)?$/.test(file)) {
    await copy(
      'node_modules/tesseract.js-core/' + file,
      'public/engine/ocr/' + file,
    );
  }
}
await copy(
  'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'public/engine/ocr/eng.traineddata.gz',
);
