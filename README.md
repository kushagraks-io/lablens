<div align="center">

# LabLens

**Clarity Between Appointments**

[![Live Demo on Netlify](https://img.shields.io/badge/Live_Demo-Netlify-10463A?style=for-the-badge&logo=netlify&logoColor=white)](https://lablens-01.netlify.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16-171B2C?style=for-the-badge&logo=nextdotjs)](./app/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](./engines/)
[![Recharts](https://img.shields.io/badge/Charts-Recharts-177963?style=for-the-badge)](./components/chart.tsx)
[![IndexedDB](https://img.shields.io/badge/Storage-IndexedDB-4D6858?style=for-the-badge)](./services/storage.ts)

*A browser-based workspace for organizing blood-test PDFs, comparing verified results across visits, and preparing questions for your next appointment.*

[Live Demo](https://lablens-01.netlify.app/) · [Walkthrough](#live-demo--2-minute-walkthrough) · [Architecture](#system-architecture) · [Deployment](#deployment)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Live Demo & 2-Minute Walkthrough](#live-demo--2-minute-walkthrough)
- [Tech Stack](#tech-stack)
- [System Architecture](#system-architecture)
- [Installation & Setup](#installation--setup)
- [Environment Variables](#environment-variables)
- [Testing & Verification](#testing--verification)
- [Project Structure](#project-structure)
- [Documentation Index](#documentation-index)
- [Privacy, Data Provenance & Safety](#privacy-data-provenance--safety)
- [Deployment](#deployment)
- [Roadmap](#roadmap)

---

## Overview

Blood-test results often arrive in separate PDFs from different labs. LabLens brings those reports together so you can see how a measurement changed, compare compatible results, and check each point against its source.

- **From PDF to timeline.** Import several reports, review the extracted values, and verify them before they enter the analysis.
- **Changes between visits.** Compare results in their original units or on a common scale. Silent Drift flags movement toward a reported boundary while the latest result remains within range.
- **Appointment preparation.** Turn your report history into a one-page Doctor Brief with key changes and questions to discuss.

![LabLens landing page with a fictional ferritin trend](docs/images/landing.png)

---

## Key Features

### 1. Report Import & Verification

- **Multiple PDFs.** Drop in lab reports and track extraction progress. PDF.js reads text in the browser, with English OCR for pages that contain little or no text.
- **Source-linked results.** Review dates, units, reference intervals, and extracted values. Open the original page or correct a measurement before verifying it.

### 2. Health Timeline & Silent Drift

- **Cross-lab normalization.** Compare 25 supported biomarker entries using documented conversions. Each reading keeps its source value, unit, and interval.
- **Interactive chart.** Filter by date, switch between original and normalized units, or overlay a second biomarker on its own axis. Click a point to inspect its source.
- **Explainable trends.** Silent Drift compares the first and latest verified, comparable readings on different dates. The latest reading must stay within the lab’s reported interval and close at least 20% of its original distance to the relevant boundary. You can raise the threshold in Settings.

For example, fictional ferritin falls from **100 to 65 ng/mL** against a latest interval of **30–150 ng/mL**. That is a **35% drop in value** and a **50% reduction in distance to the lower boundary**.

### 3. Doctor Brief

- Generate a one-page summary with the report timeline, original measurements, and changes worth discussing.
- Preview, print, or download the brief as a PDF.

### 4. Privacy Center

- Manage browser-local reports, preview text with common identifiers masked, and export or delete your records.
- Use optional Gemini extraction from the local server only after reviewing and approving the text for that request.

---

## Live Demo & 2-Minute Walkthrough

**Production site** · [lablens-01.netlify.app](https://lablens-01.netlify.app/)

1. **Load the fictional reports.** Open the [demo workspace](https://lablens-01.netlify.app/workspace/#demo) and select **Load Demo Data**. The three reports span July 2025 to September 2026.
2. **Open Silent Drift.** Vitamin D and ferritin move toward their lower boundaries. The same dataset includes stable results and a fictional ALT measurement above its lab’s stated interval.
3. **Compare two biomarkers.** In **Health Timeline**, select **Vitamin D (25-OH)** and compare it with **Ferritin**. Click a data point to inspect the source snippet and original page.
4. **Open Doctor Brief.** Preview the one-page summary and try the print or PDF export.

![Health Timeline comparing fictional vitamin D and ferritin readings on two axes](docs/images/health-timeline.png)

<details>
<summary>Preview a fictional Doctor Brief</summary>

![One-page Doctor Brief showing a fictional report timeline, measurements, and questions for a clinician](docs/images/doctor-brief.png)

</details>

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js App Router, React, TypeScript, Lucide |
| **Document Processing** | PDF.js, Tesseract.js, Zod |
| **Browser Storage** | IndexedDB via Dexie |
| **Analytics & Export** | Deterministic TypeScript rules, Recharts, jsPDF |
| **Optional Extraction** | Node.js loopback proxy and Gemini Structured Outputs |
| **Testing & Hosting** | Vitest, Playwright, Netlify static hosting |

---

## System Architecture

```mermaid
flowchart LR
  PDF["Lab report PDF"] --> READ["PDF.js and local OCR"]
  READ --> REVIEW["Review and verify measurements"]
  REVIEW --> DB[("Browser IndexedDB")]
  DB --> RULES["Unit normalization and drift rules"]
  RULES --> TIMELINE["Health Timeline and Silent Drift"]
  RULES --> BRIEF["Printable Doctor Brief"]
  READ -. "Optional: review and approve masked text" .-> GEMINI["Loopback proxy and Gemini"]
  GEMINI -. "Source-matched suggestions" .-> REVIEW
```

The static host serves the app and its worker files. In the default workflow, the browser reads and stores the reports and runs the trend calculations.

---

## Installation & Setup

### Prerequisites

- Node.js 22.13 or newer
- A current browser
- Repository access to clone from GitHub

### 1. Start the web app

```bash
git clone https://github.com/kushagraks-io/lablens.git
cd lablens
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The default workflow requires no account or API key.

### 2. Enable optional Gemini extraction

Set the variables below in your server environment, build the app, and start the loopback proxy.

```bash
npm run build
LABLENS_PORT=4174 npm run start:ai
```

Open the [local Gemini-enabled preview](http://127.0.0.1:4174). In a personal report’s review panel, expand **Optional Gemini extraction**, review the editable text, and approve the request. The proxy sends only the approved text and page numbers. Suggestions must match a cited source line and still require verification. [Gemini Structured Outputs](https://ai.google.dev/gemini-api/docs/structured-output)

---

## Environment Variables

These apply to the optional local Gemini proxy. Keep credentials in the server environment.

| Variable | Purpose | Default |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server-side API key | Required to enable the proxy |
| `GEMINI_MODEL` | Model that supports structured outputs | Required to enable the proxy |
| `LABLENS_PORT` | Local proxy port | `4173` |

---

## Testing & Verification

```bash
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Browser tests cover PDF extraction, OCR, report correction, source previews, two-marker overlays, one-page print and PDF export, mobile navigation, local data deletion, and consent for mocked Gemini extraction.

---

## Project Structure

```text
lablens/
├── app/             # Landing page, workspace routes, and styles
├── components/      # Report review, charts, source drawer, and workspace UI
├── data/            # Fictional demo reports and PDF fixtures
├── docs/images/     # Screenshots with fictional demo data
├── engines/         # Parsing, unit normalization, and Silent Drift rules
├── scripts/         # Worker asset setup and optional local Gemini server
├── services/        # Ingestion, storage, and Doctor Brief export
├── tests/           # Unit and browser workflow tests
└── types/           # Report, measurement, and preference types
```

---

## Documentation Index

- [Demo walkthrough](#live-demo--2-minute-walkthrough) · What to try in the hosted app
- [System architecture](#system-architecture) · How reports, extraction, and analytics connect
- [Silent Drift rules](engines/drift.ts) and [normalization registry](engines/normalization.ts) · Calculations and conversion provenance
- [Extraction schema](services/ai-schema.mjs) and [local Gemini proxy](scripts/ai-server.mjs) · Optional extraction contract and server
- [Deployment](#deployment) · Static hosting instructions

---

## Privacy, Data Provenance & Safety

- **Fictional demo data.** The sample reports and README screenshots use synthetic measurements. Demo PDFs are generated from the same fixtures as the displayed results.
- **Browser-local records.** Personal PDFs and results are stored in IndexedDB in the active browser profile. Shared-device access, browser extensions, or clearing site data can affect those records.
- **Consent-gated extraction.** The optional Gemini path requires review of the text and explicit consent for each request. Local masking can miss identifiers.
- **Import limits.** PDFs can be up to 20 MB and 30 pages. Unusual layouts or password protection can prevent extraction. Check the original report before verifying a result.

> LabLens provides informational trend analysis and consultation preparation. It does not diagnose, treat, or replace professional medical advice.

---

## Deployment

The live site is hosted on [Netlify](https://lablens-01.netlify.app/). For a static deployment, run `npm run build` and publish the generated `out/` directory. Serve it at the root of an HTTPS origin, keep `/workspace/` available as a directory index, and serve the `/engine/` worker assets on the same origin. [Next.js static export guide](https://nextjs.org/docs/app/guides/static-exports)

To preview the production build locally:

```bash
npm run build
npm run start -- --listen tcp://127.0.0.1:4173
```

---

## Roadmap

- Improve extraction for multi-column reports and add more OCR languages.
- Expand the normalization registry as additional unit conversions are reviewed.
- Add coverage for more report layouts and reference-interval formats.
