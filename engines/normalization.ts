import { bandPosition } from './drift';
import type { Interval, Measurement } from '../types/labs';

const registry = [
  { name: 'Ferritin', aliases: [], unit: 'ng/mL', factors: { 'µg/L': 1 } },
  {
    name: 'Hemoglobin',
    aliases: ['haemoglobin', 'hgb', 'hb'],
    unit: 'g/dL',
    factors: { 'g/L': 0.1 },
  },
  {
    name: 'Glucose',
    aliases: ['serum glucose'],
    unit: 'mg/dL',
    factors: { 'mmol/L': 1 / 0.05551 },
  },
  {
    name: 'Fasting glucose',
    aliases: [
      'fasting blood glucose',
      'glucose fasting',
      'fasting plasma glucose',
    ],
    unit: 'mg/dL',
    factors: { 'mmol/L': 1 / 0.05551 },
  },
  {
    name: 'Total cholesterol',
    aliases: ['cholesterol total'],
    unit: 'mg/dL',
    factors: { 'mmol/L': 1 / 0.02586 },
  },
  {
    name: 'HDL cholesterol',
    aliases: ['hdl', 'cholesterol hdl'],
    unit: 'mg/dL',
    factors: { 'mmol/L': 1 / 0.02586 },
  },
  {
    name: 'LDL cholesterol',
    aliases: ['ldl', 'cholesterol ldl'],
    unit: 'mg/dL',
    factors: { 'mmol/L': 1 / 0.02586 },
  },
  {
    name: 'Triglycerides',
    aliases: [],
    unit: 'mg/dL',
    factors: { 'mmol/L': 88.5 },
  },
  {
    name: 'Creatinine',
    aliases: ['serum creatinine'],
    unit: 'mg/dL',
    factors: { 'µmol/L': 1 / 88.4 },
  },
  {
    name: 'White blood cells',
    aliases: ['wbc', 'white blood cell count'],
    unit: '10^9/L',
    factors: { '10^3/µL': 1 },
  },
  {
    name: 'Platelets',
    aliases: ['platelet count', 'plt'],
    unit: '10^9/L',
    factors: { '10^3/µL': 1 },
  },
  {
    name: 'HbA1c',
    aliases: ['hemoglobin a1c', 'haemoglobin a1c', 'a1c'],
    unit: '%',
    factors: {},
  },
  {
    name: 'Vitamin D (25-OH)',
    aliases: [
      '25-oh vitamin d',
      '25 hydroxy vitamin d',
      'vitamin d 25 hydroxy',
      '25 oh d',
      'vitamin d total',
      'vitamin d',
    ],
    unit: 'ng/mL',
    factors: { 'nmol/L': 0.4 },
  },
  {
    name: 'Red blood cells',
    aliases: ['rbc', 'red blood cell count', 'erythrocytes'],
    unit: '10^12/L',
    factors: { '10^6/µL': 1 },
  },
  {
    name: 'Hematocrit',
    aliases: ['haematocrit', 'hct', 'pcv', 'packed cell volume'],
    unit: '%',
    factors: { 'L/L': 100 },
  },
  {
    name: 'MCV',
    aliases: ['mean corpuscular volume'],
    unit: 'fL',
    factors: {},
  },
  {
    name: 'MCH',
    aliases: ['mean corpuscular hemoglobin', 'mean corpuscular haemoglobin'],
    unit: 'pg',
    factors: {},
  },
  {
    name: 'TSH',
    aliases: [
      'thyroid stimulating hormone',
      'thyrotropin',
      'tsh ultrasensitive',
    ],
    unit: 'mIU/L',
    factors: { 'µIU/mL': 1 },
  },
  {
    name: 'Free T4',
    aliases: ['ft4', 'free thyroxine', 't4 free'],
    unit: 'ng/dL',
    factors: { 'pmol/L': 0.0775 },
  },
  {
    name: 'ALT',
    aliases: [
      'sgpt',
      'alt sgpt',
      'alanine aminotransferase',
      'alanine transaminase',
    ],
    unit: 'U/L',
    factors: { 'IU/L': 1 },
  },
  {
    name: 'AST',
    aliases: [
      'sgot',
      'ast sgot',
      'aspartate aminotransferase',
      'aspartate transaminase',
    ],
    unit: 'U/L',
    factors: { 'IU/L': 1 },
  },
  {
    name: 'ALP',
    aliases: ['alkaline phosphatase'],
    unit: 'U/L',
    factors: { 'IU/L': 1 },
  },
  {
    name: 'Total bilirubin',
    aliases: ['bilirubin total', 'serum total bilirubin'],
    unit: 'mg/dL',
    factors: { 'µmol/L': 1 / 17.1 },
  },
  {
    name: 'Albumin',
    aliases: ['serum albumin'],
    unit: 'g/dL',
    factors: { 'g/L': 0.1 },
  },
  {
    name: 'Blood urea nitrogen',
    aliases: ['bun', 'blood urea nitrogen bun'],
    unit: 'mg/dL',
    factors: { 'mmol/L': 2.8 },
  },
];

const groups: [string, string[]][] = [
  [
    'CBC',
    [
      'Hemoglobin',
      'White blood cells',
      'Red blood cells',
      'Platelets',
      'Hematocrit',
      'MCV',
      'MCH',
    ],
  ],
  ['Thyroid', ['TSH', 'Free T4']],
  [
    'Lipid profile',
    [
      'Total cholesterol',
      'HDL cholesterol',
      'LDL cholesterol',
      'Triglycerides',
    ],
  ],
  ['Liver function', ['ALT', 'AST', 'ALP', 'Total bilirubin', 'Albumin']],
  ['Kidney function', ['Creatinine', 'Blood urea nitrogen']],
  ['Glycemic markers', ['Glucose', 'Fasting glucose', 'HbA1c']],
  ['Vitamins & minerals', ['Vitamin D (25-OH)', 'Ferritin']],
];

const key = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export function resolve(name: string) {
  const nameKey = key(name);
  // Preserve unfamiliar assay qualifiers and punctuation in grouping.
  return registry.find((item) =>
    [item.name, ...item.aliases].some((alias) => key(alias) === nameKey),
  );
}
export const biomarkerLabel = (name: string) =>
  resolve(name)?.name ?? name.trim();
export const canonicalUnit = (unit: string) =>
  unit
    .trim()
    .replace(/[×x]\s*(?=10)/gi, '')
    .replace(/μ|\bu(?=[gm]g?\b|mol|l\b)/gi, 'µ')
    .replace(/\s+/g, '')
    .toLowerCase();
const kidneyGuideline =
  'https://tts.org/kdigo/downloads/kdigo/KDIGO_KidneyTxGuideline.pdf#page=12';
const labcorp =
  'https://www.labcorp.com/test-menu/resources/si-unit-conversion-table';
export const rules = [
  ...registry.flatMap((item) => {
    const source =
      item.name === 'Vitamin D (25-OH)'
        ? 'https://ods.od.nih.gov/pdf/factsheets/vitamind-consumer.pdf#page=2'
        : [
              'Glucose',
              'Fasting glucose',
              'Total cholesterol',
              'HDL cholesterol',
              'LDL cholesterol',
              'Hemoglobin',
            ].includes(item.name)
          ? kidneyGuideline
          : [
                'Ferritin',
                'White blood cells',
                'Red blood cells',
                'Platelets',
                'Hematocrit',
                'Albumin',
                'ALT',
                'AST',
                'ALP',
              ].includes(item.name)
            ? undefined
            : labcorp;
    return Object.entries(item.factors).map(([from, factor]) => ({
      biomarker: item.name,
      from,
      to: item.unit,
      factor: Number(factor),
      offset: 0,
      formula: 'y = x × ' + Number(factor).toPrecision(6),
      validation: source ? 'Published factor' : 'Dimensional equivalence',
      source,
    }));
  }),
  {
    biomarker: 'HbA1c',
    from: 'mmol/mol',
    to: '%',
    factor: 0.09148,
    offset: 2.152,
    formula: 'y = x × 0.09148 + 2.152',
    validation: 'Published NGSP–IFCC equation',
    source: 'https://ngsp.org/ifccngsp.asp',
  },
];

export function normalize(row: Measurement) {
  const item = resolve(row.name);
  const name = biomarkerLabel(row.name);
  const unit = canonicalUnit(row.unit);
  if (!item || !unit || row.value === null || row.qualifier) {
    const reason = !item
      ? 'Biomarker or assay is outside the comparison registry.'
      : !unit
        ? 'The source unit is missing.'
        : 'The source does not supply an exact numeric result.';
    return { name, reason, value: null, unit: row.unit, range: undefined };
  }
  const rule = rules.find(
    (rule) => rule.biomarker === name && canonicalUnit(rule.from) === unit,
  );
  if (unit !== canonicalUnit(item.unit) && !rule) {
    return {
      name,
      reason: 'No validated conversion for this biomarker and unit.',
      value: null,
      unit: row.unit,
      range: undefined,
    };
  }
  const convert = (value: number) =>
    rule ? value * rule.factor + rule.offset : value;
  const range: Interval | undefined = row.range && {
    ...row.range,
    low: row.range.low === undefined ? undefined : convert(row.range.low),
    high: row.range.high === undefined ? undefined : convert(row.range.high),
  };
  const value = convert(row.value);
  if (!Number.isFinite(value))
    return {
      name,
      reason: 'The converted result is outside the supported numeric range.',
      value: null,
      unit: row.unit,
      range: undefined,
    };
  return {
    name,
    value,
    unit: item.unit,
    range,
    rule,
    canonicalId:
      item.name === 'Vitamin D (25-OH)'
        ? 'vit_d_25_oh'
        : key(item.name).replaceAll(' ', '_'),
    category: groups.find(([, names]) => names.includes(item.name))?.[0],
    bandPercent: bandPosition(value, range),
  };
}
