<p align="center"><img src="app/icon.svg" width="64" height="64" alt=""></p>

<h1 align="center">LabLens</h1>
<p align="center"><strong>Clarity Between Appointments</strong></p>
<p align="center">Turn blood-test PDFs into a timeline you can trace back to the original reports. See what changed and bring better questions to your next appointment.</p>

<p align="center"><a href="#quick-start">Quick start</a> · <a href="#try-the-demo">Try the demo</a> · <a href="#how-silent-drift-works">Silent Drift</a> · <a href="#privacy-and-data">Privacy</a></p>

![LabLens landing page showing a fictional ferritin result falling from 100 to 65 ng/mL across three visits](docs/images/landing.png)

## What you can do

| Step | What LabLens does |
| --- | --- |
| **Import reports** | Drop in multiple blood-test PDFs. LabLens extracts text locally with PDF.js and uses English OCR for pages with little or no text. |
| **Verify the results** | Review extracted dates, values, units and reference intervals. Open the original page and correct or add measurements before including the report in analysis. |
| **Compare visits** | Plot compatible readings in a common unit, switch to original units, or overlay a second biomarker on its own axis. Chart points open their source evidence. |
| **Review the changes** | See out-of-range results, possible Silent Drift, and stable readings in one view. LabLens separately identifies insufficient history and incompatible results. |
| **Prepare for an appointment** | Preview, print or download a one-page Doctor Brief with a report timeline, original values, key changes and questions based on your results. |

## Quick start

Use Node.js 22.13 or newer and a current browser.

```sh
git clone https://github.com/kushagraks-io/lablens.git
cd lablens
npm ci
npm run dev
```

Open [LabLens locally](http://localhost:3000). Choose **Get Started** to open the workspace. The default browser workflow requires no account or API key.

## Try the demo

1. Click **Load Demo Data** in the workspace. Three fictional reports span July 2025 to September 2026.
2. Open **Silent Drift**. The demo shows vitamin D and ferritin moving toward their lower boundaries, stable markers, and an ALT result above its sample lab’s interval.
3. In **Health Timeline**, select **Vitamin D (25-OH)** and compare it with **Ferritin**. Click either line’s data points to inspect the reported value, lab, source snippet and original page.
4. Open **Doctor Brief** to see how those results become a one-page appointment summary.

![LabLens Health Timeline comparing fictional vitamin D and ferritin results on two axes with a shaded reference interval](docs/images/health-timeline.png)

<details>
<summary>Preview the one-page Doctor Brief</summary>

![A fictional Doctor Brief showing the report timeline, key changes, original results and questions for a clinician](docs/images/doctor-brief.png)

</details>

## How Silent Drift works

Silent Drift compares the first and latest verified, comparable readings on different dates. The latest reading must stay within its lab’s reported interval and close **at least 20% of the original distance** to the relevant boundary of that interval. You can raise the threshold in **Settings**.

In the fictional ferritin example, the result falls from **100 to 65 ng/mL** and the latest lab reports an interval of **30–150 ng/mL**. The result declined **35%**, while its distance to the lower boundary fell from **70 to 35 ng/mL**, closing **50%** of the original gap. LabLens reports those two percentages separately.

The normalization registry covers 25 routine biomarker entries. It applies documented conversions to compatible results while keeping the original value, unit and reference interval attached to each reading. [Labcorp SI conversion table](https://www.labcorp.com/test-menu/resources/si-unit-conversion-table) · [NIH vitamin D fact sheet](https://ods.od.nih.gov/pdf/factsheets/vitamind-consumer.pdf#page=2) · [NGSP–IFCC equation](https://ngsp.org/ifccngsp.asp)

> LabLens provides informational trend analysis and consultation preparation. It does not diagnose, treat, or replace professional medical advice.

## Privacy and data

- **Default processing and storage.** PDFs, extracted text and measurements are processed in your browser and saved in its IndexedDB. The host serves the application and worker files. Browser extensions, shared-device access or clearing site data can affect your records.
- **Your controls.** **Privacy Center** previews text with common identifiers masked, exports records, and deletes a single report or all local health data. Review scrubbed text before sharing it.
- **Import limits.** Files can be up to 20 MB and 30 pages. Password protection and unusual layouts can require manual review or prevent extraction. Supported originals remain available after a failed extraction so you can download or retry them.

### Optional Gemini extraction

Gemini is an opt-in alternative during review. The optional loopback server requires `GEMINI_API_KEY` and `GEMINI_MODEL` as **server environment variables**. Choose a model that supports structured outputs.

```sh
npm run build
# Set GEMINI_API_KEY and GEMINI_MODEL in your terminal environment first.
LABLENS_PORT=4174 npm run start:ai
```

Open the [local Gemini-enabled preview](http://127.0.0.1:4174). In a personal report’s review panel, expand **Optional Gemini extraction**. Edit and approve the text for that attempt. The configured server sends only the reviewed text and page numbers to Google. Proposed measurements must match a cited line in the reviewed text and the local original, and they still require manual verification. The supplied proxy is intended for a local demo. A hosted proxy needs its own authentication and privacy review. [Gemini Structured Outputs](https://ai.google.dev/gemini-api/docs/structured-output)

## Project structure

| Area | Stack and source |
| --- | --- |
| Interface | Next.js App Router, React, TypeScript and Lucide in [`app/`](app/) and [`components/`](components/) |
| PDF ingestion and storage | PDF.js, Tesseract.js, Zod and Dexie in [`services/`](services/) |
| Analytics | Deterministic parsing, normalization and drift rules in [`engines/`](engines/) |
| Charts and print | Recharts and jsPDF in [`components/chart.tsx`](components/chart.tsx) and [`services/export.ts`](services/export.ts) |
| Demo and tests | Fictional reports in [`data/`](data/), with Vitest and Playwright checks in [`tests/`](tests/) |

### Build and verify

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite covers PDF extraction and OCR, report correction, source previews, chart overlays, one-page print and PDF export, mobile navigation, deletion, and consent for mocked Gemini extraction.

### Deploy the static app

```sh
npm run build
npm run start -- --listen tcp://127.0.0.1:4173
```

The production build is written to `out/`. Serve it at the root of an HTTPS origin with directory indexing for `/workspace/`. Keep the bundled PDF and OCR workers under `/engine/` on the same origin. [Next.js static export guide](https://nextjs.org/docs/app/guides/static-exports)
