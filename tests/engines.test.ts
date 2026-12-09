import { describe, expect, it, test } from 'vitest';
import { boundaryMovement } from '../engines/drift';
import { demoReports } from '../data/demo';
import { normalize } from '../engines/normalization';
import { parseDate, parseReport, redact } from '../engines/parser';
import { analyze, markerStatus } from '../engines/trends';
import { buildBrief } from '../services/brief';
import { defaults, type Report } from '../types/labs';

function report(date: string, text: string, verified = true): Report {
  const pages = [
    'Laboratory: Fixture laboratory\nPatient ID: FICTIONAL\nTest Date: ' +
      date +
      '\n' +
      text,
  ];
  return {
    ...parseReport(pages, date, false),
    hash: date,
    id: date,
    name: date + '.pdf',
    pages,
    importedAt: date,
    demo: true,
    ocr: false,
    status: verified ? 'Verified' : 'Awaiting review',
  };
}

describe('report parser', () => {
  it('keeps source text, page, inequality, units and dates', () => {
    const result = parseReport(
      [
        'Patient ID: Sample-1\nReport Date: Jun 2, 2025\nTest Date: 1 Jun 2025',
        'Hb | 138 | g/L | 120 - 160\nCreatinine < 0.2 mg/dL < 1.2\nFerritin: pending ng/mL',
      ],
      'test',
      false,
    );
    expect(result).toMatchObject({
      patientId: 'Sample-1',
      testDate: '2025-06-01',
      reportDate: '2025-06-02',
    });
    expect(result.measurements[0]).toMatchObject({
      page: 2,
      raw: 'Hb | 138 | g/L | 120 - 160',
      value: 138,
      unit: 'g/L',
      range: { low: 120, high: 160 },
    });
    expect(result.measurements[1]).toMatchObject({
      qualifier: '<',
      range: { high: 1.2, highExclusive: true },
    });
    expect(result.measurements[2].value).toBeNull();
    expect(parseDate('03/04/2025')).toBe('');
    expect(parseDate('2025-02-29')).toBe('');
    expect(redact('Patient ID: Sample-1\nFerritin: 80 ng/mL')).toBe(
      'Ferritin: 80 ng/mL',
    );
  });
});
describe('normalization and trends', () => {
  it('normalizes only registry-backed matches and preserves originals', () => {
    const rows = report(
      '2025-01-01',
      'Hb 138 g/L 120 - 160\nFasting glucose 5 mmol/L\nFerritin 82 ug/L\nVitamin D (25-OH) 105 nmol/L\nCreatinine 0.8\nHbA1c 42 mmol/mol',
    ).measurements;
    expect(normalize(rows[0])).toMatchObject({
      value: 13.8,
      range: { low: 12, high: 16 },
      unit: 'g/dL',
    });
    expect(rows[0].value).toBe(138);
    expect(normalize(rows[1]).value).toBeCloseTo(90.07, 2);
    expect(normalize(rows[2]).value).toBe(82);
    expect(normalize(rows[3]).value).toBe(42);
    expect(normalize(rows[4]).value).toBeNull();
    expect(normalize(rows[5]).value).toBeCloseTo(5.99416, 5);
    expect(markerStatus(12, { high: 12, highExclusive: true })).toBe('Outside');
  });
  it('sorts by test date, ignores unverified work, and derives a configurable drift alert', () => {
    const reports = [
      report('2025-06-01', 'Ferritin 65 ng/mL 30 - 150'),
      report('2025-01-01', 'Ferritin 100 ng/mL 30 - 150'),
      report('2025-07-01', 'Ferritin 15 ng/mL 30 - 150', false),
      report('2025-03-01', 'Ferritin 82 ug/L 30 - 150'),
    ];
    const marker = analyze(reports, defaults)[0];
    expect(marker).toMatchObject({
      percent: -35,
      delta: -35,
      status: 'Possible gradual drift',
      rangeStatus: 'Within',
      direction: 'Decreasing',
    });
    expect(marker.series.map((point) => point.row.date)).toEqual([
      '2025-01-01',
      '2025-03-01',
      '2025-06-01',
    ]);
    expect(analyze(reports, { ...defaults, drift: 60 })[0].status).toBe(
      'Decreasing',
    );
    expect(
      buildBrief(reports, defaults, '', '').find(
        (part) => part.title === 'Questions to discuss',
      )?.lines[0],
    ).toContain('Ferritin');
  });
  it('handles duplicate dates, zero baselines and incompatible latest readings', () => {
    const start = report('2025-01-01', 'Ferritin 0 ng/mL');
    const end = report('2025-03-01', 'Ferritin 2 ng/mL');
    expect(analyze([start, end], defaults)[0]).toMatchObject({
      percent: null,
      delta: 2,
      direction: 'Increasing',
    });
    expect(analyze([start, end, end], defaults)[0].status).toBe('Incomparable');
    expect(
      analyze(
        [start, report('2025-04-01', 'Ferritin 9 widgets/L')],
        defaults,
      )[0].status,
    ).toBe('Incomparable');
    expect(
      analyze([start, report('2025-04-01', 'Ferritin 0 ng/mL')], defaults)[0]
        .status,
    ).toBe('Stable');
  });
});

test('two comparable dates can close exactly 20 percent of an upper or lower gap', () => {
  expect(boundaryMovement(5, 6, { high: 10 })).toEqual({
    boundary: 'upper',
    percent: 20,
  });
  expect(boundaryMovement(8, 7, { low: 3 })).toEqual({
    boundary: 'lower',
    percent: 20,
  });
  expect(boundaryMovement(8, 7, { high: 10 })).toBeNull();
  expect(boundaryMovement(5, 12, { high: 10 })).toBeNull();
  const rows = [
    report('2025-01-01', 'Ferritin 50 ng/mL 30 - 150'),
    report('2025-02-01', 'Ferritin 70 ng/mL 30 - 150'),
  ];
  expect(analyze(rows, defaults)[0]).toMatchObject({
    status: 'Possible gradual drift',
    movement: { boundary: 'upper', percent: 20 },
  });
});
test('fictional demo is coherent and distinguishes normalization, drift and an out-of-range result', () => {
  const markers = analyze(demoReports, defaults);
  expect(demoReports.map((report) => report.measurements.length)).toEqual([
    6, 6, 6,
  ]);
  const d = markers.find((marker) => marker.name === 'Vitamin D (25-OH)');
  expect(d?.series.map((point) => point.normalized.value)).toEqual([
    34, 28, 22,
  ]);
  expect(d?.status).toBe('Possible gradual drift');
  expect(d?.latest.normalized.bandPercent).toBeCloseTo(6.67, 2);
  expect(markers.find((marker) => marker.name === 'ALT')?.status).toBe(
    'Outside supplied interval',
  );
  expect(markers.find((marker) => marker.name === 'TSH')?.status).toBe(
    'Stable',
  );
  expect(
    buildBrief(demoReports, defaults, '', '').find(
      (part) => part.title === 'Questions to discuss',
    )?.lines,
  ).toHaveLength(3);
});
