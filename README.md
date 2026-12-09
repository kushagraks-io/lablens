# LabLens

LabLens turns blood-test PDFs into a source-linked trend timeline. It includes a local workspace, Triage, a dual-axis Trend Canvas, and a one-page Doctor Prep Brief.

## Start

Use Node.js 22 or newer and a current browser.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Load Demo Data**. Three explicitly fictional reports cover July 2025 to September 2026 and show Vitamin D and ferritin Silent Drift, stable biomarkers, an ALT result outside the sample interval, and cross-lab unit normalization. Demo PDFs are generated from the same fixtures that populate the report records.

For personal reports, open **Upload Reports**, grant local processing permission, and select or drop PDFs. Check measurements against their sources in **My Reports** before marking them verified. **Health Timeline** compares markers, and **Doctor Brief** previews and exports the appointment summary.

## Build and deploy

```sh
npm run build
npm run start -- --listen tcp://127.0.0.1:4173
```

The static build lives in `out/`. Deploy it to a static HTTPS host at the origin root. Preserve directory indexing for `/workspace/` and the same-origin worker assets in `/engine/`. The browser mode requires no API key. [Next.js static export documentation](https://nextjs.org/docs/app/guides/static-exports)

The application extends the existing Next.js, React, TypeScript, Recharts and Dexie workspace. The suggested admin starters were reviewed for compatibility. The existing workspace already provided routing, interaction, PDF verification and local storage. [OrbynAdmin](https://github.com/masondevx/orbynadmin) · [Kiranism starter](https://github.com/Kiranism/next-shadcn-dashboard-starter) · [ShadcnStore starter](https://github.com/shadcnstore/shadcn-dashboard-landing-template)

## Optional Gemini extraction

The local PDF.js and Tesseract pipeline is the default. To enable Gemini Structured Outputs, supply a Google Gemini API key and a model that supports JSON Schema as **server environment variables**, then run the optional loopback server. The model is explicit so availability can be checked against the account and region.

```sh
npm run build
# Set GEMINI_API_KEY and GEMINI_MODEL in your terminal environment.
LABLENS_PORT=4174 npm run start:ai
```

Open [http://127.0.0.1:4174](http://127.0.0.1:4174). In a personal report’s review panel, expand **Optional Gemini extraction**. Local masking removes common identifier lines and formats. Review the editable text for remaining identifiers and approve the request for that one attempt. Only the displayed text and page numbers go to the loopback proxy and Google. The key stays in the server process. The response is validated, each proposed measurement must cite a matching line in a reviewed page and the local original, and suggestions remain subject to manual verification. Failure leaves the original and local extraction available, and the request can be retried.

The supplied proxy binds to loopback and is intended for a local demo. A hosted proxy would require its own authenticated deployment and operational privacy review. [Gemini Structured Outputs documentation](https://ai.google.dev/gemini-api/docs/structured-output)

## Analysis and privacy

- Normalization covers 25 routine biomarker entries across blood counts, thyroid, lipid, liver, kidney, glycemic, and vitamin or mineral results. The app retains raw and normalized units and maps two-sided intervals to a 0–100% position. Values beyond an interval can have positions below 0% or above 100%. [Labcorp conversion table](https://www.labcorp.com/test-menu/resources/si-unit-conversion-table) · [NIH Vitamin D fact sheet](https://ods.od.nih.gov/pdf/factsheets/vitamind-consumer.pdf#page=2) · [NGSP–IFCC equation](https://ngsp.org/ifccngsp.asp)
- Silent Drift compares the first and last comparable readings on distinct dates. A latest result within the supplied interval qualifies when it has closed at least 20% of the starting distance to the applicable boundary of that interval. The reported change in biomarker value is a separate percentage. Users can raise the threshold in Settings. There are also explicit states for out-of-range results, stable measurements, incompatible units, and insufficient history.
- PDF files, source pages, reports and preferences live in browser IndexedDB. Privacy Center provides local export, masking preview, individual deletion, and clear-all. The profile is local personalization. It grants no password protection or device synchronization.
- Text extraction is designed for common lab layouts. Sparse text pages use local English OCR. PDFs are limited to 20 MB and 30 pages. Unsupported or password-protected files can fail extraction and remain available for download or retry after validation. Compare the extracted values with the original.
- LabLens provides informational trend analysis and consultation preparation. It does not diagnose, treat, or replace professional medical advice.

## Verification

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

The browser suite covers real PDF extraction, same-origin OCR, source preview, normalized overlay, triage, report correction, one-page export and printing, mobile navigation, data export and deletion. It also checks consent and source grounding through a mocked Gemini response. The three-page standard text fixture reports elapsed time from file selection through original page rendering. Timing reflects the local fixture and browser.
