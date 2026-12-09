import { parseReport } from '../engines/parser';
import { analyze } from '../engines/trends';
import { defaults, type Report } from '../types/labs';

const samples = [
  {
    name: 'Northstar Diagnostics',
    date: '2025-07-14',
    file: 'Northstar - July 2025.pdf',
    rows: [
      'Ferritin | 100 | ng/mL | 30 - 150',
      'Hemoglobin | 13.8 | g/dL | 12 - 16',
      'Vitamin D (25-OH) | 34 | ng/mL | 20 - 50',
      'TSH | 2.1 | mIU/L | 0.4 - 4.0',
      'ALT | 27 | U/L | 7 - 42',
      'HbA1c | 5.4 | % | 4.5 - 5.7',
    ],
  },
  {
    name: 'Cedar Clinical Laboratory',
    date: '2026-02-18',
    file: 'Cedar - February 2026.pdf',
    rows: [
      'Ferritin: 82 ug/L 28 - 145',
      'Haemoglobin: 139 g/L 120 - 160',
      '25-HYDROXY VITAMIN D: 70 nmol/L 50 - 125',
      'Thyrotropin: 2.0 uIU/mL 0.4 - 4.0',
      'SGPT: 36 IU/L 7 - 42',
      'HbA1c: 36 mmol/mol 26 - 39',
    ],
  },
  {
    name: 'Harbor Health Labs',
    date: '2026-09-14',
    file: 'Harbor - September 2026.pdf',
    rows: [
      'Ferritin   65   ng/mL   30 - 150',
      'Hgb   13.7   g/dL   12 - 16',
      '25-OH Vitamin D   55   nmol/L   50 - 125',
      'TSH   2.1   mIU/L   0.4 - 4.0',
      'ALT / SGPT   49   U/L   7 - 42',
      'HbA1c   5.4   %   4.5 - 5.7',
    ],
  },
];

function sampleText(sample: (typeof samples)[number]) {
  return [
    'FICTIONAL SAMPLE REPORT',
    'Laboratory: ' + sample.name,
    'Patient ID: DEMO-001',
    'Report date: ' + sample.date,
    'Test date: ' + sample.date,
    '',
    'Test result / unit / reporting interval',
    ...sample.rows,
  ];
}

function createDemoReport(sample: (typeof samples)[number]): Report {
  const id = 'demo-patient-v2-' + sample.date;
  const pages = [sampleText(sample).join('\n')];
  return {
    ...parseReport(pages, id, false),
    id,
    hash: id,
    name: sample.file,
    demo: true,
    ocr: false,
    importedAt: sample.date,
    verifiedAt: sample.date,
    status: 'Verified',
    pages,
  };
}

export const demoReports = samples.map(createDemoReport);
const figures = analyze(demoReports, defaults);
export const demoSeries = ['Vitamin D (25-OH)', 'Ferritin', 'Hemoglobin'].map(
  (name) => {
    const marker = figures.find((figure) => figure.name === name)!;
    return {
      name,
      unit: marker.series[0].normalized.unit,
      percent: marker.percent,
      points: marker.series.map(({ row, normalized }) => ({
        date: row.date,
        value: normalized.value!,
        low: normalized.range?.low,
        high: normalized.range?.high,
      })),
    };
  },
);

export async function demoPdf(report: Report) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  pdf.setFontSize(11);
  pdf.text(report.pages[0].split('\n'), 16, 22);
  return pdf.output('blob');
}
