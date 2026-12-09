import type { Interval, Preferences, Report, Measurement } from '../types/labs';
import { boundaryMovement, MIN_DRIFT_THRESHOLD } from './drift';
import { normalize } from './normalization';
import { validDate } from './parser';

export type Point = {
  row: Measurement;
  report: Report;
  normalized: ReturnType<typeof normalize>;
};
export type Status =
  | 'Stable'
  | 'Increasing'
  | 'Decreasing'
  | 'Possible gradual drift'
  | 'Outside supplied interval'
  | 'Insufficient history'
  | 'Incomparable';
export const format = (value: number | null | undefined) =>
  value == null ? '—' : Number(value.toFixed(2)).toLocaleString('en-US');
export const signed = (value: number | null) =>
  value === null ? '—' : (value > 0 ? '+' : '') + format(value) + '%';
export function intervalLabel(range?: Interval) {
  if (!range) return '—';
  if (range.low !== undefined && range.high !== undefined)
    return format(range.low) + '–' + format(range.high);
  if (range.low !== undefined)
    return (range.lowExclusive ? '> ' : '≥ ') + format(range.low);
  if (range.high !== undefined)
    return (range.highExclusive ? '< ' : '≤ ') + format(range.high);
  return '—';
}
export function markerStatus(value: number | null, range?: Interval) {
  if (
    !range ||
    value === null ||
    (range.low === undefined && range.high === undefined)
  )
    return 'Unknown';
  const below =
    range.low !== undefined &&
    (value < range.low || (value === range.low && range.lowExclusive));
  const above =
    range.high !== undefined &&
    (value > range.high || (value === range.high && range.highExclusive));
  return below || above ? 'Outside' : 'Within';
}
export function analyze(
  reports: Report[],
  settings: Pick<Preferences, 'drift' | 'stable'>,
  from = '',
  to = '',
) {
  const groups = new Map<string, Point[]>();
  for (const report of reports) {
    if (report.status !== 'Verified') continue;
    for (const row of report.measurements) {
      if (
        (from && (!row.date || row.date < from)) ||
        (to && (!row.date || row.date > to))
      )
        continue;
      const normalized = normalize(row);
      const list = groups.get(normalized.name) ?? [];
      list.push({ row, report, normalized });
      groups.set(normalized.name, list);
    }
  }
  return [...groups].map(([name, points]) => {
    points.sort((a, b) => a.row.date.localeCompare(b.row.date));
    const dated = points.filter(
      (point) => validDate(point.row.date) && point.normalized.value !== null,
    );
    const counts = new Map<string, number>();
    dated.forEach(({ row }) =>
      counts.set(row.date, (counts.get(row.date) ?? 0) + 1),
    );
    const series = dated.filter((point) => counts.get(point.row.date) === 1);
    const latest = points.at(-1)!;
    const last = series.at(-1);
    const first = series[0];
    const previous = series.at(-2);
    const comparableLatest = last === latest;
    const delta =
      first && last && previous
        ? last.normalized.value! - first.normalized.value!
        : null;
    const percent =
      delta !== null && first.normalized.value !== 0
        ? (delta / Math.abs(first.normalized.value!)) * 100
        : null;
    const elapsed =
      previous && last
        ? (Date.parse(last.row.date) - Date.parse(first.row.date)) / 86400000
        : 0;
    const rate = delta !== null && elapsed > 0 ? (delta / elapsed) * 30 : null;
    const direction =
      delta === null
        ? 'Undetermined'
        : delta > 0
          ? 'Increasing'
          : delta < 0
            ? 'Decreasing'
            : 'Flat';
    const rangeStatus = markerStatus(
      latest.row.qualifier ? null : latest.row.value,
      latest.row.range,
    );
    const movement =
      comparableLatest && rangeStatus === 'Within' && delta !== null && last
        ? boundaryMovement(
            first.normalized.value!,
            last.normalized.value!,
            last.normalized.range,
          )
        : null;
    const threshold = Math.max(MIN_DRIFT_THRESHOLD, settings.drift);
    let status: Status = 'Insufficient history';
    if (rangeStatus === 'Outside') status = 'Outside supplied interval';
    else if (!comparableLatest) status = 'Incomparable';
    else if (movement && movement.percent >= threshold)
      status = 'Possible gradual drift';
    else if (delta !== null)
      status =
        delta === 0 ||
        (percent !== null && Math.abs(percent) <= settings.stable)
          ? 'Stable'
          : delta > 0
            ? 'Increasing'
            : 'Decreasing';
    const explanation =
      first && last && previous
        ? format(first.normalized.value) +
          ' to ' +
          format(last.normalized.value) +
          ' ' +
          last.normalized.unit +
          ' from ' +
          first.row.date +
          ' to ' +
          last.row.date +
          ' (' +
          (percent === null ? 'zero baseline' : signed(percent)) +
          ').' +
          (movement
            ? ' The result closed ' +
              format(movement.percent) +
              '% of its original distance to the ' +
              movement.boundary +
              ' boundary of the latest supplied interval.'
            : '')
        : 'A trend needs two dated, comparable readings on distinct dates.';
    const limitations = [
      series.length !== points.length &&
        points.length -
          series.length +
          ' result(s) excluded for missing dates, duplicate dates, or incompatible values or units.',
      rangeStatus === 'Unknown' &&
        'The latest result has no usable supplied interval.',
      !comparableLatest &&
        'The latest recorded value is excluded from the historical comparison.',
      'Assay methods and collection conditions may differ. Extraction scores are heuristics.',
    ]
      .filter(Boolean)
      .join(' ');
    return {
      name,
      points,
      series,
      latest,
      first,
      last,
      previous,
      delta,
      movement,
      percent,
      elapsed,
      rate,
      status,
      rangeStatus,
      direction,
      explanation,
      limitations,
      confidence: Math.min(
        ...(series.length ? series : points).map(
          (point) => point.row.confidence,
        ),
      ),
    };
  });
}
export type Marker = ReturnType<typeof analyze>[number];
