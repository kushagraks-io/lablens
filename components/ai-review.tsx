'use client';

import { useState } from 'react';
import { ScanLine } from 'lucide-react';
import { aiRequest, aiResult } from '../services/ai-schema.mjs';
import { redact } from '../engines/parser';
import type { Measurement, Report } from '../types/labs';

export function AiReview({
  report,
  append,
}: {
  report: Report;
  append: (rows: Measurement[]) => void;
}) {
  const [pages, setPages] = useState(() => report.pages.map(redact));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (report.demo) return null;
  async function extract() {
    if (!consent || busy) return;
    setBusy(true);
    setConsent(false);
    setMessage('');
    try {
      const body = aiRequest.parse({
        pages: pages
          .map((text, index) => ({ page: index + 1, text }))
          .filter((page) => page.text.trim()),
      });
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if ([404, 405].includes(response.status))
        throw new Error(
          'Gemini is unavailable in this preview. Continue with local extraction or enable the optional server.',
        );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Extraction failed.');
      const parsed = aiResult.parse(result);
      const rows: Measurement[] = [];
      for (const item of parsed.measurements) {
        const raw = report.pages[item.page - 1]
          ?.split(/\r?\n/)
          .find((line) => line.trim() === item.snippet.trim());
        const transmitted = pages[item.page - 1]
          ?.split(/\r?\n/)
          .some((line) => line.trim() === item.snippet.trim());
        if (
          !raw ||
          !transmitted ||
          !raw.toLowerCase().includes(item.name.toLowerCase()) ||
          (item.unit && !raw.toLowerCase().includes(item.unit.toLowerCase())) ||
          (item.value !== null &&
            !raw
              .match(/[-+−]?\d+(?:[.,]\d+)?/g)
              ?.some(
                (value) =>
                  Number(value.replace('−', '-').replace(',', '.')) ===
                  item.value,
              )) ||
          (item.low !== null && item.high !== null && item.low > item.high)
        )
          continue;
        const range =
          item.low !== null || item.high !== null
            ? { low: item.low ?? undefined, high: item.high ?? undefined }
            : undefined;
        rows.push({
          id: crypto.randomUUID(),
          name: item.name,
          value: item.value,
          unit: item.unit ?? '',
          range,
          qualifier: item.qualifier ?? undefined,
          page: item.page,
          raw,
          date: report.testDate,
          confidence: 0.5,
          source: {
            name: item.name,
            value: item.value,
            unit: item.unit ?? '',
            range,
            qualifier: item.qualifier ?? undefined,
          },
        });
      }
      append(rows);
      setMessage(
        rows.length
          ? 'Source-matched suggestions are ready for manual review. Check dates, values and intervals before saving.'
          : 'No suggestions could be matched to original source lines. Your local extraction is still available.',
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Gemini extraction was unavailable. Continue local review.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="ai-review">
      <summary>Optional Gemini extraction</summary>
      <p>
        Only the editable text below is sent to the configured server and Google
        Gemini. Automated masking can miss identifiers. Review each page before
        sharing.
      </p>
      <div className="ai-pages">
        {pages.map((page, i) => (
          <label key={i}>
            Text to share from page {i + 1}
            <textarea
              rows={4}
              disabled={busy}
              value={page}
              onChange={(event) => {
                setPages((old) =>
                  old.map((text, index) =>
                    index === i ? event.target.value : text,
                  ),
                );
                setConsent(false);
              }}
            />
          </label>
        ))}
      </div>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={consent}
          disabled={busy}
          onChange={(e) => setConsent(e.target.checked)}
        />{' '}
        I reviewed this text and consent to sending it to Google Gemini for
        extraction.
      </label>
      <button
        type="button"
        className="button secondary small"
        disabled={!consent || busy}
        onClick={() => void extract()}
      >
        <ScanLine size={16} />
        {busy ? 'Extracting…' : 'Send reviewed text to Gemini'}
      </button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
