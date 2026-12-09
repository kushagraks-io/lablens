'use client';
import { useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  FileText,
  Search,
} from 'lucide-react';
import { format, intervalLabel, signed, type Marker } from '../engines/trends';
import type { Report } from '../types/labs';
import { TrendChart } from './chart';

export type SourceOpen = (
  report: Report,
  page: number,
  measurement?: import('../types/labs').Measurement,
) => void;
export const isNotable = (marker: Marker) =>
  marker.status === 'Possible gradual drift' ||
  marker.status === 'Outside supplied interval';
export function Badge({ status }: { status: string }) {
  const warning = [
    'Awaiting review',
    'Possible gradual drift',
    'Incomparable',
  ].includes(status);
  const bad = ['Failed', 'Outside supplied interval'].includes(status);
  const good = ['Verified', 'Stable'].includes(status);
  return (
    <span
      className={
        'badge ' + (bad ? 'bad' : warning ? 'warn' : good ? 'good' : '')
      }
    >
      {status === 'Possible gradual drift'
        ? 'Silent Drift'
        : status === 'Outside supplied interval'
          ? 'Out of range'
          : status}
    </span>
  );
}

export function markerCells(marker: Marker) {
  const { row } = marker.latest;
  return {
    latest:
      (row.qualifier ?? '') +
      format(row.value) +
      (row.unit ? ' ' + row.unit : ''),
    previous: marker.previous
      ? format(marker.previous.normalized.value) +
        ' ' +
        marker.previous.normalized.unit
      : '—',
    range: intervalLabel(row.range),
  };
}
export function MarkerTable({
  markers,
  select,
}: {
  markers: Marker[];
  select: (name: string) => void;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Biomarker</th>
            <th>Latest result</th>
            <th>Reference interval</th>
            <th>Previous comparable</th>
            <th>Historical change</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {markers.map((marker) => {
            const cells = markerCells(marker);
            return (
              <tr key={marker.name}>
                <td>
                  <button
                    className="link-button"
                    onClick={() => select(marker.name)}
                  >
                    {marker.name} <ArrowUpRight size={13} />
                  </button>
                </td>
                <td>{cells.latest}</td>
                <td>{cells.range}</td>
                <td>{cells.previous}</td>
                <td>
                  <span className="cell-trend">
                    {marker.direction === 'Decreasing' ? (
                      <ArrowDownRight size={15} />
                    ) : marker.direction === 'Increasing' ? (
                      <ArrowUpRight size={15} />
                    ) : null}
                    {signed(marker.percent)}
                  </span>
                </td>
                <td>
                  <Badge status={marker.status} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function Explorer({
  markers,
  selected,
  select,
  source,
}: {
  markers: Marker[];
  selected: string;
  select: (name: string) => void;
  source: SourceOpen;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('name');
  const [filter, setFilter] = useState('all');
  const displayed = markers
    .filter(
      (marker) =>
        marker.name.toLowerCase().includes(query.toLowerCase()) &&
        (filter === 'all' || marker.status === filter),
    )
    .sort((a, b) =>
      sort === 'latest'
        ? b.latest.row.date.localeCompare(a.latest.row.date)
        : sort === 'change'
          ? Math.abs(b.percent ?? 0) - Math.abs(a.percent ?? 0)
          : a.name.localeCompare(b.name),
    );
  const marker = displayed.find((marker) => marker.name === selected);
  return (
    <>
      <section className="panel">
        <div className="toolbar filter-toolbar">
          <label className="search">
            <Search size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search biomarkers"
              aria-label="Search biomarkers"
            />
          </label>
          <label>
            Status
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All statuses</option>
              {[...new Set(markers.map((marker) => marker.status))].map(
                (status) => (
                  <option key={status}>{status}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="name">Name</option>
              <option value="latest">Latest date</option>
              <option value="change">Largest change</option>
            </select>
          </label>
        </div>
        {displayed.length ? (
          <MarkerTable markers={displayed} select={select} />
        ) : (
          <div className="empty">
            <ChartNoAxesCombined />
            <h3>No matching biomarkers</h3>
            <p>Verified results appear here.</p>
          </div>
        )}
      </section>
      {marker && (
        <MarkerDetail key={marker.name} marker={marker} source={source} />
      )}
    </>
  );
}
export function Dates({
  from,
  to,
  setFrom,
  setTo,
}: {
  from: string;
  to: string;
  setFrom: (value: string) => void;
  setTo: (value: string) => void;
}) {
  return (
    <>
      <label>
        From
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => setFrom(e.target.value)}
        />
      </label>
      <label>
        To
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => setTo(e.target.value)}
        />
      </label>
    </>
  );
}
export function MarkerDetail({
  marker,
  source,
  historyOnly = false,
}: {
  marker: Marker;
  historyOnly?: boolean;
  source: SourceOpen;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [mode, setMode] = useState('normalized');
  const original = mode.startsWith('source:');
  const originalUnit = original ? mode.slice(7) : '';
  const within = (date: string) =>
    (!from && !to) ||
    (!!date && (!from || date >= from) && (!to || date <= to));
  const series = marker.series.filter(
    (point) =>
      within(point.row.date) && (!original || point.row.unit === originalUnit),
  );
  const data = series.map((point, index) => ({
    date: point.row.date,
    value: original ? point.row.value! : point.normalized.value!,
    low: point.normalized.range?.low,
    high: point.normalized.range?.high,
    lower:
      point.normalized.range?.high === undefined
        ? point.normalized.range?.low
        : undefined,
    upper:
      point.normalized.range?.low === undefined
        ? point.normalized.range?.high
        : undefined,
    report: point.report.name + ', page ' + point.row.page,
    index,
    original: format(point.row.value) + ' ' + point.row.unit,
  }));
  return (
    <section className="panel marker-detail">
      <div className="panel-head">
        <div>
          <h2>{marker.name}</h2>
          <p>
            {markerCells(marker).latest} ·{' '}
            {marker.latest.row.date || 'Test date unavailable'}
          </p>
        </div>
        <Badge status={marker.status} />
      </div>
      {!historyOnly && (
        <>
          <div className="toolbar filter-toolbar">
            <Dates {...{ from, to, setFrom, setTo }} />
            <label>
              Display units
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="normalized">Normalized</option>
                {[...new Set(marker.series.map((p) => p.row.unit))].map(
                  (unit) => (
                    <option key={unit} value={'source:' + unit}>
                      Original · {unit}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          {from && to && from > to ? (
            <div className="notice amber">
              Choose an end date on or after the start date.
            </div>
          ) : (
            <TrendChart
              data={data}
              original={original}
              unit={
                original ? originalUnit : (series[0]?.normalized.unit ?? '')
              }
              onPoint={(index) => {
                const point = series[index];
                if (point) source(point.report, point.row.page, point.row);
              }}
            />
          )}
          <div className="notice">
            <strong>
              {marker.direction} · {signed(marker.percent)}
            </strong>
            <p>{marker.explanation}</p>
            <p>
              {marker.rate !== null &&
                'Change per 30 days: ' +
                  format(marker.rate) +
                  ' ' +
                  (marker.last?.normalized.unit ?? '') +
                  '. '}
              {marker.limitations}
            </p>
          </div>
        </>
      )}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Test date</th>
              <th>Original result</th>
              <th>Source interval</th>
              <th>Normalized result</th>
              <th>Band position</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {marker.points
              .filter((point) => within(point.row.date))
              .map(({ row, report, normalized }) => (
                <tr key={row.id}>
                  <td>{row.date || 'Undated'}</td>
                  <td>
                    {row.qualifier}
                    {format(row.value)} {row.unit}
                  </td>
                  <td>{intervalLabel(row.range)}</td>
                  <td
                    title={
                      normalized.rule
                        ? normalized.rule.formula +
                          ' · ' +
                          normalized.rule.validation
                        : undefined
                    }
                  >
                    {normalized.value === null
                      ? normalized.reason
                      : format(normalized.value) +
                        ' ' +
                        normalized.unit +
                        (normalized.rule
                          ? ' · ' + normalized.rule.formula
                          : '')}
                  </td>
                  <td>
                    {normalized.bandPercent == null
                      ? '—'
                      : format(normalized.bandPercent) + '%'}
                  </td>
                  <td>
                    <button
                      className="link-button"
                      onClick={() => source(report, row.page, row)}
                    >
                      {report.name} · p. {row.page} <ArrowUpRight size={13} />
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Drift({
  markers,
  source,
  select,
}: {
  markers: Marker[];
  source: SourceOpen;
  select: (name: string) => void;
}) {
  const flagged = markers.filter(isNotable);
  return (
    <>
      <div className="notice">
        <strong>How a change is flagged</strong>
        <p>
          LabLens looks for at least three comparable readings moving in the
          same direction and applies your review threshold. Each result is
          checked against its own laboratory’s supplied interval.
        </p>
      </div>
      {!flagged.length && (
        <div className="panel empty">
          <ChartNoAxesCombined />
          <h3>No flagged changes</h3>
          <p>Flagged changes appear after reports are verified and compared.</p>
        </div>
      )}
      {flagged.map((marker) => (
        <section className="panel" key={marker.name}>
          <div className="panel-head">
            <div>
              <h2>{marker.name}</h2>
              <p>
                {marker.direction} · {signed(marker.percent)}
              </p>
            </div>
            <Badge status={marker.status} />
          </div>
          <p>{marker.explanation}</p>
          <p>
            Latest supplied interval {intervalLabel(marker.latest.row.range)}{' '}
            {marker.latest.row.unit}. Lowest supporting extraction score{' '}
            {Math.round(marker.confidence * 100)}%.
          </p>
          <p className="subtle">{marker.limitations}</p>
          <div className="history-list">
            {marker.points.map(({ report, row }) => (
              <button
                className="link-button"
                key={row.id}
                onClick={() => source(report, row.page, row)}
              >
                <FileText size={16} /> {row.date || 'Undated'} · {row.qualifier}
                {format(row.value)} {row.unit} · {report.name}, p. {row.page}
              </button>
            ))}
          </div>
          <button
            className="button secondary small"
            onClick={() => select(marker.name)}
          >
            Explore biomarker <ArrowRight size={16} />
          </button>
        </section>
      ))}
    </>
  );
}
