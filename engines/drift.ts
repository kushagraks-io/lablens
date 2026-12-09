import type { Interval } from '../types/labs';

export const MIN_DRIFT_THRESHOLD = 20;

export function bandPosition(value: number, range?: Interval) {
  if (
    range?.low === undefined ||
    range.high === undefined ||
    range.high <= range.low
  )
    return null;
  return (100 * (value - range.low)) / (range.high - range.low);
}

export function boundaryMovement(
  first: number,
  latest: number,
  range?: Interval,
) {
  const boundary = latest < first ? 'lower' : 'upper';
  const limit = boundary === 'lower' ? range?.low : range?.high;
  if (first === latest || limit === undefined) return null;
  const direction = boundary === 'lower' ? 1 : -1;
  const before = (first - limit) * direction;
  const after = (latest - limit) * direction;
  if (before <= 0 || after < 0 || after >= before) return null;
  return { boundary, percent: ((before - after) / before) * 100 };
}
