import type { Interval, Measurement } from '../types/labs';

const numberText = '[-+−]?(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)';
const unitText =
  '(?:[x×]?10(?:\\^|\\*)?[36912]+\\s*[/]\\s*[µμu]?L|[a-zµμ]+\\s*/\\s*[a-zµμ]+|%|fL|pg)';
const reading = new RegExp(
  '^(?<name>[a-z0-9][^|:;=\\t]{1,75}?)(?:\\s*[|:;=]\\s*|\\s+)(?<qualifier>[<>≤≥])?\\s*(?<value>' +
    numberText +
    '|N/?A|pending|--)(?=\\s|[|;]|%|$)\\s*(?<rest>.*)$',
  'i',
);
const unit = new RegExp('^' + unitText + '(?=\\s|[|;()]|$)', 'i');
const limits = new RegExp(
  '(' + numberText + ')\\s*(?:[-–—]|\\bto\\b)\\s*(' + numberText + ')',
  'i',
);
const oneLimit = new RegExp('([<>≤≥])\\s*(' + numberText + ')');
const flag = /(?:^|\s|\|)(HH|LL|H|L|High|Low|Abnormal|Normal)(?=\s|\||$)/i;
const metadata =
  /^(?:lab(?:oratory)?(?: name)?|patient(?: id| identifier| name)?|name|dob|age|sex|gender|(?:report|result|test|collection|collected|sample|specimen)(?: date| on)?|accession(?: number)?|print(?:ed)?(?: date)?|reference(?: range)?|page|phone|email|address|mrn|date of birth|ordered by|date)\s*(?:[:|;]|$)/i;
const numeric = (text: string) => {
  // A single comma followed by three digits can be either a thousands separator or a decimal.
  if (/^[-+−]?[1-9]\d{0,2},\d{3}$/.test(text)) return NaN;
  return Number(text.replace('−', '-').replace(',', '.'));
};

export function validDate(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === text;
}

export function parseDate(text: string) {
  const iso = text.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) {
    const date = [
      iso[1],
      iso[2].padStart(2, '0'),
      iso[3].padStart(2, '0'),
    ].join('-');
    return validDate(date) ? date : '';
  }
  const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const named =
    text.match(/\b(\d{1,2})[\s/-]+([a-z]{3,9})[\s,/-]+(\d{4})\b/i) ??
    text
      .match(/\b([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/i)
      ?.map((part, index, parts) =>
        index === 1 ? parts[2] : index === 2 ? parts[1] : part,
      );
  if (named) {
    const month = months.indexOf(named[2].slice(0, 3).toLowerCase()) + 1;
    const date = [
      named[3],
      String(month).padStart(2, '0'),
      named[1].padStart(2, '0'),
    ].join('-');
    return validDate(date) ? date : '';
  }
  const numeric = text.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/);
  if (!numeric) return '';
  const [, first, second, year] = numeric;
  if (+first <= 12 && +second <= 12 && first !== second) return '';
  const dayFirst = +first > 12;
  const date = [
    year,
    (dayFirst ? second : first).padStart(2, '0'),
    (dayFirst ? first : second).padStart(2, '0'),
  ].join('-');
  return validDate(date) ? date : '';
}

export function parseReport(pages: string[], id: string, ocr: boolean) {
  const lines = pages.flatMap((page, index) =>
    page.split(/\r?\n/).map((raw) => ({ raw, page: index + 1 })),
  );
  const fields = (pattern: RegExp) =>
    lines.flatMap(({ raw }) => {
      const match = raw.trim().match(pattern);
      return match ? [match[1].trim()] : [];
    });
  const field = (pattern: RegExp) => fields(pattern).find(Boolean) ?? '';
  const dateField = (pattern: RegExp) => {
    const dates = [...new Set(fields(pattern).map(parseDate))];
    return dates.length === 1 ? dates[0] : '';
  };
  const reportDate = dateField(/^(?:report|result)(?:\s+date)?\s*[:|]\s*(.*)/i);
  const testDate = dateField(
    /^(?:test date|collection date|collected(?: on)?|sample date|specimen date)\s*[:|]\s*(.*)/i,
  );
  const lab = field(/^(?:lab(?:oratory)?(?: name)?)\s*[:|]\s*(.*)/i);
  const patientId = field(/^(?:patient (?:id|identifier)|mrn)\s*[:|]\s*(.*)/i);
  const measurements: Measurement[] = [];
  for (const { raw, page } of lines) {
    const line = raw.trim().replace(/\t/g, ' | ');
    const match = metadata.test(line) ? undefined : line.match(reading)?.groups;
    if (!match) continue;
    const clean = (text: string) => text.replace(/^[|;\s]+/, '').trim();
    const trailing = clean(match.rest);
    const leadingFlag = trailing.match(
      /^(HH|LL|H|L|High|Low|Abnormal|Normal)(?=\s|\||$)/i,
    );
    const afterFlag = leadingFlag
      ? clean(trailing.slice(leadingFlag[0].length))
      : trailing;
    const directUnit = afterFlag.match(unit)?.[0];
    const remainder = directUnit
      ? clean(afterFlag.slice(directUnit.length))
      : afterFlag;
    const rangeMatch = remainder.match(limits);
    const bound = !rangeMatch ? remainder.match(oneLimit) : null;
    let range: Interval | undefined;
    if (rangeMatch && numeric(rangeMatch[1]) <= numeric(rangeMatch[2]))
      range = { low: numeric(rangeMatch[1]), high: numeric(rangeMatch[2]) };
    if (bound && Number.isFinite(numeric(bound[2])))
      range = /[<≤]/.test(bound[1])
        ? { high: numeric(bound[2]), highExclusive: bound[1] === '<' }
        : { low: numeric(bound[2]), lowExclusive: bound[1] === '>' };
    const value = numeric(match.value);
    measurements.push({
      id: id + '-' + measurements.length,
      name: match.name.trim(),
      value: Number.isFinite(value) ? value : null,
      unit: directUnit ?? '',
      date: testDate,
      range,
      indicator: leadingFlag?.[1] ?? remainder.match(flag)?.[1],
      qualifier: match.qualifier,
      page,
      raw,
      source: {
        name: match.name.trim(),
        value: Number.isFinite(value) ? value : null,
        unit: directUnit ?? '',
        range,
        qualifier: match.qualifier,
      },
      confidence: ocr
        ? 0.55
        : directUnit && testDate && Number.isFinite(value) && !match.qualifier
          ? 0.85
          : 0.6,
    });
  }
  const warnings = [
    !testDate &&
      'No unambiguous test date was detected. Enter the date from the source.',
    ocr && 'OCR was used. Compare each result with the original page.',
    !measurements.length &&
      'No result rows were recognized. Add measurements from the source.',
    measurements.some(
      (row) => row.value === null || !row.unit || row.qualifier,
    ) && 'Some results lack an exact numeric value or unit.',
  ].filter((warning): warning is string => Boolean(warning));
  return { lab, patientId, reportDate, testDate, measurements, warnings };
}

// Best-effort local preview for explicit export. Raw source stays available for verification.
export function redact(text: string) {
  return text
    .split('\n')
    .filter(
      (line) =>
        !/\b(?:patient|name|address|birth|dob|mrn|accession|phone|mobile|email|member|insurance|identifier|lab id|report id|sample id|specimen id|barcode|ordered by|physician|postal|zip|sex|gender|age)\b/i.test(
          line,
        ),
    )
    .join('\n')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email removed]')
    .replace(/\b(?:\+?\d[ ().-]*){8,}\b/g, '[number removed]');
}
