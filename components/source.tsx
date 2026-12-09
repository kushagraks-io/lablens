'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { format, intervalLabel } from '../engines/trends';
import { demoPdf } from '../data/demo';
import type { Measurement, Report } from '../types/labs';

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function SourceDialog({
  report,
  initialPage,
  measurement,
  close,
}: {
  report: Report;
  initialPage: number;
  measurement?: Measurement;
  close: () => void;
}) {
  const [page, setPage] = useState(initialPage);
  const [file, setFile] = useState(report.file);
  const [verifying, setVerifying] = useState(!measurement);
  const original = measurement?.source ?? measurement;
  useEffect(() => {
    if (
      !report.file &&
      report.demo &&
      report.id.startsWith('demo-patient-v2-')
    ) {
      let active = true;
      void demoPdf(report)
        .then((pdf) => {
          if (active) setFile(pdf);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }
  }, [report]);
  const [render, setRender] = useState<{
    page: number;
    image?: string;
    error?: boolean;
  }>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    let canceled = false;
    let destroy = async () => {};
    async function draw() {
      if (!file || !verifying) return;
      try {
        const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
        GlobalWorkerOptions.workerSrc = '/engine/pdf.worker.min.mjs';
        if (canceled) return;
        const data = new Uint8Array(await file.arrayBuffer());
        if (canceled) return;
        const task = getDocument({
          data,
          cMapUrl: '/engine/pdf/cmaps/',
          cMapPacked: true,
          standardFontDataUrl: '/engine/pdf/standard_fonts/',
          wasmUrl: '/engine/pdf/wasm/',
        });
        let destroyed = false;
        destroy = async () => {
          if (destroyed) return;
          destroyed = true;
          await task.destroy().catch(() => {});
        };
        const doc = await task.promise;
        const view = await doc.getPage(page);
        const base = view.getViewport({ scale: 1 });
        const viewport = view.getViewport({
          scale: Math.min(1.8, 1600 / Math.max(base.width, base.height)),
        });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await view.render({ viewport, canvas }).promise;
        if (!canceled) setRender({ page, image: canvas.toDataURL() });
      } catch {
        if (!canceled) setRender({ page, error: true });
      } finally {
        await destroy();
      }
    }
    void draw();
    return () => {
      canceled = true;
      void destroy();
    };
  }, [page, file, verifying]);
  return (
    <dialog
      ref={dialog}
      className="source-dialog source-drawer"
      aria-label="Source verification"
      onCancel={close}
    >
      <div className="panel-head">
        <div>
          <h2>Source verification</h2>
          <p>
            {report.name} · Page {page}
          </p>
        </div>
        <button
          className="icon-button"
          onClick={close}
          aria-label="Close source"
        >
          <X />
        </button>
      </div>
      {measurement && original && (
        <div className="source-evidence">
          <dl>
            <div>
              <dt>Collection date</dt>
              <dd>{measurement.date || 'Unavailable'}</dd>
            </div>
            <div>
              <dt>Lab provider</dt>
              <dd>{report.lab || 'Unavailable'}</dd>
            </div>
            <div>
              <dt>Source biomarker</dt>
              <dd>{original.name}</dd>
            </div>
            <div>
              <dt>Source value</dt>
              <dd>
                {original.qualifier}
                {format(original.value)} {original.unit}
              </dd>
            </div>
            <div>
              <dt>Source interval</dt>
              <dd>{intervalLabel(original.range)}</dd>
            </div>
            <div>
              <dt>Source page</dt>
              <dd>
                {report.pages[initialPage - 1] || file
                  ? initialPage
                  : 'Unavailable'}
              </dd>
            </div>
          </dl>
          <h3>Source text</h3>
          <pre>{measurement.raw || 'Exact source snippet unavailable.'}</pre>
          {!verifying && (
            <button
              className="button primary small"
              onClick={() => setVerifying(true)}
            >
              Verify Source
            </button>
          )}
        </div>
      )}
      {verifying && (
        <>
          <div className="toolbar">
            <button
              className="icon-button"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            <span>
              Page {page} of {report.pages.length || 1}
            </span>
            <button
              className="icon-button"
              aria-label="Next page"
              disabled={page >= report.pages.length}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
            {file && (
              <button
                className="button secondary small"
                onClick={() => downloadBlob(file, report.name)}
              >
                <Download size={16} /> Original PDF
              </button>
            )}
          </div>
          <div className="source-document">
            {render?.page === page && render.image ? (
              <img
                src={render.image}
                alt={'Page ' + page + ' of ' + report.name}
              />
            ) : render?.page === page && render.error ? (
              <p>
                Preview unavailable. Download the original PDF to inspect this
                page.
              </p>
            ) : file ? (
              <p>Rendering source page…</p>
            ) : (
              <p>Original document unavailable.</p>
            )}
          </div>
          <details>
            <summary>Extracted source text</summary>
            <pre>
              {report.pages[page - 1] || 'No text was extracted on this page.'}
            </pre>
          </details>
        </>
      )}
    </dialog>
  );
}
