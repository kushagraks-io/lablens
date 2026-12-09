'use client';

import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  FileStack,
  Menu,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { Identity } from './identity';
import { TrendChart } from './chart';
import { demoSeries } from '../data/demo';
import { format, signed } from '../engines/trends';

const problems = [
  [
    'Scattered records',
    'Reports from different labs can be hard to bring together.',
  ],
  [
    'Binary flags',
    'A normal or abnormal label tells you little about how a result has changed.',
  ],
  [
    'Gradual changes',
    'A steady shift can stay inside the lab’s reference interval.',
  ],
  [
    'Rushed appointments',
    'Spend less of your visit looking through old reports.',
  ],
];
const pillars = [
  [
    'Local privacy scrubbing',
    'Process PDFs and scanned pages in your browser. Review a scrubbed text preview and control what you export.',
  ],
  [
    'Cross-lab normalization',
    'Compare compatible measurements across labs with documented conversions. Keep the original values and ranges in sight.',
  ],
  [
    'Silent drift detection',
    'See sustained changes that can happen inside a lab’s reference interval, with the source behind every result.',
  ],
];
const steps = [
  [Upload, 'Upload reports', 'Drop in PDFs from different visits or labs.'],
  [
    ScanLine,
    'Extract biomarkers',
    'Review the values LabLens finds and correct them from the source.',
  ],
  [
    SlidersHorizontal,
    'Align units',
    'Compare compatible results on a shared scale.',
  ],
  [
    Activity,
    'Explore trends',
    'See your measurements in date order and inspect each result.',
  ],
  [
    CalendarDays,
    'Prepare for a visit',
    'Bring a focused brief and questions to discuss.',
  ],
] as const;
const faqs = [
  [
    'Where do my reports go?',
    'LabLens reads and stores your original reports in this browser. If you explicitly enable and use optional Gemini processing, only the scrubbed text you approve is sent.',
  ],
  [
    'Can LabLens diagnose a condition?',
    'LabLens organizes results and describes changes in the measurements you verify. A qualified healthcare professional can interpret them in your clinical context.',
  ],
  [
    'Does it work with scanned PDFs?',
    'Yes. LabLens uses English OCR for pages without a useful text layer. Check the extracted rows against the original image before approving them.',
  ],
  [
    'Can I try it without uploading my data?',
    'Yes. Load three fictional PDF reports in the workspace to explore verification, trend charts and the appointment brief.',
  ],
  [
    'Can I take my data with me?',
    'Yes. The Privacy Center exports measurements and lets you download original PDFs individually. Doctor Brief exports a print-ready PDF.',
  ],
];

const samples = [demoSeries[1], demoSeries[2], demoSeries[0]];

function ProductPreview({ large = false }: { large?: boolean }) {
  const [selected, setSelected] = useState(0);
  const item = samples[selected];
  const latest = item.points.at(-1)!;
  return (
    <div className="product-preview">
      <div className="preview-top">
        <span>Lab report history</span>
        <small>Fictional data</small>
      </div>
      <div className="preview-main">
        {large && (
          <div className="pills">
            {samples.map((series, i) => (
              <button
                key={series.name}
                type="button"
                className={selected === i ? 'selected' : ''}
                aria-pressed={selected === i}
                onClick={() => setSelected(i)}
              >
                {series.name}
              </button>
            ))}
          </div>
        )}
        <div className="preview-reading">
          <div>
            <span>{item.name}</span>
            <strong>
              {format(latest.value)} <small>{item.unit}</small>
            </strong>
          </div>
          <div className="preview-comparison">
            <strong>{signed(item.percent)}</strong>
            <small>since the first reading</small>
          </div>
        </div>
        <TrendChart compact={!large} data={item.points} unit={item.unit} />
        <div className="preview-legend">
          <span>
            <i /> Measured result
          </span>
          <span>
            <i /> Sample reference interval
          </span>
        </div>
      </div>
      {!large && (
        <div className="preview-finding">
          <span className="finding-dot" aria-hidden="true" />
          <div>
            <strong>A sustained decrease</strong>
            <p>
              Ferritin fell at each visit. The latest result is within the lab’s
              sample interval.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Landing() {
  const [menu, setMenu] = useState(false);
  return (
    <>
      <header className="site-head" id="home">
        <div className="site-width header-inner">
          <Identity />
          <button
            className="icon-button mobile-trigger"
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-label={menu ? 'Close menu' : 'Open menu'}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav
            className={menu ? 'site-nav open' : 'site-nav'}
            aria-label="Main navigation"
          >
            <a href="#home" onClick={() => setMenu(false)}>
              Home
            </a>
            <a href="#how" onClick={() => setMenu(false)}>
              How It Works
            </a>
            <a href="#features" onClick={() => setMenu(false)}>
              Features
            </a>
            <a href="#privacy" onClick={() => setMenu(false)}>
              Privacy
            </a>
            <a className="mobile-sign-in" href="/workspace/#signin">
              Sign In
            </a>
          </nav>
          <div className="head-actions">
            <a className="sign-in" href="/workspace/#signin">
              Sign In
            </a>
            <a className="button primary small" href="/workspace/">
              Get Started <ArrowUpRight size={17} />
            </a>
          </div>
        </div>
      </header>
      <main>
        <section className="hero site-width">
          <div className="hero-copy">
            <h1>
              Clarity Between <em>Appointments.</em>
            </h1>
            <p>
              Bring blood test PDFs from different labs together and see how
              your results change from visit to visit.
            </p>
            <div className="hero-actions">
              <a className="button primary" href="/workspace/">
                Analyze Your Reports <ArrowRight size={19} />
              </a>
              <a className="button secondary" href="#how">
                See How It Works <ChevronDown size={17} />
              </a>
            </div>
          </div>
          <div className="hero-art">
            <ProductPreview />
          </div>
        </section>
        <div className="trust">
          <div className="site-width trust-grid">
            <div>
              <ShieldCheck />
              <span>
                <strong>Runs in your browser</strong>
                <small>No account required</small>
              </span>
            </div>
            <div>
              <FileStack />
              <span>
                <strong>Multiple reports, one view</strong>
                <small>Compare results across labs</small>
              </span>
            </div>
            <div>
              <Activity />
              <span>
                <strong>Results linked to their sources</strong>
                <small>Open the original report page</small>
              </span>
            </div>
          </div>
        </div>
        <section className="site-width section intro" id="features">
          <h2>See the changes a single report can miss</h2>
          <div className="problem-grid">
            {problems.map(([title, text]) => (
              <article className="card" key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
          <div className="pillar-grid">
            {pillars.map(([title, text]) => (
              <article className="pillar" key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="demo-band">
          <div className="site-width demo-layout">
            <div>
              <div className="overline">Try the demo</div>
              <h2>Follow a result across visits</h2>
              <p>
                Switch biomarkers to compare three fictional lab reports. In
                this example, ferritin falls from 100 to 65 ng/mL over three
                readings within the latest sample interval.
              </p>
              <a className="button primary" href="/workspace/#demo">
                Load Demo Data <ArrowRight size={19} />
              </a>
            </div>
            <ProductPreview large />
          </div>
        </section>
        <section className="site-width section" id="how">
          <div className="overline">How it works</div>
          <h2>From PDFs to appointment prep</h2>
          <div className="step-grid">
            {steps.map(([Icon, title, text]) => (
              <article key={title}>
                <span>
                  <Icon size={22} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="site-width section privacy-section" id="privacy">
          <div className="privacy-box">
            <div className="overline">Privacy and security</div>
            <h2>Your reports stay on your device</h2>
            <p>
              You decide when LabLens processes your reports and when to export
              or delete them. Browser storage is accessible through the device
              and browser profile you use.
            </p>
            <ul>
              {[
                'PDF and OCR processing in your browser',
                'IndexedDB storage for reports and results',
                'Individual report and full workspace deletion',
                'Explicit consent before optional Gemini processing',
              ].map((line) => (
                <li key={line}>
                  <Check size={17} />
                  {line}
                </li>
              ))}
            </ul>
            <a href="/workspace/#privacy">
              Open Privacy Center <ArrowUpRight size={16} />
            </a>
          </div>
          <div className="benefit">
            <h3>Bring better questions to your appointment</h3>
            <p>
              Bring a timeline of verified measurements, notice changes over
              time, and use the appointment brief to discuss them with your
              clinician.
            </p>
          </div>
        </section>
        <section className="site-width section faq">
          <h2>Frequently asked questions</h2>
          <div>
            {faqs.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <ChevronDown size={19} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="site-width final-cta">
          <div>
            <h2>Understand your lab results over time</h2>
            <p>Start with your own PDFs or explore the fictional demo.</p>
          </div>
          <a className="button primary" href="/workspace/">
            Analyze Your Reports <ArrowRight size={19} />
          </a>
        </section>
      </main>
      <footer className="site-width site-foot">
        <Identity />
        <p>For information and appointment preparation.</p>
        <a href="#privacy">
          Privacy <ArrowUpRight size={15} />
        </a>
      </footer>
    </>
  );
}
