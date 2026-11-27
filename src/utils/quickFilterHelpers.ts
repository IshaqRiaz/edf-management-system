import { EDF, User } from '../types.ts';
import { getEffectiveEdfState } from './exportHelpers.ts';
import { parseRequiredDateTarget, calculateLiveTimer } from './timer.ts';

export type QuickFilterType = 'my-requests' | 'high-priority' | 'due-today';

const URGENT_PRIORITY_REGEX = /\b(urgent|high\s*priority|asap|emergency|critical|immediate)\b/i;

/**
 * Checks whether two Date instances fall on the same local calendar day.
 */
export function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Matches EDFs created by or requested for the currently signed-in user.
 */
export function matchesMyRequests(edf: EDF, user: User | null | undefined): boolean {
  if (!user) return false;
  const userName = String(user.name || '').trim().toLowerCase();
  const userPhone = String(user.phone || '').trim().toLowerCase();

  const createdBy = String(edf.createdBy || '').trim().toLowerCase();
  const requesterName = String(edf.requesterName || '').trim().toLowerCase();

  if (userPhone && createdBy === userPhone) return true;
  if (userName && (createdBy === userName || requesterName === userName)) return true;

  return false;
}

/**
 * Matches active (non-received) EDFs that are overdue, due within 24 hours,
 * or explicitly flagged with high-priority / urgent keywords in remarks or item notes.
 */
export function matchesHighPriority(edf: EDF, nowMs: number = Date.now()): boolean {
  const state = getEffectiveEdfState(edf, nowMs);
  if (state.isReceived) return false;

  if (state.isOverdue || edf.status === 'Overdue' || Boolean(edf.isOverdue)) {
    return true;
  }

  const timer = calculateLiveTimer(edf.requiredDate, edf.status);
  if (timer.isOverdue || timer.color === 'orange' || timer.isTodayOrTomorrow) {
    return true;
  }

  if (edf.remarks && URGENT_PRIORITY_REGEX.test(edf.remarks)) {
    return true;
  }

  if (
    edf.items?.some(
      (it) =>
        (it.remarks && URGENT_PRIORITY_REGEX.test(it.remarks)) ||
        (it.justification && URGENT_PRIORITY_REGEX.test(it.justification))
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Matches active (non-received) EDFs whose requiredDate falls on today's local calendar date.
 */
export function matchesDueToday(edf: EDF, nowMs: number = Date.now()): boolean {
  const state = getEffectiveEdfState(edf, nowMs);
  if (state.isReceived) return false;
  if (!edf.requiredDate) return false;

  const target = parseRequiredDateTarget(edf.requiredDate);
  if (Number.isNaN(target.getTime())) return false;

  const today = new Date(nowMs);
  return isSameLocalCalendarDay(target, today);
}

/**
 * Evaluates whether an EDF satisfies the active quick filter chip.
 */
export function matchesQuickFilter(
  edf: EDF,
  quickFilter: QuickFilterType | null,
  user: User | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!quickFilter) return true;
  switch (quickFilter) {
    case 'my-requests':
      return matchesMyRequests(edf, user);
    case 'high-priority':
      return matchesHighPriority(edf, nowMs);
    case 'due-today':
      return matchesDueToday(edf, nowMs);
    default:
      return true;
  }
}
