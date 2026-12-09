import { analyze, format, intervalLabel, signed } from '../engines/trends';
import type { Preferences, Report } from '../types/labs';

export type BriefSection = {
  title: string;
  lines: string[];
  table?: { headers: string[]; rows: string[][] };
};
export const disclaimer =
  'For appointment preparation and information only. Discuss results with a qualified healthcare professional.';

export function buildBrief(
  reports: Report[],
  settings: Preferences,
  from: string,
  to: string,
): BriefSection[] {
  const markers = analyze(reports, settings, from, to);
  const inPeriod = (date: string) =>
    (!from && !to) ||
    (!!date && (!from || date >= from) && (!to || date <= to));
  const selected = reports
    .filter((report) =>
      [report.testDate, ...report.measurements.map((row) => row.date)].some(
        inPeriod,
      ),
    )
    .sort((a, b) => a.testDate.localeCompare(b.testDate));
  const ranked = [...markers].sort((a, b) => {
    const rank = (status: string) =>
      status === 'Outside supplied interval'
        ? 2
        : status === 'Possible gradual drift'
          ? 1
          : 0;
    return (
      rank(b.status) - rank(a.status) ||
      Math.abs(b.percent ?? 0) - Math.abs(a.percent ?? 0)
    );
  });
  const shown = ranked.slice(0, 6);
  const dates = [
    ...new Set(
      shown.flatMap((marker) =>
        marker.points.map((point) => point.row.date).filter(Boolean),
      ),
    ),
  ]
    .sort()
    .slice(-3);
  const changes = shown.filter((marker) => marker.previous).slice(0, 3);
  const questions = ranked
    .filter(
      (marker) =>
        marker.status === 'Possible gradual drift' ||
        marker.status === 'Outside supplied interval',
    )
    .slice(0, 3)
    .map((marker) =>
      marker.status === 'Outside supplied interval'
        ? 'Could we review my ' +
          marker.name +
          ' result and the interval supplied by the reporting lab?'
        : 'Could we discuss the change in my ' +
          marker.name +
          ' from ' +
          format(marker.first?.normalized.value) +
          ' to ' +
          format(marker.last?.normalized.value) +
          ' ' +
          (marker.last?.normalized.unit ?? '') +
          '?',
    );
  const lead = ranked[0];
  if (lead) {
    for (const next of [
      'Were any differences in collection conditions or lab methods relevant to my ' +
        lead.name +
        ' results?',
      'How should I compare future ' +
        lead.name +
        ' results with the values in this report?',
      'Which measurements in my report history would be useful to discuss at a future visit?',
    ])
      if (questions.length < 3) questions.push(next);
  }
  const countUnverified = selected.filter(
    (report) => report.status !== 'Verified',
  ).length;
  const countExcluded = markers.reduce(
    (total, marker) => total + marker.points.length - marker.series.length,
    0,
  );
  return [
    {
      title: 'Reporting period',
      lines: [
        (from || 'Earliest available') +
          ' to ' +
          (to || 'Latest available') +
          (selected.some((report) => report.demo)
            ? ' · Fictional demo data'
            : ''),
        disclaimer,
      ],
    },
    {
      title: 'Report timeline',
      lines: selected
        .slice(-4)
        .map(
          (report) =>
            (report.testDate || 'Undated') +
            ' · ' +
            (report.lab || 'Lab unavailable') +
            ' · ' +
            report.name,
        ),
    },
    {
      title: 'Top movers',
      lines: changes.map((marker) => {
        const past = marker.previous!;
        const last = marker.last!;
        const previous = past.normalized.value!;
        const current = last.normalized.value!;
        return (
          marker.name +
          ' · previous ' +
          format(previous) +
          ' → current ' +
          format(current) +
          ' ' +
          last.normalized.unit +
          ' (' +
          signed(
            previous === 0
              ? null
              : ((current - previous) / Math.abs(previous)) * 100,
          ) +
          ' since previous)' +
          ' · latest source interval ' +
          intervalLabel(marker.latest.row.range) +
          ' ' +
          marker.latest.row.unit
        );
      }),
    },
    {
      title: 'Source results by collection date',
      lines: dates.length
        ? [
            'Cells show original values, units and source report page. Up to six markers and the three most recent dates are included.',
          ]
        : [],
      table: dates.length
        ? {
            headers: ['Biomarker', ...dates],
            rows: shown.map((marker) => [
              marker.name,
              ...dates.map((date) => {
                const points = marker.points.filter(
                  (point) => point.row.date === date,
                );
                const row = points[0]?.row;
                return points.length > 1
                  ? 'Multiple results'
                  : row
                    ? (row.qualifier ?? '') +
                      format(row.value) +
                      ' ' +
                      row.unit +
                      ' · p. ' +
                      row.page
                    : '—';
              }),
            ]),
          }
        : undefined,
    },
    { title: 'Questions to discuss', lines: questions },
    {
      title: 'Review notes',
      lines: [
        ...(countUnverified
          ? [countUnverified + ' report(s) awaiting verification.']
          : []),
        ...(countExcluded
          ? [
              countExcluded +
                ' result(s) excluded from comparisons for ambiguity or incompatibility.',
            ]
          : []),
        ...(selected.length > 4
          ? [
              'Four most recent reports listed. Full history is available in LabLens.',
            ]
          : []),
      ],
    },
  ];
}
