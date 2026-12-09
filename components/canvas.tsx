'use client';
import { useState } from 'react';
import { TrendChart, type ChartPoint } from './chart';
import { Badge, Dates, MarkerDetail, type SourceOpen } from './insights';
import { format, signed, type Marker } from '../engines/trends';

function pointsFor(
  marker: Marker | undefined,
  from: string,
  to: string,
  unit: string,
) {
  return (marker?.series ?? []).filter(
    ({ row }) =>
      (!from || row.date >= from) &&
      (!to || row.date <= to) &&
      (!unit || row.unit === unit),
  );
}

export function Canvas({
  markers,
  chosen,
  choose,
  source,
}: {
  markers: Marker[];
  chosen: string;
  choose: (name: string) => void;
  source: SourceOpen;
}) {
  const [overlay, setOverlay] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [original, setOriginal] = useState('');
  const main =
    markers.find((marker) => marker.name === chosen) ??
    markers.find(
      (marker) =>
        marker.name === 'Vitamin D (25-OH)' && marker.series.length > 1,
    ) ??
    markers.find((marker) => marker.series.length > 1) ??
    markers[0];
  const other = markers.find(
    (marker) => marker.name === overlay && marker !== main,
  );
  if (!main)
    return (
      <section className="panel empty">
        <h2>No verified trend data</h2>
        <p>
          Verify comparable reports or load the demo patient to explore the
          canvas.
        </p>
      </section>
    );
  const base = pointsFor(main, from, to, original);
  const compare = pointsFor(other, from, to, '');
  const chart = new Map<string, ChartPoint>();
  base.forEach(({ row, report, normalized }, index) =>
    chart.set(row.date, {
      date: row.date,
      value: original ? row.value! : normalized.value!,
      low: original ? row.range?.low : normalized.range?.low,
      high: original ? row.range?.high : normalized.range?.high,
      lower:
        normalized.range?.high === undefined
          ? original
            ? row.range?.low
            : normalized.range?.low
          : undefined,
      upper:
        normalized.range?.low === undefined
          ? original
            ? row.range?.high
            : normalized.range?.high
          : undefined,
      report: report.name,
      index,
      original: format(row.value) + ' ' + row.unit,
    }),
  );
  compare.forEach(({ row, normalized }, i) => {
    const entry = chart.get(row.date) ?? { date: row.date };
    chart.set(row.date, {
      ...entry,
      secondary: normalized.value!,
      secondaryIndex: i,
      secondaryOriginal: format(row.value) + ' ' + row.unit,
    });
  });
  const unit =
    original || main.series[0]?.normalized.unit || main.latest.row.unit;
  const comparisonUnit = other?.series[0]?.normalized.unit ?? '';
  return (
    <>
      <section className="panel canvas-panel">
        <div className="panel-head">
          <div>
            <h2>Biomarker trends</h2>
            <p>
              Compare dated results and open any point to verify its source.
            </p>
          </div>
          <Badge status={main.status} />
        </div>
        <div className="toolbar filter-toolbar">
          <label>
            Biomarker
            <select
              aria-label="Biomarker"
              value={main.name}
              onChange={(event) => {
                choose(event.target.value);
                setOriginal('');
                if (event.target.value === overlay) setOverlay('');
              }}
            >
              {markers.map((marker) => (
                <option key={marker.name}>{marker.name}</option>
              ))}
            </select>
          </label>
          <label>
            Compare with
            <select
              aria-label="Compare with"
              value={other?.name ?? ''}
              onChange={(event) => setOverlay(event.target.value)}
            >
              <option value="">No comparison</option>
              {markers
                .filter((marker) => marker !== main && marker.series.length)
                .map((marker) => (
                  <option key={marker.name}>{marker.name}</option>
                ))}
            </select>
          </label>
          <label>
            Display units
            <select
              aria-label="Display units"
              value={original ? 'source:' + original : 'normalized'}
              onChange={(event) =>
                setOriginal(
                  event.target.value === 'normalized'
                    ? ''
                    : event.target.value.slice(7),
                )
              }
            >
              <option value="normalized">Normalized</option>
              {[...new Set(main.series.map((point) => point.row.unit))].map(
                (unit) => (
                  <option key={unit} value={'source:' + unit}>
                    Original · {unit}
                  </option>
                ),
              )}
            </select>
          </label>
          <Dates {...{ from, to, setFrom, setTo }} />
        </div>
        <div className="canvas-legend">
          <span>
            <i />
            {main.name} · {unit}
            {other && ' (left axis)'}
          </span>
          {other && (
            <span>
              <i />
              {other.name} · {comparisonUnit} (right axis)
            </span>
          )}
        </div>
        <TrendChart
          data={[...chart.values()].sort((a, b) =>
            a.date.localeCompare(b.date),
          )}
          unit={unit}
          onPoint={(index) => {
            const point = base[index];
            if (point) source(point.report, point.row.page, point.row);
          }}
          comparison={
            other
              ? {
                  name: other.name,
                  unit: comparisonUnit,
                  onPoint: (index) => {
                    const point = compare[index];
                    if (point) source(point.report, point.row.page, point.row);
                  },
                }
              : undefined
          }
        />
        <div className="notice">
          <strong>
            {main.direction} · {signed(main.percent)}
          </strong>
          <p>{main.explanation}</p>
        </div>
      </section>
      <MarkerDetail key={main.name} marker={main} source={source} historyOnly />
    </>
  );
}
