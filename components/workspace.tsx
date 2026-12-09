'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Bell,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  ChartNoAxesCombined,
  Check,
  ClipboardList,
  Database,
  Download,
  FileStack,
  FileText,
  FlaskConical,
  History,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  Printer,
  Settings2,
  ShieldCheck,
  Trash2,
  TrendingDown,
  Upload,
  X,
} from 'lucide-react';
import { Identity } from './identity';
import { TrendChart } from './chart';
import { Badge, Dates, Explorer, isNotable, MarkerTable } from './insights';
import { Review } from './review';
import { downloadBlob, SourceDialog } from './source';
import { analyze, format } from '../engines/trends';
import { redact } from '../engines/parser';
import { demoReports } from '../data/demo';
import { db } from '../services/storage';
import { ingest, validatePdf } from '../services/ingestion';
import { buildBrief } from '../services/brief';
import { downloadBrief } from '../services/export';
import {
  defaults,
  type Measurement,
  type Preferences,
  type Report,
} from '../types/labs';

import { Canvas } from './canvas';
import { Triage } from './triage';
import { MIN_DRIFT_THRESHOLD } from '../engines/drift';

const nav = [
  [
    'overview',
    'Overview',
    LayoutDashboard,
    'Your reports and verified results in one place.',
  ],
  [
    'upload',
    'Upload Reports',
    Upload,
    'Add blood test PDFs and review what LabLens extracts.',
  ],
  [
    'reports',
    'My Reports',
    FileStack,
    'Open the original report, correct extracted values, and keep track of verification.',
  ],
  [
    'explorer',
    'Biomarker Explorer',
    FlaskConical,
    'Find a biomarker and trace its values back to the original reports.',
  ],
  [
    'timeline',
    'Health Timeline',
    CalendarDays,
    'Compare dated measurements across your reports.',
  ],
  [
    'drift',
    'Silent Drift',
    TrendingDown,
    'Review sustained changes and results outside supplied reference intervals.',
  ],
  [
    'brief',
    'Doctor Brief',
    ClipboardList,
    'Prepare notes and questions for your next appointment.',
  ],
  [
    'privacy',
    'Privacy Center',
    ShieldCheck,
    'Manage your locally stored reports, exports and processing permission.',
  ],
  [
    'settings',
    'Settings',
    Settings2,
    'Update your local preferences and trend thresholds.',
  ],
] as const;
type Section = (typeof nav)[number][0] | 'signin' | 'demo';
type QueueItem = {
  id: string;
  name: string;
  size: number;
  status: string;
  progress: number;
  reportId?: string;
  error?: string;
};
const when = (value?: string) =>
  value
    ? new Intl.DateTimeFormat('en', {
        dateStyle: 'medium',
        timeZone: 'UTC',
      }).format(new Date(value))
    : '—';
const fileSize = (bytes: number) =>
  bytes < 1024 ** 2
    ? format(bytes / 1024) + ' KB'
    : format(bytes / 1024 ** 2) + ' MB';
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

function currentSection(): Section {
  const hash = location.hash.slice(1);
  return hash === 'signin' ||
    hash === 'demo' ||
    nav.some((item) => item[0] === hash)
    ? (hash as Section)
    : 'overview';
}
function Empty({
  icon: Icon = FileStack,
  title,
  text,
  children,
}: {
  icon?: typeof FileStack;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={24} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}

export default function Workspace() {
  const [section, setSection] = useState<Section>('overview');
  const [reports, setReports] = useState<Report[]>([]);
  const [prefs, setPrefs] = useState(defaults);
  const [ready, setReady] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [topPanel, setTopPanel] = useState<'search' | 'notifications'>();
  const [query, setQuery] = useState('');
  const [dataMode, setMode] = useState<'personal' | 'demo'>('personal');
  const [reviewId, setReviewId] = useState('');
  const [markerName, setMarker] = useState('');
  const [dialog, setDialog] = useState<{
    report: Report;
    page: number;
    measurement?: Measurement;
  }>();
  const [notice, setNotice] = useState('');
  const [storageError, setStorageError] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function sync() {
      const next = currentSection();
      setSection(next);
      if (next === 'demo') setMode('demo');
    }
    try {
      if (sessionStorage.getItem('lablens-workspace') === 'demo')
        setMode('demo');
    } catch {
      /* The mode selector still works when session storage is restricted. */
    }
    sync();
    window.addEventListener('hashchange', sync);
    const watch = liveQuery(async () => ({
      all: await db.reports.orderBy('importedAt').reverse().toArray(),
      preferences: (await db.settings.get('preferences'))?.value ?? defaults,
    })).subscribe({
      next: ({ all, preferences }) => {
        setReports(all);
        setPrefs(preferences);
        setReady(true);
      },
      error: (err) => {
        setStorageError('Local storage is unavailable. ' + errorText(err));
        setReady(true);
      },
    });
    return () => {
      watch.unsubscribe();
      window.removeEventListener('hashchange', sync);
    };
  }, []);
  const navigate = (next: Section) => {
    setSection(next);
    setMobile(false);
    setTopPanel(undefined);
    setNotice('');
    if (next !== section) {
      if (next !== 'reports') setReviewId('');
      location.hash = next;
      window.scrollTo(0, 0);
    }
  };
  const openSource = (
    report: Report,
    page: number,
    measurement?: Measurement,
  ) => setDialog({ report, page, measurement });
  const activeReports = useMemo(() => {
    if (dataMode === 'personal')
      return reports.filter((report) => !report.demo);
    const current = reports.filter(
      (report) => report.demo && report.id.startsWith('demo-patient-v2-'),
    );
    return current.length ? current : reports.filter((report) => report.demo);
  }, [reports, dataMode]);
  const markers = useMemo(
    () => analyze(activeReports, prefs),
    [activeReports, prefs],
  );
  const notable = markers.filter(isNotable);
  const review = activeReports.find((report) => report.id === reviewId);
  const awaiting = activeReports.filter(
    (report) => report.status === 'Awaiting review',
  );
  const lastAnalysis = activeReports
    .map((report) => report.verifiedAt ?? '')
    .sort()
    .at(-1);
  const activeNav = nav.find((item) => item[0] === section);
  const choose = (name: string) => {
    setMarker(name);
    navigate('timeline');
  };
  const updatePrefs = async (patch: Partial<Preferences>) => {
    setNotice('');
    try {
      await db.transaction('rw', db.settings, async () => {
        const current = await db.settings.get('preferences');
        await db.settings.put({
          id: 'preferences',
          value: { ...(current?.value ?? defaults), ...patch },
          epoch: current?.epoch,
        });
      });
      setPrefs((prev) => ({ ...prev, ...patch }));
      return true;
    } catch (err) {
      setNotice(errorText(err));
      return false;
    }
  };
  async function changeConsent(consent: boolean) {
    const before = prefs.consent;
    setSavingConsent(true);
    setPrefs((previous) => ({ ...previous, consent }));
    if (!(await updatePrefs({ consent })))
      setPrefs((previous) => ({ ...previous, consent: before }));
    setSavingConsent(false);
  }
  const patchQueue = (id: string, patch: Partial<QueueItem>) =>
    setQueue((items) =>
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  async function addFiles(files: File[], demo: boolean) {
    if (busyRef.current || !files.length) return;
    if (!demo && !prefs.consent) {
      setNotice('Enable local processing before selecting reports.');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setNotice('');
    const jobs = files.map((file) => ({
      file,
      id: crypto.randomUUID(),
      name: file.name,
      size: file.size,
      status: 'Uploaded',
      progress: 0,
    }));
    setQueue((items) => [
      ...jobs.map(({ file: _file, ...job }) => job),
      ...items,
    ]);
    let added = 0;
    let existing = 0;
    try {
      const epoch = (await db.settings.get('preferences'))?.epoch;
      for (const job of jobs) {
        try {
          patchQueue(job.id, { status: 'Reading PDF' });
          const validated = await validatePdf(job.file, (ratio) =>
            patchQueue(job.id, { progress: ratio * 100 }),
          );
          if (await db.reports.where('hash').equals(validated.hash).first()) {
            existing++;
            patchQueue(job.id, {
              status: 'Duplicate',
              progress: 0,
              error: 'An identical PDF already exists in this browser.',
            });
            continue;
          }
          patchQueue(job.id, { status: 'Extracting', progress: 0 });
          const report = await ingest(job.file, validated, demo, (ratio) =>
            patchQueue(job.id, { progress: ratio * 100 }),
          );
          await db.transaction('rw', [db.reports, db.settings], async () => {
            const permissions = await db.settings.get('preferences');
            if (permissions?.epoch !== epoch)
              throw new Error(
                'Local health data was cleared while the PDF was processing.',
              );
            if (!demo && !permissions?.value.consent)
              throw new Error('Local processing permission was withdrawn.');
            await db.reports.add(report);
          });
          if (report.status === 'Awaiting review') added++;
          patchQueue(job.id, {
            status: report.status,
            progress: 100,
            reportId: report.id,
            error: report.status === 'Failed' ? report.warnings[0] : undefined,
          });
        } catch (err) {
          patchQueue(job.id, { status: 'Failed', error: errorText(err) });
        }
      }
      if (added)
        setNotice(
          added + (added === 1 ? ' PDF is' : ' PDFs are') + ' ready to review.',
        );
      else if (existing === jobs.length)
        setNotice('These PDFs are already in My Reports.');
      else
        setNotice(
          'No new reports were processed. Check the file statuses below.',
        );
    } catch (err) {
      for (const job of jobs)
        patchQueue(job.id, { status: 'Failed', error: errorText(err) });
      setNotice('Local storage could not be opened.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function retryReport(report: Report) {
    if (!report.file || busyRef.current) return;
    if (!prefs.consent) {
      setNotice('Enable local processing before retrying this report.');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setNotice('Retrying PDF extraction…');
    try {
      const file = new File([report.file], report.name, {
        type: 'application/pdf',
      });
      const validated = await validatePdf(file, () => {});
      const next = await ingest(file, validated, false, () => {});
      await db.transaction('rw', [db.reports, db.settings], async () => {
        if (!(await db.settings.get('preferences'))?.value.consent)
          throw new Error('Local processing permission was withdrawn.');
        if (
          !(await db.reports.update(report.id, {
            ...next,
            id: report.id,
            importedAt: report.importedAt,
          }))
        )
          throw new Error('The report was deleted before retry finished.');
      });
      setQueue((items) =>
        items.map((item) =>
          item.reportId === report.id
            ? {
                ...item,
                status: next.status,
                error: next.status === 'Failed' ? next.warnings[0] : undefined,
              }
            : item,
        ),
      );
      setNotice(
        next.status === 'Failed'
          ? 'Extraction still could not finish. ' + next.warnings[0]
          : 'Extraction finished. The report is ready for review.',
      );
    } catch (error) {
      setNotice(errorText(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function loadDemo() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await db.transaction('rw', db.reports, async () => {
        const stored = await db.reports.toArray();
        const existing = new Set(stored.map((report) => report.id));
        await db.reports.bulkAdd(
          demoReports.filter((report) => !existing.has(report.id)),
        );
      });
      setWorkspace('demo');
      navigate('overview');
      setNotice('Demo patient loaded · 3 fictional reports');
    } catch (err) {
      setNotice('Could not load the demo patient. ' + errorText(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function removeReport(report: Report) {
    if (
      busyRef.current ||
      !window.confirm(
        'Delete ' + report.name + ' and its measurements from this browser?',
      )
    )
      return;
    try {
      await db.reports.delete(report.id);
      if (reviewId === report.id) setReviewId('');
      if (dialog?.report.id === report.id) setDialog(undefined);
      setQueue((items) => items.filter((item) => item.reportId !== report.id));
      setNotice('Report deleted from this browser.');
    } catch (err) {
      setNotice(errorText(err));
    }
  }
  async function clearAll() {
    if (
      busyRef.current ||
      !window.confirm(
        'Permanently delete every personal and fictional report and all measurements from this browser?',
      )
    )
      return;
    try {
      await db.transaction('rw', [db.reports, db.settings], async () => {
        await db.reports.clear();
        const current =
          (await db.settings.get('preferences'))?.value ?? defaults;
        await db.settings.put({
          id: 'preferences',
          value: { ...current, consent: false },
          epoch: crypto.randomUUID(),
        });
      });
      setQueue([]);
      setReviewId('');
      setDialog(undefined);
      setNotice('All reports and measurements were deleted from this browser.');
    } catch (err) {
      setNotice(errorText(err));
    }
  }
  const setWorkspace = (mode: 'personal' | 'demo') => {
    setMode(mode);
    setReviewId('');
    setMarker('');
    try {
      sessionStorage.setItem('lablens-workspace', mode);
    } catch {
      /* Selection remains in memory. */
    }
  };
  const openReview = (id: string) => {
    navigate('reports');
    setReviewId(id);
  };
  const stateText =
    section === 'signin'
      ? [
          'Local profile',
          'Continue as a guest or personalize this browser’s workspace.',
        ]
      : section === 'demo'
        ? [
            'Explore the demo',
            'Try the workflow with three fictional laboratory reports.',
          ]
        : [activeNav?.[1] ?? 'Overview', activeNav?.[3] ?? ''];
  const latestMarker =
    notable.find((marker) => marker.series.length > 1) ??
    markers.find((marker) => marker.series.length > 1);
  const stats = [
    ['Reports', activeReports.length, 'PDFs in this workspace'],
    ['Biomarkers', markers.length, 'Across verified reports'],
    [
      'Detected trends',
      markers.filter(
        (marker) =>
          marker.delta !== null &&
          marker.status !== 'Stable' &&
          marker.status !== 'Incomparable',
      ).length,
      'Comparable changes',
    ],
    ['Awaiting review', awaiting.length, 'Reports to verify'],
  ] as const;

  return (
    <div className={collapsed ? 'app-shell sidebar-collapsed' : 'app-shell'}>
      <aside className={mobile ? 'app-sidebar visible' : 'app-sidebar'}>
        <div className="side-brand">
          <Identity />
          <button
            className="icon-button side-close"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X />
          </button>
        </div>
        <div className="side-label">Workspace</div>
        <nav aria-label="Workspace">
          {nav.map(([id, title, Icon]) => (
            <button
              key={id}
              title={title}
              aria-label={title}
              className={section === id ? 'side-link active' : 'side-link'}
              aria-current={section === id ? 'page' : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={18} />
              <span>{title}</span>
            </button>
          ))}
        </nav>
        <div className="side-footer">
          <div>
            <LockKeyhole size={17} />
            <span>
              <strong>Local storage</strong>
              <small>
                {storageError ? 'Unavailable' : 'This browser only'}
              </small>
            </span>
          </div>
          <a href="/">
            Back to website <ArrowUpRight size={15} />
          </a>
        </div>
      </aside>
      <div className="app-main">
        <header className="app-top">
          <div>
            <button
              type="button"
              className="icon-button desktop-toggle"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
            >
              {collapsed ? (
                <PanelLeftOpen size={18} />
              ) : (
                <PanelLeftClose size={18} />
              )}
            </button>
            <button
              className="icon-button side-toggle"
              aria-label="Open navigation"
              onClick={() => setMobile(!mobile)}
            >
              <Menu />
            </button>
            <span className="breadcrumb">
              Workspace <span>/</span> {stateText[0]}
            </span>
          </div>
          <div>
            <label className="workspace-select">
              <span>Data</span>
              <select
                aria-label="Data workspace"
                value={dataMode}
                onChange={(e) =>
                  setWorkspace(e.target.value as 'personal' | 'demo')
                }
              >
                <option value="personal">Personal workspace</option>
                <option value="demo">Fictional demo</option>
              </select>
            </label>
            <button
              className="icon-button"
              aria-label="Search workspace"
              aria-expanded={topPanel === 'search'}
              onClick={() => {
                setTopPanel(topPanel === 'search' ? undefined : 'search');
                setQuery('');
              }}
            >
              <Search size={18} />
            </button>
            <button
              className="icon-button notification-trigger"
              aria-label="Notifications"
              aria-expanded={topPanel === 'notifications'}
              onClick={() =>
                setTopPanel(
                  topPanel === 'notifications' ? undefined : 'notifications',
                )
              }
            >
              <Bell size={18} />
              {awaiting.length > 0 && <i />}
            </button>
            <button
              className="avatar"
              title="Local profile"
              aria-label="Open local profile"
              onClick={() => navigate('signin')}
            >
              {prefs.name.trim().slice(0, 2).toUpperCase() || 'G'}
            </button>
          </div>
          {topPanel && (
            <section
              className="top-popover panel"
              aria-label={
                topPanel === 'search'
                  ? 'Workspace search'
                  : 'Workspace notifications'
              }
              onKeyDown={(event) => {
                if (event.key === 'Escape') setTopPanel(undefined);
              }}
            >
              <div className="panel-head">
                <h2>
                  {topPanel === 'search' ? 'Search workspace' : 'Notifications'}
                </h2>
                <button
                  className="icon-button"
                  aria-label="Close workspace panel"
                  onClick={() => setTopPanel(undefined)}
                >
                  <X size={16} />
                </button>
              </div>
              {topPanel === 'search' ? (
                <>
                  <label>
                    Biomarker or report
                    <input
                      autoFocus
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search this workspace"
                    />
                  </label>
                  <div className="history-list">
                    {markers
                      .filter((marker) =>
                        marker.name
                          .toLowerCase()
                          .includes(query.trim().toLowerCase()),
                      )
                      .slice(0, 5)
                      .map((marker) => (
                        <button
                          className="link-button"
                          key={marker.name}
                          onClick={() => choose(marker.name)}
                        >
                          {marker.name} <ArrowRight size={14} />
                        </button>
                      ))}
                    {activeReports
                      .filter((report) =>
                        (report.name + ' ' + report.lab)
                          .toLowerCase()
                          .includes(query.trim().toLowerCase()),
                      )
                      .slice(0, 5)
                      .map((report) => (
                        <button
                          className="link-button"
                          key={report.id}
                          onClick={() => openReview(report.id)}
                        >
                          {report.name} <ArrowRight size={14} />
                        </button>
                      ))}
                  </div>
                </>
              ) : awaiting.length ? (
                <div className="history-list">
                  {awaiting.map((report) => (
                    <button
                      className="link-button"
                      key={report.id}
                      onClick={() => openReview(report.id)}
                    >
                      {report.name} · Awaiting review <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
              ) : (
                <p>You’re caught up. Reports awaiting review appear here.</p>
              )}
            </section>
          )}
        </header>
        <main
          className={'app-content ' + (section === 'brief' ? 'brief-page' : '')}
        >
          <div className="workspace-heading">
            <div>
              {dataMode === 'demo' && (
                <div className="overline">Fictional demo data</div>
              )}
              <h1>{section === 'overview' ? 'Lab overview' : stateText[0]}</h1>
              <p>{stateText[1]}</p>
            </div>
            {section === 'overview' && (
              <button
                className="button primary"
                onClick={() => navigate('upload')}
              >
                <Upload size={18} /> Upload reports
              </button>
            )}
          </div>
          {storageError && (
            <div className="notice amber" role="alert">
              {storageError}
            </div>
          )}
          {notice && (
            <div className="notice message" role="status">
              {notice}
              <button
                className="icon-button"
                aria-label="Dismiss message"
                onClick={() => setNotice('')}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {!ready ? (
            <div className="panel">Opening your local workspace…</div>
          ) : (
            <>
              {section === 'signin' && (
                <Profile
                  prefs={prefs}
                  save={updatePrefs}
                  next={() => navigate('overview')}
                />
              )}
              {section === 'demo' && (
                <section className="panel">
                  <Empty
                    icon={FlaskConical}
                    title="Three fictional reports"
                    text="Review and verify the sample reports, then open the timeline or doctor brief."
                  >
                    <button
                      className="button primary"
                      disabled={busy || !!storageError}
                      onClick={() => void loadDemo()}
                    >
                      Load Demo Data <ArrowRight size={17} />
                    </button>
                  </Empty>
                </section>
              )}
              {section === 'overview' && (
                <>
                  {!activeReports.length && (
                    <section className="welcome-panel">
                      <div>
                        <h2>Start with your first report</h2>
                        <p>
                          Upload a lab PDF or try the workflow with three
                          fictional reports.
                        </p>
                      </div>
                      <button
                        className="button secondary small"
                        disabled={busy || !!storageError}
                        onClick={() => void loadDemo()}
                      >
                        Load Demo Data <ArrowRight size={16} />
                      </button>
                    </section>
                  )}
                  <div className="stats-grid">
                    {stats.map(([title, value, desc]) => (
                      <article className="stat" key={title}>
                        <h2>{title}</h2>
                        <strong key={value} className="metric-value">
                          {value}
                        </strong>
                        <small>{desc}</small>
                      </article>
                    ))}
                  </div>
                  <div className="dashboard-grid">
                    <section className="panel">
                      <div className="panel-head">
                        <div>
                          <h2>
                            {latestMarker
                              ? latestMarker.name + ' over time'
                              : 'Biomarker trends'}
                          </h2>
                          <p>Last analysis {when(lastAnalysis)}</p>
                        </div>
                        <button
                          className="link-button"
                          onClick={() => navigate('timeline')}
                        >
                          Timeline <ArrowUpRight size={16} />
                        </button>
                      </div>
                      {latestMarker ? (
                        <TrendChart
                          data={latestMarker.series.map((point, index) => ({
                            date: point.row.date,
                            value: point.normalized.value!,
                            low: point.normalized.range?.low,
                            high: point.normalized.range?.high,
                            index,
                            report: point.report.name,
                          }))}
                          unit={latestMarker.series[0].normalized.unit}
                          onPoint={(index) => {
                            const point = latestMarker.series[index];
                            if (point)
                              openSource(
                                point.report,
                                point.row.page,
                                point.row,
                              );
                          }}
                        />
                      ) : (
                        <Empty
                          icon={ChartNoAxesCombined}
                          title="Your trends will appear here"
                          text="Verify dated, comparable results from at least two visits."
                        />
                      )}
                    </section>
                    <section className="panel">
                      <div className="panel-head">
                        <div>
                          <h2>Recent activity</h2>
                          <p>Uploads, reviews and extraction notices</p>
                        </div>
                      </div>
                      {activeReports.length ? (
                        <div className="activity-list">
                          {activeReports
                            .flatMap((report) => [
                              {
                                id: report.id,
                                date: report.importedAt,
                                title: 'PDF imported',
                                caption: report.name,
                              },
                              ...(report.warnings.length
                                ? [
                                    {
                                      id: report.id,
                                      date: report.importedAt,
                                      title: 'Extraction warning',
                                      caption: report.warnings[0],
                                    },
                                  ]
                                : [
                                    {
                                      id: report.id,
                                      date: report.importedAt,
                                      title: 'Extraction completed',
                                      caption: report.name,
                                    },
                                  ]),
                              ...(report.correctedAt
                                ? [
                                    {
                                      id: report.id,
                                      date: report.correctedAt,
                                      title: 'Results corrected',
                                      caption: report.name,
                                    },
                                  ]
                                : []),
                              ...(report.verifiedAt
                                ? [
                                    {
                                      id: report.id,
                                      date: report.verifiedAt,
                                      title: 'Report verified',
                                      caption: report.name,
                                    },
                                  ]
                                : []),
                            ])
                            .sort((a, b) => b.date.localeCompare(a.date))
                            .slice(0, 6)
                            .map((item) => (
                              <button
                                key={item.id + item.title}
                                onClick={() => openReview(item.id)}
                              >
                                <FileText size={16} />
                                <span>
                                  <strong>{item.title}</strong>
                                  <small>
                                    {item.caption} · {when(item.date)}
                                  </small>
                                </span>
                                <ArrowUpRight size={15} />
                              </button>
                            ))}
                        </div>
                      ) : (
                        <Empty
                          icon={History}
                          title="No activity yet"
                          text="Report processing and review activity appears here."
                        />
                      )}
                    </section>
                  </div>
                  <section className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>Biomarker overview</h2>
                        <p>Results and changes from verified reports</p>
                      </div>
                      <button
                        className="link-button"
                        onClick={() => navigate('explorer')}
                      >
                        Explore <ArrowUpRight size={16} />
                      </button>
                    </div>
                    {markers.length ? (
                      <MarkerTable markers={markers} select={choose} />
                    ) : (
                      <Empty
                        icon={FlaskConical}
                        title="No verified results"
                        text="Review extracted measurements to add them to your biomarker library."
                      />
                    )}
                  </section>
                  {activeReports.length > 0 && (
                    <section className="panel">
                      <div className="panel-head">
                        <div>
                          <h2>Recent reports</h2>
                          <p>Latest files in this workspace</p>
                        </div>
                        <button
                          className="link-button"
                          onClick={() => navigate('reports')}
                        >
                          All reports <ArrowUpRight size={14} />
                        </button>
                      </div>
                      <div className="table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Report date</th>
                              <th>Lab provider</th>
                              <th>Biomarkers</th>
                              <th>Processing status</th>
                              <th>View details</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[...activeReports]
                              .sort((a, b) =>
                                (
                                  b.reportDate ||
                                  b.testDate ||
                                  b.importedAt
                                ).localeCompare(
                                  a.reportDate || a.testDate || a.importedAt,
                                ),
                              )
                              .slice(0, 5)
                              .map((report) => (
                                <tr key={report.id}>
                                  <td>
                                    {when(report.reportDate || report.testDate)}
                                  </td>
                                  <td>{report.lab || 'Unavailable'}</td>
                                  <td>{report.measurements.length}</td>
                                  <td>
                                    <Badge status={report.status} />
                                  </td>
                                  <td>
                                    <button
                                      className="link-button"
                                      onClick={() => openReview(report.id)}
                                    >
                                      View details <ArrowRight size={14} />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}
                </>
              )}
              {section === 'upload' && (
                <>
                  <section className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>Add laboratory reports</h2>
                        <p>
                          Text and scanned PDFs · Up to 20 MB and 30 pages per
                          file
                        </p>
                      </div>
                      <span className="tile-icon">
                        <Upload size={21} />
                      </span>
                    </div>
                    <label className="checkbox">
                      <input
                        type="checkbox"
                        checked={prefs.consent}
                        disabled={busy || savingConsent || !!storageError}
                        onChange={(e) => void changeConsent(e.target.checked)}
                      />{' '}
                      I allow LabLens to process and store my selected reports
                      in this browser.
                    </label>
                    <input
                      ref={fileInput}
                      type="file"
                      accept=".pdf,application/pdf"
                      multiple
                      hidden
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        setWorkspace('personal');
                        void addFiles(files, false);
                      }}
                    />
                    <div
                      className={dragging ? 'drop-zone dragging' : 'drop-zone'}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (prefs.consent && !busy) setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        if (!storageError && !busy && !savingConsent) {
                          setWorkspace('personal');
                          void addFiles(
                            Array.from(e.dataTransfer.files),
                            false,
                          );
                        }
                      }}
                    >
                      <span className="empty-icon">
                        <Upload size={24} />
                      </span>
                      <h3>Drag and drop PDFs here</h3>
                      <p>Add several reports to start a timeline.</p>
                      <button
                        className="button primary small"
                        disabled={
                          !prefs.consent ||
                          busy ||
                          savingConsent ||
                          !!storageError
                        }
                        onClick={() => fileInput.current?.click()}
                      >
                        Choose PDF files
                      </button>
                    </div>
                    <div className="toolbar upload-tools">
                      <button
                        className="button secondary small"
                        disabled={busy || !!storageError}
                        onClick={() => void loadDemo()}
                      >
                        <FlaskConical size={17} /> Load Demo Data
                      </button>
                      <button
                        className="link-button"
                        onClick={() => navigate('reports')}
                      >
                        Go to My Reports <ArrowRight size={16} />
                      </button>
                    </div>
                  </section>
                  {!!queue.length && (
                    <section className="panel">
                      <div className="panel-head">
                        <div>
                          <h2>Processing queue</h2>
                          <p>
                            Open My Reports to preview and verify processed
                            files.
                          </p>
                        </div>
                      </div>
                      <div className="report-list">
                        {queue.map((job) => (
                          <div className="report-row" key={job.id}>
                            <FileText size={20} />
                            <div>
                              <strong>{job.name}</strong>
                              <small>
                                {fileSize(job.size)}
                                {job.error && ' · ' + job.error}
                              </small>
                              {['Reading PDF', 'Extracting'].includes(
                                job.status,
                              ) && (
                                <progress
                                  aria-label={job.status + ' progress'}
                                  max={100}
                                  value={job.progress}
                                />
                              )}
                            </div>
                            <Badge status={job.status} />
                            {job.reportId && (
                              <button
                                className="button secondary small"
                                onClick={() => {
                                  const linked = reports.find(
                                    (report) => report.id === job.reportId,
                                  );
                                  if (linked) {
                                    setWorkspace(
                                      linked.demo ? 'demo' : 'personal',
                                    );
                                    openReview(linked.id);
                                  }
                                }}
                                disabled={
                                  !reports.some(
                                    (report) => report.id === job.reportId,
                                  )
                                }
                              >
                                Review
                              </button>
                            )}
                            <button
                              className="icon-button"
                              aria-label={'Dismiss ' + job.name}
                              disabled={[
                                'Uploaded',
                                'Reading PDF',
                                'Extracting',
                              ].includes(job.status)}
                              onClick={() =>
                                setQueue((items) =>
                                  items.filter((item) => item.id !== job.id),
                                )
                              }
                            >
                              <X size={17} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
              {section === 'reports' && (
                <>
                  {review && (
                    <Review
                      key={review.id}
                      report={review}
                      close={() => setReviewId('')}
                      source={openSource}
                      save={async (updated) => {
                        const count = await db.reports.update(
                          updated.id,
                          updated,
                        );
                        if (!count)
                          throw new Error(
                            'This report was deleted before the review could be saved.',
                          );
                        setQueue((items) =>
                          items.map((item) =>
                            item.reportId === updated.id
                              ? { ...item, status: updated.status }
                              : item,
                          ),
                        );
                        setReviewId('');
                        setNotice(
                          updated.status === 'Verified'
                            ? 'Report verified. Its comparable results are now included in analysis.'
                            : 'Review saved.',
                        );
                      }}
                    />
                  )}
                  <section className="panel">
                    <div className="panel-head">
                      <div>
                        <h2>Report library</h2>
                        <p>
                          {activeReports.length}{' '}
                          {activeReports.length === 1 ? 'report' : 'reports'}
                        </p>
                      </div>
                      <button
                        className="button secondary small"
                        onClick={() => navigate('upload')}
                      >
                        <Upload size={16} /> Add PDFs
                      </button>
                    </div>
                    {activeReports.length ? (
                      <div className="report-list">
                        {activeReports.map((report) => (
                          <div className="report-row" key={report.id}>
                            <span className="tile-icon">
                              <FileText size={19} />
                            </span>
                            <div>
                              <strong>{report.name}</strong>
                              <small>
                                {report.lab || 'Lab unavailable'} ·{' '}
                                {report.testDate
                                  ? when(report.testDate)
                                  : 'Test date unavailable'}{' '}
                                · {report.measurements.length} results
                              </small>
                            </div>
                            <Badge status={report.status} />
                            <div className="row-actions">
                              {report.status === 'Failed' && (
                                <button
                                  className="button secondary small"
                                  disabled={busy}
                                  onClick={() => void retryReport(report)}
                                >
                                  Retry extraction
                                </button>
                              )}
                              <button
                                className="button secondary small"
                                onClick={() => openSource(report, 1)}
                              >
                                Preview
                              </button>
                              <button
                                className="button primary small"
                                onClick={() => openReview(report.id)}
                              >
                                Review
                              </button>
                              <button
                                className="icon-button danger"
                                aria-label={'Delete ' + report.name}
                                disabled={busy}
                                onClick={() => void removeReport(report)}
                              >
                                <Trash2 size={17} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Empty
                        title="No reports in this workspace"
                        text="Upload PDFs or load the fictional demo."
                      />
                    )}
                  </section>
                </>
              )}
              {section === 'explorer' && (
                <Explorer
                  markers={markers}
                  selected={markerName}
                  select={setMarker}
                  source={openSource}
                />
              )}
              {section === 'timeline' && (
                <Canvas
                  key={dataMode}
                  markers={markers}
                  chosen={markerName}
                  choose={setMarker}
                  source={openSource}
                />
              )}
              {section === 'drift' && (
                <Triage
                  markers={markers}
                  select={choose}
                  threshold={Math.max(MIN_DRIFT_THRESHOLD, prefs.drift)}
                />
              )}
              {section === 'brief' && (
                <Brief key={dataMode} reports={activeReports} prefs={prefs} />
              )}
              {section === 'privacy' && (
                <Privacy
                  reports={reports}
                  consent={prefs.consent}
                  update={changeConsent}
                  busy={busy || savingConsent}
                  clear={clearAll}
                  remove={removeReport}
                />
              )}
              {section === 'settings' && (
                <Settings prefs={prefs} save={updatePrefs} />
              )}
            </>
          )}
          <footer className="workspace-foot">
            <ShieldCheck size={16} /> LabLens provides informational trend
            analysis and consultation preparation. It does not diagnose, treat,
            or replace professional medical advice.
          </footer>
        </main>
      </div>
      {dialog && (
        <SourceDialog
          key={dialog.report.id + ':' + dialog.page}
          report={dialog.report}
          initialPage={dialog.page}
          measurement={dialog.measurement}
          close={() => setDialog(undefined)}
        />
      )}
    </div>
  );
}

function Profile({
  prefs,
  save,
  next,
}: {
  prefs: Preferences;
  save: (patch: Partial<Preferences>) => Promise<boolean>;
  next: () => void;
}) {
  const [name, setName] = useState(prefs.name);
  return (
    <section className="panel profile">
      <div className="panel-head">
        <div>
          <h2>
            {prefs.name ? 'Your local profile' : 'Set up your local profile'}
          </h2>
          <p>
            A display name personalizes this browser. Anyone who can access this
            browser profile can open its workspace.
          </p>
        </div>
        <span className="tile-icon">
          <LockKeyhole size={20} />
        </span>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await save({ name: name.trim() })) next();
        }}
      >
        <label>
          Display name
          <input
            placeholder="Enter a display name"
            maxLength={45}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="toolbar">
          <button className="button primary" disabled={!name.trim()}>
            {prefs.name
              ? 'Continue with local profile'
              : 'Create local profile'}{' '}
            <ArrowRight size={17} />
          </button>
          <button className="button secondary" type="button" onClick={next}>
            Continue as guest
          </button>
        </div>
      </form>
    </section>
  );
}

function Brief({ reports, prefs }: { reports: Report[]; prefs: Preferences }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const bad = Boolean(from && to && from > to);
  const sections = buildBrief(reports, prefs, from, to);
  return (
    <>
      <div className="panel toolbar filter-toolbar">
        <Dates {...{ from, to, setFrom, setTo }} />
        <div className="row-actions">
          <button
            className="button secondary small"
            disabled={bad || !reports.length}
            onClick={() => window.print()}
          >
            <Printer size={16} /> Print
          </button>
          <button
            className="button primary small"
            disabled={bad || !reports.length || exporting}
            onClick={async () => {
              setExporting(true);
              setStatus('');
              try {
                await downloadBrief(sections);
                setStatus('Appointment brief downloaded.');
              } catch (err) {
                setStatus(errorText(err));
              } finally {
                setExporting(false);
              }
            }}
          >
            <Download size={16} /> {exporting ? 'Exporting…' : 'Download PDF'}
          </button>
        </div>
      </div>
      {status && (
        <div className="notice message" role="status">
          {status}
        </div>
      )}
      {bad ? (
        <div className="notice amber">
          Choose an end date on or after the start date.
        </div>
      ) : reports.length ? (
        <article className="panel brief-sheet">
          <div className="overline">LabLens · Consultation mode</div>
          <h2>Doctor Prep Brief</h2>
          {sections
            .filter((part) => part.lines.length || part.table)
            .map((part) => (
              <section key={part.title}>
                <h3>{part.title}</h3>
                {!!part.lines.length && (
                  <ul>
                    {part.lines.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}
                {part.table && (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          {part.table.headers.map((header) => (
                            <th key={header}>{header}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {part.table.rows.map((row) => (
                          <tr key={row[0]}>
                            {row.map((cell, i) => (
                              <td key={i}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
        </article>
      ) : (
        <section className="panel">
          <Empty
            icon={ClipboardList}
            title="Your brief starts with a report"
            text="Add PDF reports and verify results to include them in your appointment brief."
          />
        </section>
      )}
    </>
  );
}

function Privacy({
  reports,
  consent,
  update,
  busy,
  clear,
  remove,
}: {
  reports: Report[];
  consent: boolean;
  update: (consent: boolean) => Promise<void>;
  busy: boolean;
  clear: () => Promise<void>;
  remove: (report: Report) => Promise<void>;
}) {
  const [selected, setSelected] = useState('');
  const [usage, setUsage] = useState<number>();
  useEffect(() => {
    let active = true;
    void navigator.storage
      ?.estimate?.()
      .then((estimate) => {
        if (active) setUsage(estimate.usage);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [reports]);
  const report = reports.find((item) => item.id === selected) ?? reports[0];
  const bytes = reports.reduce(
    (total, next) => total + (next.file?.size ?? 0),
    0,
  );
  const download = (includeRaw: boolean) => {
    const exported = reports.map(({ file: _file, hash: _hash, ...item }) =>
      includeRaw
        ? item
        : {
            id: item.id,
            demo: item.demo,
            status: item.status,
            reportDate: item.reportDate,
            testDate: item.testDate,
            measurements: item.measurements.map(
              ({ raw: _raw, ...measurement }) => measurement,
            ),
          },
    );
    downloadBlob(
      new Blob([JSON.stringify({ version: 1, reports: exported }, null, 2)], {
        type: 'application/json',
      }),
      'lablens-data.json',
    );
  };
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Local processing</h2>
            <p>
              LabLens reads files in this browser. Browser extensions, shared
              devices and device compromise can expose locally stored
              information.
            </p>
          </div>
          <span className="tile-icon">
            <ShieldCheck size={22} />
          </span>
        </div>
        <div className="privacy-summary">
          <span>
            <Database size={18} /> <strong>{reports.length}</strong> stored
            reports
          </span>
          <span>
            <FileStack size={18} /> <strong>{fileSize(bytes)}</strong> in
            original PDFs
          </span>
          {usage !== undefined && (
            <span>
              <Database size={18} /> <strong>{fileSize(usage)}</strong>{' '}
              estimated site storage
            </span>
          )}
        </div>
        <div className="privacy-summary">
          <span>
            <FlaskConical size={17} />
            <strong>{analyze(reports, defaults).length}</strong> tracked
            biomarkers
          </span>
          <span>
            <ShieldCheck size={17} /> Local masking available
          </span>
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={consent}
            disabled={busy}
            onChange={(e) => void update(e.target.checked)}
          />{' '}
          Allow local processing of my selected PDF reports
        </label>
        <p className="subtle">
          Personal and fictional data use separate views. Both are stored on
          this device. Optional Gemini extraction sends only the scrubbed text
          you explicitly approve to the configured server and Google.
        </p>
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Export data</h2>
            <p>
              Downloads may contain health information. Store them somewhere you
              control.
            </p>
          </div>
        </div>
        <div className="toolbar">
          <button
            className="button secondary small"
            disabled={!reports.length}
            onClick={() => download(false)}
          >
            <Download size={16} /> Export measurements
          </button>
          <button
            className="button secondary small"
            disabled={!reports.length}
            onClick={() => download(true)}
          >
            <Download size={16} /> Export full records and raw text
          </button>
        </div>
        {report && (
          <details className="scrub-preview">
            <summary>Preview locally scrubbed source text</summary>
            <label>
              Report
              <select
                value={report.id}
                onChange={(e) => setSelected(e.target.value)}
              >
                {reports.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Automated scrubbing can miss identifiers. Check the preview before
              sharing.
            </p>
            <pre>
              {redact(report.pages.join('\n\n')) ||
                'No extracted text to preview.'}
            </pre>
            <div className="toolbar">
              <button
                className="button secondary small"
                onClick={() =>
                  downloadBlob(
                    new Blob([redact(report.pages.join('\n\n'))], {
                      type: 'text/plain',
                    }),
                    'lablens-scrubbed.txt',
                  )
                }
              >
                <Download size={16} /> Download scrubbed text
              </button>
              {report.file && (
                <button
                  className="button secondary small"
                  onClick={() => downloadBlob(report.file!, report.name)}
                >
                  <Download size={16} /> Download original PDF
                </button>
              )}
            </div>
          </details>
        )}
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Delete local records</h2>
            <p>
              Delete a single report or clear all original PDFs and results in
              this browser.
            </p>
          </div>
        </div>
        <div className="report-list">
          {reports.map((item) => (
            <div className="report-row" key={item.id}>
              <FileText size={18} />
              <div>
                <strong>{item.name}</strong>
                <small>
                  {item.demo ? 'Fictional demo' : 'Personal workspace'}
                </small>
              </div>
              <button
                className="icon-button danger"
                disabled={busy}
                onClick={() => void remove(item)}
                aria-label={'Delete ' + item.name}
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </div>
        <button
          className="button danger-button small"
          disabled={busy || !reports.length}
          onClick={() => void clear()}
        >
          <Trash2 size={16} /> Delete all health data
        </button>
      </section>
    </>
  );
}

function Settings({
  prefs,
  save,
}: {
  prefs: Preferences;
  save: (patch: Partial<Preferences>) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState({
    ...prefs,
    drift: Math.max(MIN_DRIFT_THRESHOLD, prefs.drift),
  });
  const [saved, setSaved] = useState(false);
  return (
    <section className="panel profile">
      <div className="panel-head">
        <div>
          <h2>Workspace preferences</h2>
          <p>
            Thresholds describe change in your historical results. They are
            configurable review rules.
          </p>
        </div>
        <span className="tile-icon">
          <Settings2 size={20} />
        </span>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (draft.drift <= draft.stable) return;
          setSaved(
            await save({
              name: draft.name.trim(),
              drift: draft.drift,
              stable: draft.stable,
            }),
          );
        }}
      >
        <div className="form-grid">
          <label>
            Display name
            <input
              value={draft.name}
              maxLength={45}
              onChange={(e) => {
                setSaved(false);
                setDraft({ ...draft, name: e.target.value });
              }}
            />
          </label>
          <label>
            Gradual drift threshold (%)
            <input
              type="number"
              min={MIN_DRIFT_THRESHOLD}
              max="1000"
              required
              value={draft.drift}
              onChange={(e) => {
                setSaved(false);
                setDraft({ ...draft, drift: Number(e.target.value) });
              }}
            />
          </label>
          <label>
            Stable change tolerance (%)
            <input
              type="number"
              min="0"
              max="99"
              required
              value={draft.stable}
              onChange={(e) => {
                setSaved(false);
                setDraft({ ...draft, stable: Number(e.target.value) });
              }}
            />
          </label>
        </div>
        {draft.drift <= draft.stable && (
          <p role="alert">
            The drift threshold must be greater than the stable tolerance.
          </p>
        )}
        <div className="toolbar">
          <button
            className="button primary"
            disabled={draft.drift <= draft.stable}
          >
            <Check size={17} /> Save preferences
          </button>
          {saved && <span role="status">Preferences saved.</span>}
        </div>
      </form>
    </section>
  );
}
