import { test, expect, type Page } from '@playwright/test';
import { jsPDF } from 'jspdf';
import { readFile } from 'node:fs/promises';

function pdfFixture(name: string, date: string, value: number, unit = 'ng/mL') {
  const pdf = new jsPDF();
  pdf.text(
    [
      'Laboratory: Workflow Fixture',
      'Patient ID: FIXTURE-123',
      'Test Date: ' + date,
      'Report Date: ' + date,
      'Ferritin | ' + value + ' | ' + unit + ' | 30 - 150',
    ],
    15,
    25,
  );
  return {
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf.output('arraybuffer')),
  };
}
const nav = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Workspace', exact: true })
    .getByRole('button', { name, exact: true });
async function approve(page: Page, name: string, corrected?: string) {
  const row = page.locator('.report-row').filter({ hasText: name });
  await row.getByRole('button', { name: 'Review', exact: true }).click();
  const review = page.locator('.review');
  if (corrected)
    await review
      .getByRole('spinbutton', { name: 'Result', exact: true })
      .first()
      .fill(corrected);
  await review
    .getByRole('checkbox', { name: /I checked these entries/ })
    .check();
  await review.getByRole('button', { name: 'Verify report' }).click();
  await expect(row.getByText('Verified', { exact: true })).toBeVisible();
}

test('three supplied PDFs through consent, correction, analysis, source, PDF export and deletion', async ({
  page,
}) => {
  const errors: string[] = [];
  const external: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (
      request.url().startsWith('http') &&
      !request.url().startsWith('http://127.0.0.1:4173/')
    )
      external.push(request.url());
  });
  await page.goto('/');
  await page
    .getByRole('link', { name: 'Analyze Your Reports' })
    .first()
    .click();
  await nav(page, 'Upload Reports').click();
  await expect(
    page.getByRole('button', { name: 'Choose PDF files' }),
  ).toBeDisabled();
  await page.getByRole('checkbox').check();
  await expect(
    page.getByRole('button', { name: 'Choose PDF files' }),
  ).toBeEnabled();
  const first = pdfFixture('a.pdf', '2025-01-01', 100);
  const middle = pdfFixture('b.pdf', '2025-03-01', 82, 'ug/L');
  const last = pdfFixture('c.pdf', '2025-06-01', 66);
  const invalid = {
    name: 'invalid.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('invalid'),
  };
  await page
    .locator('input[type=file]')
    .setInputFiles([first, middle, last, invalid, first]);
  await expect(page.getByText('3 PDFs are ready to review.')).toBeVisible();
  await expect(
    page.getByText('The file does not have a PDF header.', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText('An identical PDF already exists', { exact: false }),
  ).toBeVisible();
  await nav(page, 'Overview').click();
  await expect(
    page.getByRole('heading', { name: 'No verified results' }),
  ).toBeVisible();
  await nav(page, 'My Reports').click();
  await approve(page, 'a.pdf');
  await approve(page, 'b.pdf');
  await approve(page, 'c.pdf', '65');
  await nav(page, 'Silent Drift').click();
  await expect(
    page.locator('tbody').getByText('Silent Drift', { exact: true }),
  ).toBeVisible();
  await nav(page, 'Health Timeline').click();
  await expect(page.getByText(/100 to 65 ng\/mL/)).toBeVisible();
  await page
    .getByRole('button', { name: 'Inspect source for 2025-03-01' })
    .click();
  await expect(
    page.getByRole('dialog').getByText('Ferritin | 82 | ug/L | 30 - 150'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Verify Source', exact: true })
    .click();
  await expect(
    page.getByRole('dialog').getByRole('img', { name: 'Page 1 of b.pdf' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close source' }).click();
  await page.getByLabel('Display units').selectOption('source:ug/L');
  await expect(
    page.getByRole('button', { name: 'Inspect source for 2025-03-01' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Inspect source for 2025-06-01' }),
  ).toHaveCount(0);
  await nav(page, 'Doctor Brief').click();
  await expect(
    page.getByText(/Could we discuss the change in my Ferritin/),
  ).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('LabLens-appointment-brief.pdf');
  expect(
    (await readFile(await download.path())).subarray(0, 5).toString(),
  ).toBe('%PDF-');
  await page.reload();
  await expect(
    page.getByText(/Could we discuss the change in my Ferritin/),
  ).toBeVisible();
  await nav(page, 'Privacy Center').click();
  const dataEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export measurements' }).click();
  const data = JSON.parse(
    await readFile(await (await dataEvent).path(), 'utf8'),
  );
  expect(data.reports.length).toBe(3);
  expect(JSON.stringify(data)).not.toContain('FIXTURE-123');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete a.pdf' }).click();
  await expect(page.getByText('2 stored reports')).toBeVisible();
  await page.getByRole('button', { name: 'Delete all health data' }).click();
  await expect(page.getByText('0 stored reports')).toBeVisible();
  await page.reload();
  await expect(page.getByText('0 stored reports')).toBeVisible();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('fictional patient exercises triage, dual axes, sources and one-page export', async ({
  page,
}) => {
  await page.goto('/workspace/#demo');
  await page.getByRole('button', { name: 'Load Demo Data' }).click();
  await expect(page.getByText(/Demo patient loaded/)).toBeVisible();
  await nav(page, 'Silent Drift').click();
  await expect(
    page.getByText('Fictional demo data', { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('tbody').getByText('Vitamin D (25-OH)', { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('tbody').getByText('Ferritin', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Out of range/ }).click();
  await expect(
    page.locator('tbody').getByText('ALT', { exact: true }),
  ).toBeVisible();
  await nav(page, 'Health Timeline').click();
  await page
    .getByLabel('Biomarker', { exact: true })
    .selectOption('Vitamin D (25-OH)');
  await page.getByLabel('Compare with').selectOption('Ferritin');
  await expect(page.getByText(/Ferritin.*right axis/)).toBeVisible();
  await page
    .getByRole('button', { name: 'Inspect Ferritin source for 2026-09-14' })
    .click();
  await expect(
    page
      .getByRole('dialog')
      .locator('.source-evidence pre')
      .getByText(/Ferritin.*65.*ng\/mL/),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Verify Source', exact: true })
    .click();
  await expect(
    page.getByRole('dialog').locator('img[alt^="Page 1 of Harbor"]'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close source' }).click();
  await nav(page, 'Doctor Brief').click();
  await expect(
    page.getByRole('table').getByText('55 nmol/L', { exact: false }),
  ).toBeVisible();
  const printPdf = await page.pdf({ preferCSSPageSize: true });
  expect(printPdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  const pdf = await readFile(await (await downloadEvent).path());
  expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
  await page.getByLabel('Data workspace').selectOption('personal');
  await nav(page, 'Silent Drift').click();
  await expect(
    page.getByRole('heading', { name: 'No silent drift results' }),
  ).toBeVisible();
});

test('image-only PDF uses same-origin OCR and preserves the page', async ({
  page,
}) => {
  const external: string[] = [];
  page.on('request', (request) => {
    if (
      request.url().startsWith('http') &&
      !request.url().startsWith('http://127.0.0.1:4173/')
    )
      external.push(request.url());
  });
  await page.goto('/workspace/#upload');
  await page.getByRole('checkbox').check();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1500;
    canvas.height = 950;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1500, 950);
    ctx.fillStyle = 'black';
    ctx.font = '46px Arial';
    [
      'Laboratory: Scan Fixture',
      'Test Date: 2025-04-10',
      'Report Date: 2025-04-10',
      'Ferritin 86 ng/mL 30 - 150',
      'Hemoglobin 14.1 g/dL 12 - 16',
    ].forEach((item, i) => ctx.fillText(item, 65, 90 + i * 80));
    return canvas.toDataURL();
  });
  const pdf = new jsPDF();
  pdf.addImage(image, 'PNG', 15, 20, 180, 115);
  await page.locator('input[type=file]').setInputFiles({
    name: 'scanned.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf.output('arraybuffer')),
  });
  await expect(page.getByText('1 PDF is ready to review.')).toBeVisible({
    timeout: 65000,
  });
  await nav(page, 'My Reports').click();
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await expect(page.getByText('OCR was used.', { exact: false })).toBeVisible();
  await expect(page.locator('input[value=Ferritin]')).toBeVisible();
  expect(external).toEqual([]);
});

test('landing and workspace navigate on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await expect(
    page.getByRole('heading', {
      name: 'Clarity Between Appointments.',
    }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(393);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'How It Works', exact: true }).click();
  await expect(page).toHaveURL(/#how$/);
  await page.getByRole('link', { name: 'Get Started' }).click();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await nav(page, 'Privacy Center').click();
  await expect(
    page.getByRole('heading', { name: 'Privacy Center', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(393);
});

test('three-page fixture is extracted and its original source page renders', async ({
  page,
}, testInfo) => {
  await page.goto('/workspace/#upload');
  await page.getByRole('checkbox').check();
  await expect(
    page.getByRole('button', { name: 'Choose PDF files' }),
  ).toBeEnabled();
  const pdf = new jsPDF();
  for (let i = 0; i < 3; i++) {
    if (i) pdf.addPage();
    pdf.text(
      [
        'Laboratory: Three Page Fixture',
        'Test Date: 2025-05-10',
        'Source report test fixture',
        [
          'Hemoglobin 13.8 g/dL 12 - 16',
          'Ferritin 85 ng/mL 30 - 150',
          'TSH 2.1 mIU/L 0.4 - 4.0',
        ][i],
      ],
      15,
      20,
    );
  }
  const start = performance.now();
  await page.locator('input[type=file]').setInputFiles({
    name: 'three-pages.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(pdf.output('arraybuffer')),
  });
  await expect(page.getByText('1 PDF is ready to review.')).toBeVisible();
  await nav(page, 'My Reports').click();
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('button', { name: 'Page 3', exact: true }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('img', { name: 'Page 3 of three-pages.pdf' }),
  ).toBeVisible();
  const elapsed = performance.now() - start;
  console.log(
    'Three-page text fixture, upload through page-3 preview: ' +
      Math.round(elapsed) +
      ' ms',
  );
  testInfo.annotations.push({
    type: 'benchmark',
    description:
      Math.round(elapsed) + ' ms for upload, extraction and page-3 preview',
  });
});

test('optional extraction sends reviewed text only and rejects unmatched citations', async ({
  page,
}) => {
  await page.goto('/workspace/#upload');
  await page.getByRole('checkbox').check();
  await expect(
    page.getByRole('button', { name: 'Choose PDF files' }),
  ).toBeEnabled();
  await page
    .locator('input[type=file]')
    .setInputFiles(pdfFixture('ai-test.pdf', '2025-05-10', 84));
  await expect(page.getByText('1 PDF is ready to review.')).toBeVisible();
  await nav(page, 'My Reports').click();
  await page.getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByText('Optional Gemini extraction', { exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Send reviewed text/ }),
  ).toBeDisabled();
  let received = false;
  await page.route('**/api/extract', async (route) => {
    const body = route.request().postDataJSON();
    expect(JSON.stringify(body)).not.toContain('FIXTURE-123');
    expect(body.pages[0].text).toContain('Ferritin');
    received = true;
    await route.fulfill({
      json: {
        collectionDate: '2025-05-10',
        laboratory: 'Workflow Fixture',
        measurements: [
          {
            name: 'Fake measurement',
            value: 999,
            unit: 'mg/dL',
            low: null,
            high: null,
            qualifier: null,
            page: 1,
            snippet: 'Fake measurement 999 mg/dL',
          },
        ],
      },
    });
  });
  await page.getByRole('checkbox', { name: /consent to sending/ }).check();
  await page.getByRole('button', { name: /Send reviewed text/ }).click();
  await expect(page.getByText(/No suggestions could be matched/)).toBeVisible();
  expect(received).toBe(true);
  await expect(page.locator('input[value=Ferritin]')).toBeVisible();
});
