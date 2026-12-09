'use client';

import { useState } from 'react';
import { ArrowDownRight, ArrowRight, ShieldCheck } from 'lucide-react';
import type { Marker } from '../engines/trends';
import { format, intervalLabel, signed } from '../engines/trends';
import { Badge, markerCells } from './insights';

const categories = [
  {
    title: 'Out of range',
    status: 'Outside supplied interval',
    description: 'Latest result outside its lab’s supplied interval',
  },
  {
    title: 'Silent Drift',
    status: 'Possible gradual drift',
    description: 'Within range, with movement toward a reference boundary',
  },
  {
    title: 'Stable',
    status: 'Stable',
    description: 'Comparable history within your change tolerance',
  },
] as const;

export function Sparkline({ marker }: { marker: Marker }) {
  const values = marker.series.map((point) => point.normalized.value!);
  if (values.length < 2) return <span className="subtle">—</span>;
  const high = Math.max(...values);
  const low = Math.min(...values);
  const line = values.map((value, i) => [
    3 + (74 * i) / (values.length - 1),
    high === low ? 13 : 23 - (20 * (value - low)) / (high - low),
  ]);
  const end = line.at(-1)!;
  return (
    <svg
      className="sparkline"
      viewBox="0 0 80 26"
      width="80"
      height="26"
      role="img"
      aria-label={marker.direction + ' trend'}
    >
      <polyline
        points={line.map((point) => point.join(',')).join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={end[0]}
        cy={end[1]}
        r="2.6"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

export function Triage({
  markers,
  select,
  threshold,
}: {
  markers: Marker[];
  select: (name: string) => void;
  threshold: number;
}) {
  const [tab, setTab] = useState(1);
  const category = categories[tab];
  const results = markers.filter((marker) => marker.status === category.status);
  const other = markers.filter(
    (marker) => !categories.some((group) => group.status === marker.status),
  );
  return (
    <>
      <section className="triage-categories" aria-label="Triage categories">
        {categories.map(({ title, description, status }, i) => (
          <button
            key={title}
            className="triage-category"
            aria-pressed={i === tab}
            onClick={() => setTab(i)}
          >
            <span className="triage-title">
              {i === 0 ? (
                <span className="status-dot outside" />
              ) : i === 1 ? (
                <ArrowDownRight size={17} />
              ) : (
                <ShieldCheck size={17} />
              )}{' '}
              {title}
            </span>
            <strong>
              {markers.filter((marker) => marker.status === status).length}
            </strong>
            <small>{description}</small>
          </button>
        ))}
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{category.title} results</h2>
            <p>
              Results are compared with the reporting lab’s reference interval.
            </p>
          </div>
        </div>
        {results.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Biomarker</th>
                  <th>Latest</th>
                  <th>Previous</th>
                  <th>Change</th>
                  <th>Lab interval</th>
                  <th>Status</th>
                  <th>History</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {results.map((marker) => {
                  const cells = markerCells(marker);
                  return (
                    <tr key={marker.name}>
                      <td>
                        <strong>{marker.name}</strong>
                      </td>
                      <td>{cells.latest}</td>
                      <td>{cells.previous}</td>
                      <td>
                        {signed(marker.percent)}
                        {marker.movement &&
                          category.status === 'Possible gradual drift' && (
                            <small className="cell-note">
                              {format(marker.movement.percent)}% closer to{' '}
                              {marker.movement.boundary} bound
                            </small>
                          )}
                      </td>
                      <td>{intervalLabel(marker.latest.row.range)}</td>
                      <td>
                        <Badge status={marker.status} />
                      </td>
                      <td>
                        <Sparkline marker={marker} />
                      </td>
                      <td>
                        <button
                          className="link-button"
                          onClick={() => select(marker.name)}
                        >
                          Details <ArrowRight size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <h3>No {category.title.toLowerCase()} results</h3>
            <p>
              Verify dated reports or load the demo patient to see how triage
              works.
            </p>
          </div>
        )}
      </section>
      {other.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Other results</h2>
              <p>
                Changes below the threshold, limited history or incompatible
                measurements.
              </p>
            </div>
          </div>
          <div className="history-list">
            {other.map((marker) => (
              <button
                key={marker.name}
                className="link-button"
                onClick={() => select(marker.name)}
              >
                {marker.name} <Badge status={marker.status} />
              </button>
            ))}
          </div>
        </section>
      )}
      <p className="triage-method">
        Silent Drift requires at least two comparable dates. The latest result
        must stay within range and close at least {threshold}% of the original
        distance to the relevant boundary.
      </p>
    </>
  );
}
