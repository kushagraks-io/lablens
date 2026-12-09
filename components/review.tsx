'use client';
import { useState } from 'react';
import { Check, FileText, Plus, X } from 'lucide-react';
import { AiReview } from './ai-review';
import { z } from 'zod';
import { normalize } from '../engines/normalization';
import { validDate } from '../engines/parser';
import { format, intervalLabel } from '../engines/trends';
import type { Measurement, Report } from '../types/labs';

const rowSchema = z.object({
  name: z.string().trim().min(1),
  value: z.number().finite().nullable(),
  unit: z.string(),
  date: z.string().refine((value) => !value || validDate(value)),
  page: z.number().int().min(1),
});
const num = (value: string) => (value.trim() === '' ? null : Number(value));
export function Review({
  report,
  save,
  source,
  close,
}: {
  report: Report;
  save: (report: Report) => Promise<void>;
  source: (report: Report, page: number) => void;
  close: () => void;
}) {
  const [rows, setRows] = useState(() => structuredClone(report.measurements));
  const [lab, setLab] = useState(report.lab);
  const [patientId, setPatient] = useState(report.patientId);
  const [reportedAt, setReportedAt] = useState(report.reportDate);
  const [date, setDate] = useState(report.testDate);
  const [confirmed, confirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  function patch(id: string, changes: Partial<Measurement>) {
    confirm(false);
    setRows((list) =>
      list.map((row) => (row.id === id ? { ...row, ...changes } : row)),
    );
  }
  async function submit(verify: boolean) {
    if (verify && (!confirmed || !rows.length)) return;
    if (
      rows.some(
        (row) =>
          !rowSchema.safeParse(row).success ||
          row.page > report.pages.length ||
          (row.range?.low !== undefined &&
            row.range.high !== undefined &&
            row.range.low > row.range.high),
      )
    ) {
      setError(
        'Each row needs a name, valid source page and a correctly ordered interval.',
      );
      return;
    }
    const changed =
      JSON.stringify(rows) !== JSON.stringify(report.measurements) ||
      lab !== report.lab ||
      patientId !== report.patientId ||
      reportedAt !== report.reportDate ||
      date !== report.testDate;
    setBusy(true);
    setError('');
    try {
      await save({
        ...report,
        lab,
        patientId,
        reportDate: reportedAt,
        testDate: date,
        measurements: rows,
        status: verify ? 'Verified' : 'Awaiting review',
        verifiedAt: verify ? new Date().toISOString() : undefined,
        correctedAt: changed ? new Date().toISOString() : report.correctedAt,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The review could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel review">
      <div className="panel-head">
        <div>
          <h2>Review measurements</h2>
          <p>
            {report.name}
            {report.demo ? ' · Fictional data' : ''}
          </p>
        </div>
        <button
          className="icon-button"
          onClick={close}
          aria-label="Close review"
        >
          <X />
        </button>
      </div>
      {!!report.warnings.length && (
        <div className="notice amber">
          {report.warnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      )}
      <div className="form-grid">
        <label>
          Laboratory
          <input
            value={lab}
            onChange={(e) => {
              setLab(e.target.value);
              confirm(false);
            }}
          />
        </label>
        <label>
          Patient identifier
          <input
            value={patientId}
            onChange={(e) => {
              setPatient(e.target.value);
              confirm(false);
            }}
          />
        </label>
        <label>
          Report date
          <input
            type="date"
            value={reportedAt}
            onChange={(e) => {
              setReportedAt(e.target.value);
              confirm(false);
            }}
          />
        </label>
        <label>
          Test date
          <input
            type="date"
            value={date}
            onChange={(e) => {
              const next = e.target.value;
              setRows(
                rows.map((row) =>
                  row.date === date || !row.date ? { ...row, date: next } : row,
                ),
              );
              setDate(next);
              confirm(false);
            }}
          />
        </label>
      </div>
      <AiReview
        report={report}
        append={(suggestions) => {
          if (!suggestions.length) return;
          setRows((current) => [
            ...current,
            ...suggestions.filter(
              (suggestion) =>
                !current.some(
                  (row) =>
                    row.page === suggestion.page &&
                    row.raw.trim() === suggestion.raw.trim(),
                ),
            ),
          ]);
          confirm(false);
        }}
      />
      <div className="review-rows">
        {rows.map((row, i) => {
          const normalized = normalize(row);
          return (
            <div className="review-row" key={row.id}>
              <div className="review-row-top">
                <strong>Result {i + 1}</strong>
                <small>
                  {Math.round(row.confidence * 100)}% extraction score
                </small>
                <button
                  className="link-button"
                  onClick={() => source(report, row.page)}
                >
                  <FileText size={15} /> Page {row.page}
                </button>
                <button
                  className="icon-button"
                  onClick={() => {
                    setRows(rows.filter((item) => item.id !== row.id));
                    confirm(false);
                  }}
                  aria-label={'Remove result ' + (i + 1)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="form-grid row-fields">
                <label>
                  Biomarker
                  <input
                    value={row.name}
                    onChange={(e) => patch(row.id, { name: e.target.value })}
                  />
                </label>
                <label>
                  Result
                  <input
                    type="number"
                    step="any"
                    value={row.value ?? ''}
                    onChange={(e) =>
                      patch(row.id, { value: num(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Unit
                  <input
                    value={row.unit}
                    onChange={(e) => patch(row.id, { unit: e.target.value })}
                  />
                </label>
                <label>
                  Test date
                  <input
                    type="date"
                    value={row.date}
                    onChange={(e) => patch(row.id, { date: e.target.value })}
                  />
                </label>
                <label>
                  Lower bound
                  <input
                    type="number"
                    step="any"
                    value={row.range?.low ?? ''}
                    onChange={(e) =>
                      patch(row.id, {
                        range: {
                          ...row.range,
                          low: num(e.target.value) ?? undefined,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  Upper bound
                  <input
                    type="number"
                    step="any"
                    value={row.range?.high ?? ''}
                    onChange={(e) =>
                      patch(row.id, {
                        range: {
                          ...row.range,
                          high: num(e.target.value) ?? undefined,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  Result qualifier
                  <select
                    value={row.qualifier ?? ''}
                    onChange={(e) =>
                      patch(row.id, { qualifier: e.target.value || undefined })
                    }
                  >
                    {['', '<', '≤', '>', '≥'].map((q) => (
                      <option key={q} value={q}>
                        {q || 'Exact / unspecified'}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Source flag
                  <input
                    value={row.indicator ?? ''}
                    onChange={(e) =>
                      patch(row.id, { indicator: e.target.value })
                    }
                  />
                </label>
                <label>
                  Source page
                  <input
                    type="number"
                    min={1}
                    max={report.pages.length}
                    value={row.page}
                    onChange={(e) =>
                      patch(row.id, { page: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Range bounds
                  <select
                    value={
                      row.range?.lowExclusive
                        ? row.range.highExclusive
                          ? 'both'
                          : 'lower'
                        : row.range?.highExclusive
                          ? 'upper'
                          : ''
                    }
                    onChange={(e) =>
                      patch(row.id, {
                        range: {
                          ...row.range,
                          lowExclusive: ['both', 'lower'].includes(
                            e.target.value,
                          ),
                          highExclusive: ['both', 'upper'].includes(
                            e.target.value,
                          ),
                        },
                      })
                    }
                  >
                    <option value="">Inclusive</option>
                    <option value="lower">Exclusive lower</option>
                    <option value="upper">Exclusive upper</option>
                    <option value="both">Both exclusive</option>
                  </select>
                </label>
              </div>
              <p className="source-line">
                {row.raw || 'Entered manually from the source report.'}
              </p>
              <p className="subtle">
                {normalized.value !== null
                  ? 'Comparable scale · ' +
                    format(normalized.value) +
                    ' ' +
                    normalized.unit +
                    ' · interval ' +
                    intervalLabel(normalized.range)
                  : normalized.reason}
              </p>
            </div>
          );
        })}
      </div>
      <button
        className="button secondary small"
        onClick={() => {
          setRows([
            ...rows,
            {
              id: crypto.randomUUID(),
              name: '',
              value: null,
              unit: '',
              date,
              page: 1,
              raw: '',
              confidence: 0,
            },
          ]);
          confirm(false);
        }}
      >
        <Plus size={16} /> Add measurement
      </button>
      <div className="review-footer">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => confirm(e.target.checked)}
          />{' '}
          I checked these entries against the source. I am only combining
          reports for the same person. Unknown values or dates can remain blank.
        </label>
        {error && (
          <div className="notice amber" role="alert">
            {error}
          </div>
        )}
        <div className="toolbar">
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => void submit(false)}
          >
            Save for later
          </button>
          <button
            className="button primary"
            disabled={!confirmed || !rows.length || busy}
            onClick={() => void submit(true)}
          >
            <Check size={17} /> Verify report
          </button>
        </div>
      </div>
    </section>
  );
}
