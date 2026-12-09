'use client';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { format } from '../engines/trends';

export type ChartPoint = {
  date: string;
  value?: number;
  low?: number;
  high?: number;
  lower?: number;
  upper?: number;
  report?: string;
  index?: number;
  original?: string;
  secondary?: number;
  secondaryIndex?: number;
  secondaryOriginal?: string;
};
export function TrendChart({
  data,
  unit,
  compact = false,
  original = false,
  onPoint,
  comparison,
}: {
  data: ChartPoint[];
  unit: string;
  compact?: boolean;
  original?: boolean;
  onPoint?: (index: number) => void;
  comparison?: { name: string; unit: string; onPoint: (index: number) => void };
}) {
  if (!data.length)
    return (
      <div className="empty chart-empty">
        There are no comparable points for this selection.
      </div>
    );
  const points = data.map((point) => ({
    ...point,
    time: Date.parse(point.date),
    bounds:
      point.low !== undefined && point.high !== undefined
        ? [point.low, point.high]
        : null,
  }));
  const first = points[0].time;
  const last = points.at(-1)!.time;
  const shown =
    points.length <= 5
      ? points
      : points.filter(
          (_, i) =>
            i === 0 ||
            i === points.length - 1 ||
            i % Math.ceil(points.length / 4) === 0,
        );
  const dateFormat = new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year:
      new Date(first).getUTCFullYear() !== new Date(last).getUTCFullYear()
        ? '2-digit'
        : undefined,
    timeZone: 'UTC',
  });
  return (
    <div
      className={compact ? 'chart compact' : 'chart'}
      aria-label={'Historical results in ' + unit}
    >
      <ResponsiveContainer
        width="100%"
        height="100%"
        initialDimension={{ width: 420, height: compact ? 165 : 290 }}
      >
        <ComposedChart
          data={points}
          margin={{ left: -8, right: comparison ? 4 : 16, top: 16, bottom: 4 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="#dce2da"
            strokeDasharray="2 4"
          />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            ticks={shown.map((point) => point.time)}
            domain={
              first === last
                ? [first - 86400000, last + 86400000]
                : [first, last]
            }
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: '#59665e' }}
            minTickGap={14}
            tickMargin={9}
            padding={{ left: 6, right: 10 }}
            tickFormatter={(time) => dateFormat.format(new Date(time))}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: '#59665e' }}
            width={46}
            domain={['auto', 'auto']}
            tickCount={5}
            tickFormatter={format}
          />
          {!original && (
            <Area
              type="linear"
              dataKey="bounds"
              fill="#dce9dd"
              fillOpacity={0.62}
              stroke="none"
              isAnimationActive={false}
              tooltipType="none"
            />
          )}
          {!original && (
            <Line
              type="linear"
              dataKey="lower"
              stroke="#99b9a7"
              dot={false}
              strokeDasharray="4 4"
              isAnimationActive={false}
              tooltipType="none"
            />
          )}
          {!original && (
            <Line
              type="linear"
              dataKey="upper"
              stroke="#99b9a7"
              dot={false}
              strokeDasharray="4 4"
              isAnimationActive={false}
              tooltipType="none"
            />
          )}
          <Line
            type="linear"
            dataKey="value"
            connectNulls
            stroke="#177963"
            strokeWidth={3}
            dot={
              onPoint
                ? (props) => {
                    const { cx, cy, payload } = props;
                    if (
                      cx === undefined ||
                      cy === undefined ||
                      payload.index === undefined
                    )
                      return <g />;
                    const inspect = () => onPoint(payload.index);
                    return (
                      <circle
                        key={payload.date}
                        cx={cx}
                        cy={cy}
                        r={6}
                        fill="white"
                        stroke="#177963"
                        strokeWidth={2}
                        role="button"
                        tabIndex={0}
                        aria-label={'Inspect source for ' + payload.date}
                        style={{ cursor: 'pointer' }}
                        onClick={inspect}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            inspect();
                          }
                        }}
                      />
                    );
                  }
                : { r: 4, strokeWidth: 2, stroke: '#177963', fill: 'white' }
            }
            activeDot={onPoint ? false : { r: 6 }}
            isAnimationActive={false}
          />
          {comparison && (
            <YAxis
              yAxisId="comparison"
              orientation="right"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: '#315b85' }}
              width={48}
              domain={['auto', 'auto']}
              tickFormatter={format}
            />
          )}
          {comparison && (
            <Line
              yAxisId="comparison"
              type="linear"
              dataKey="secondary"
              stroke="#356a9d"
              strokeWidth={2.5}
              strokeDasharray="6 3"
              connectNulls
              isAnimationActive={false}
              activeDot={false}
              dot={({ cx, cy, payload }) => {
                if (
                  cx === undefined ||
                  cy === undefined ||
                  payload.secondaryIndex === undefined
                )
                  return <g />;
                const open = () => comparison.onPoint(payload.secondaryIndex);
                return (
                  <circle
                    key={payload.date}
                    cx={cx}
                    cy={cy}
                    r={6}
                    fill="white"
                    stroke="#356a9d"
                    strokeWidth={2}
                    role="button"
                    tabIndex={0}
                    aria-label={
                      'Inspect ' +
                      comparison.name +
                      ' source for ' +
                      payload.date
                    }
                    onClick={open}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        open();
                      }
                    }}
                  />
                );
              }}
            />
          )}
          <Tooltip
            content={({ active, payload }) => {
              const point = payload?.find(
                (entry) =>
                  entry.dataKey === 'value' || entry.dataKey === 'secondary',
              )?.payload as ChartPoint | undefined;
              return active && point ? (
                <div className="chart-tip">
                  <small>{point.date}</small>
                  {point.value !== undefined && (
                    <strong>
                      {format(point.value)} {unit}
                    </strong>
                  )}
                  {point.original && (
                    <small>Source result {point.original}</small>
                  )}
                  {comparison && point.secondary !== undefined && (
                    <small>
                      {comparison.name} · {format(point.secondary)}{' '}
                      {comparison.unit}
                      {point.secondaryOriginal &&
                        ' (source ' + point.secondaryOriginal + ')'}
                    </small>
                  )}
                  {point.report && <small>{point.report}</small>}
                  {(point.low !== undefined || point.high !== undefined) && (
                    <small>
                      Lab interval {format(point.low)}–{format(point.high)}{' '}
                      {unit}
                    </small>
                  )}
                </div>
              ) : null;
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
