import { EDF } from '../types.ts';
import { deduplicateEdfsByNumber, getEffectiveEdfState } from './exportHelpers.ts';

export interface MonthlyTrendPoint {
  monthKey: string; // e.g. "2026-11"
  monthLabel: string; // e.g. "Nov 26"
  fullMonthLabel: string; // e.g. "November 2026"
  submitted: number;
  completed: number;
  completionRate: number;
}

export interface MonthlyTrendSummary {
  data: MonthlyTrendPoint[];
  totalSubmitted: number;
  totalCompleted: number;
  overallCompletionRate: number;
  peakSubmittedMonth: MonthlyTrendPoint;
  peakCompletedMonth: MonthlyTrendPoint;
}

function parseValidDate(val?: string | Date | null): Date | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toMonthKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Resolves the submission date for an EDF (prefers issueDate, falls back to createdAt).
 */
export function getEdfSubmittedDate(edf: EDF): Date | null {
  return parseValidDate(edf.issueDate) || parseValidDate(edf.createdAt);
}

/**
 * Resolves the completion date for an EDF that is effectively Received.
 * Uses the latest item receivedAt timestamp, then statusHistory completion entry,
 * then updatedAt, and finally falls back to submission date.
 */
export function getEdfCompletedDate(edf: EDF): Date | null {
  let latestItemReceived: Date | null = null;
  if (edf.items && edf.items.length > 0) {
    for (const item of edf.items) {
      const recDate = parseValidDate(item.receivedAt);
      if (recDate && (!latestItemReceived || recDate.getTime() > latestItemReceived.getTime())) {
        latestItemReceived = recDate;
      }
    }
  }
  if (latestItemReceived) return latestItemReceived;

  if (edf.statusHistory && edf.statusHistory.length > 0) {
    let latestHistoryReceived: Date | null = null;
    for (const entry of edf.statusHistory) {
      const toSt = String(entry.toStatus || '').toLowerCase();
      if (toSt === 'received' || toSt === 'completed') {
        const hDate = parseValidDate(entry.createdAt);
        if (hDate && (!latestHistoryReceived || hDate.getTime() > latestHistoryReceived.getTime())) {
          latestHistoryReceived = hDate;
        }
      }
    }
    if (latestHistoryReceived) return latestHistoryReceived;
  }

  return parseValidDate(edf.updatedAt) || getEdfSubmittedDate(edf);
}

/**
 * Builds a rolling N-month trend series comparing unique Submitted vs. Completed EDFs.
 */
export function computeMonthlyEdfTrend(
  edfs: EDF[],
  monthsCount: number = 12,
  referenceDate: Date = new Date()
): MonthlyTrendSummary {
  const safeMonthsCount = Math.max(1, Math.min(24, Math.floor(monthsCount)));
  const uniqueEdfs = deduplicateEdfsByNumber(edfs);

  const buckets = new Map<string, MonthlyTrendPoint>();
  const orderedKeys: string[] = [];

  for (let i = safeMonthsCount - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    const key = toMonthKey(d);
    const shortMonth = d.toLocaleDateString('en-US', { month: 'short' });
    const shortYear = String(d.getFullYear()).slice(-2);
    const fullMonthLabel = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const point: MonthlyTrendPoint = {
      monthKey: key,
      monthLabel: `${shortMonth} '${shortYear}`,
      fullMonthLabel,
      submitted: 0,
      completed: 0,
      completionRate: 0,
    };

    buckets.set(key, point);
    orderedKeys.push(key);
  }

  for (const edf of uniqueEdfs) {
    const submittedDate = getEdfSubmittedDate(edf);
    if (submittedDate) {
      const subKey = toMonthKey(submittedDate);
      const bucket = buckets.get(subKey);
      if (bucket) {
        bucket.submitted += 1;
      }
    }

    const state = getEffectiveEdfState(edf, referenceDate.getTime());
    if (state.isReceived) {
      const completedDate = getEdfCompletedDate(edf);
      if (completedDate) {
        const compKey = toMonthKey(completedDate);
        const bucket = buckets.get(compKey);
        if (bucket) {
          bucket.completed += 1;
        }
      }
    }
  }

  const data = orderedKeys.map((key) => {
    const pt = buckets.get(key)!;
    pt.completionRate =
      pt.submitted > 0
        ? Math.min(999, Math.round((pt.completed / pt.submitted) * 100))
        : pt.completed > 0
        ? 100
        : 0;
    return pt;
  });

  const totalSubmitted = data.reduce((sum, pt) => sum + pt.submitted, 0);
  const totalCompleted = data.reduce((sum, pt) => sum + pt.completed, 0);
  const overallCompletionRate =
    totalSubmitted > 0
      ? Math.round((totalCompleted / totalSubmitted) * 100)
      : totalCompleted > 0
      ? 100
      : 0;

  const peakSubmittedMonth = data.reduce(
    (best, cur) => (cur.submitted > best.submitted ? cur : best),
    data[0]
  );
  const peakCompletedMonth = data.reduce(
    (best, cur) => (cur.completed > best.completed ? cur : best),
    data[0]
  );

  return {
    data,
    totalSubmitted,
    totalCompleted,
    overallCompletionRate,
    peakSubmittedMonth,
    peakCompletedMonth,
  };
}

export interface StatusMatrixPoint {
  bucketIndex: number;
  shortLabel: string;
  fullLabel: string;
  total: number;
  pending: number;
  partiallyReceived: number;
  received: number;
  overdue: number;
}

export interface StatusTrendDelta {
  direction: 'up' | 'down' | 'flat';
  label: string;
  recentTotal: number;
  previousTotal: number;
}

export interface StatusMatrixTrendsResult {
  points: StatusMatrixPoint[];
  windowLabel: string;
  trends: {
    total: StatusTrendDelta;
    pending: StatusTrendDelta;
    partiallyReceived: StatusTrendDelta;
    received: StatusTrendDelta;
    overdue: StatusTrendDelta;
  };
}

function computeSeriesDelta(values: number[], zeroLabel = '0 active'): StatusTrendDelta {
  const sumAll = values.reduce((acc, v) => acc + v, 0);
  const mid = Math.floor(values.length / 2);
  const previousTotal = values.slice(0, mid).reduce((acc, v) => acc + v, 0);
  const recentTotal = values.slice(mid).reduce((acc, v) => acc + v, 0);

  if (sumAll === 0) {
    return { direction: 'flat', label: zeroLabel, recentTotal: 0, previousTotal: 0 };
  }

  if (recentTotal > previousTotal) {
    const label =
      previousTotal > 0
        ? `+${Math.round(((recentTotal - previousTotal) / previousTotal) * 100)}%`
        : `+${recentTotal} recent`;
    return { direction: 'up', label, recentTotal, previousTotal };
  }

  if (recentTotal < previousTotal) {
    const pct = Math.round(((previousTotal - recentTotal) / previousTotal) * 100);
    return { direction: 'down', label: `-${pct}%`, recentTotal, previousTotal };
  }

  return { direction: 'flat', label: 'Steady', recentTotal, previousTotal };
}

/**
 * Computes an 8-point real time-series trend for each Status Matrix card
 * (Total, Pending, Partially Received, Received, Overdue) from unique EDF records.
 */
export function computeStatusMatrixTrends(
  edfs: EDF[],
  referenceDate: Date = new Date()
): StatusMatrixTrendsResult {
  const uniqueEdfs = deduplicateEdfsByNumber(edfs);
  const bucketCount = 8;

  const endOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    23,
    59,
    59,
    999
  ).getTime();
  const startOfToday = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  ).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const recentWindowStart = startOfToday - (bucketCount - 1) * dayMs;

  // Inspect submitted timestamps to decide between Last 8 Days vs adaptive full-span buckets
  let minSubmittedMs: number | null = null;
  const recentActiveDays = new Set<string>();

  for (const edf of uniqueEdfs) {
    const sub = getEdfSubmittedDate(edf);
    if (!sub) continue;
    const ms = sub.getTime();
    if (minSubmittedMs === null || ms < minSubmittedMs) {
      minSubmittedMs = ms;
    }
    if (ms >= recentWindowStart && ms <= endOfToday) {
      const key = `${sub.getFullYear()}-${sub.getMonth()}-${sub.getDate()}`;
      recentActiveDays.add(key);
    }
  }

  const useDailyRecentWindow =
    uniqueEdfs.length === 0 ||
    recentActiveDays.size >= 2 ||
    minSubmittedMs === null ||
    minSubmittedMs >= recentWindowStart;

  const bucketStarts: number[] = [];
  const bucketEnds: number[] = [];
  const points: StatusMatrixPoint[] = [];

  if (useDailyRecentWindow) {
    for (let i = 0; i < bucketCount; i++) {
      const bStart = recentWindowStart + i * dayMs;
      const bEnd = bStart + dayMs - 1;
      const d = new Date(bStart);
      const shortLabel =
        i === bucketCount - 1
          ? 'Today'
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const fullLabel =
        i === bucketCount - 1
          ? `Today (${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
          : i === bucketCount - 2
          ? `Yesterday (${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`
          : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

      bucketStarts.push(bStart);
      bucketEnds.push(bEnd);
      points.push({
        bucketIndex: i,
        shortLabel,
        fullLabel,
        total: 0,
        pending: 0,
        partiallyReceived: 0,
        received: 0,
        overdue: 0,
      });
    }
  } else {
    const startDate = new Date(minSubmittedMs!);
    const spanStart = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate(),
      0,
      0,
      0,
      0
    ).getTime();
    const totalSpan = Math.max(bucketCount * dayMs, endOfToday - spanStart);
    const stepMs = totalSpan / bucketCount;

    for (let i = 0; i < bucketCount; i++) {
      const bStart = spanStart + i * stepMs;
      const bEnd = i === bucketCount - 1 ? endOfToday : spanStart + (i + 1) * stepMs - 1;
      const dStart = new Date(bStart);
      const dEnd = new Date(bEnd);
      const shortLabel =
        i === bucketCount - 1
          ? 'Now'
          : dStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const fullLabel = `${dStart.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })} – ${dEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;

      bucketStarts.push(bStart);
      bucketEnds.push(bEnd);
      points.push({
        bucketIndex: i,
        shortLabel,
        fullLabel,
        total: 0,
        pending: 0,
        partiallyReceived: 0,
        received: 0,
        overdue: 0,
      });
    }
  }

  const findBucketIndex = (date: Date | null): number => {
    if (!date) return bucketCount - 1;
    const ms = date.getTime();
    if (ms <= bucketStarts[0]) return 0;
    if (ms >= bucketEnds[bucketCount - 1]) return bucketCount - 1;
    for (let i = 0; i < bucketCount; i++) {
      if (ms >= bucketStarts[i] && ms <= bucketEnds[i]) return i;
    }
    return bucketCount - 1;
  };

  const nowMs = referenceDate.getTime();

  for (const edf of uniqueEdfs) {
    const subDate = getEdfSubmittedDate(edf);
    const subIdx = findBucketIndex(subDate);
    points[subIdx].total += 1;

    const state = getEffectiveEdfState(edf, nowMs);
    if (state.effectiveStatus === 'Pending') {
      points[subIdx].pending += 1;
    } else if (state.effectiveStatus === 'Partially Received') {
      points[subIdx].partiallyReceived += 1;
    } else if (state.effectiveStatus === 'Received') {
      const compDate = getEdfCompletedDate(edf) || subDate;
      const compIdx = findBucketIndex(compDate);
      points[compIdx].received += 1;
    } else if (state.effectiveStatus === 'Overdue') {
      const reqDate = parseValidDate(edf.requiredDate) || subDate;
      const overdueIdx = findBucketIndex(reqDate);
      points[overdueIdx].overdue += 1;
    }
  }

  return {
    points,
    windowLabel: useDailyRecentWindow ? 'Last 8 days' : 'Activity span',
    trends: {
      total: computeSeriesDelta(points.map((p) => p.total), '0 records'),
      pending: computeSeriesDelta(points.map((p) => p.pending), 'Queue clear'),
      partiallyReceived: computeSeriesDelta(points.map((p) => p.partiallyReceived), 'None active'),
      received: computeSeriesDelta(points.map((p) => p.received), '0 fulfilled'),
      overdue: computeSeriesDelta(points.map((p) => p.overdue), 'Contained'),
    },
  };
}
