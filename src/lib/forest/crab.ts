// The crab pal on the water tank: its mood and what it says. Ports `mood`, `palLine`, the "happy after a sip"
// rule of `pal`, `bubble` timing and `celebrate` of THE CRAB PAL block (old index.html ~9808-9868).
// The water plan (v1) state comes from the waterPlan area, so it is passed in as `plan`.
import type { Entry } from '../storage/types';
import { dayMin, fmtNum, hm } from '../home/format';

export type CrabMood = 'happy' | 'asleep' | 'party' | 'sleepy' | 'ok';

export interface CrabPlan {
  /** `__wp.on()` */
  on: boolean;
  /** `__wp.today().L.status` */
  status?: string;
  /** The due / next sip of the plan. */
  due?: { amt: number; at: number } | null;
  next?: { amt: number; at: number } | null;
}

export interface CrabInput {
  nowMs: number;
  /** Day minutes now (00:00-03:59 = 1440+). */
  nowMin: number;
  total: number;
  goal: number;
  /** Profile wake / bed ("HH:MM"). */
  wake?: string;
  bed?: string;
  /** Today's water entries (timed sips). */
  waters: readonly Pick<Entry, 'time'>[];
  plan: CrabPlan | null;
  celebUntil: number;
  happyUntil: number;
}

/**
 * Mood order: celebrating > asleep > goal party > just drank > behind (sleepy) > ok.
 * OLD-BUG: wake/bed are plain minutes (no 4 AM shift) but `now` is shifted (00:00-03:59 -> 1440+). With a wake time
 * before 04:00 the crab reads as asleep in the early morning. Kept.
 */
export function crabMood(i: CrabInput): CrabMood {
  const wp = (i.wake || '06:30').split(':');
  const bp = (i.bed || '23:00').split(':');
  const wake = +wp[0] * 60 + (+wp[1] || 0);
  let bed = +bp[0] * 60 + (+bp[1] || 0);
  if (bed <= wake) bed += 1440;
  const now = i.nowMin;
  if (i.nowMs < i.celebUntil) return 'happy';
  if (now < wake - 15 || now > bed) return 'asleep';
  if (i.total >= i.goal) return 'party';
  if (i.nowMs < i.happyUntil) return 'happy';
  let behind = false;
  if (i.plan && i.plan.on) behind = i.plan.status === 'behind';
  else {
    const ws = i.waters.map((e) => dayMin(e.time)).filter((m): m is number => m !== null);
    const last = ws.length ? Math.max(...ws) : null;
    const frac = Math.max(0, Math.min(1, (now - wake) / Math.max(240, bed - 60 - wake)));
    behind = (last === null ? now - wake > 90 : now - last > 150) || i.total < i.goal * frac * 0.6;
  }
  return behind ? 'sleepy' : 'ok';
}

/** "250 ml now" / "250 ml at 14:00" from the water plan, else ''. */
export function planNext(plan: CrabPlan | null): string {
  if (!plan || !plan.on) return '';
  const s = plan.due || plan.next;
  return s ? s.amt + ' ml ' + (plan.due ? 'now' : 'at ' + hm(s.at)) : '';
}

export function crabLine(m: CrabMood, total: number, goal: number, plan: CrabPlan | null): string {
  const left = Math.max(0, goal - total);
  const nx = planNext(plan);
  if (m === 'asleep') return 'Shh. Sleeping. See you in the morning.';
  if (m === 'party') return 'We did it! ' + fmtNum(total) + ' ml today.';
  if (m === 'happy') return 'Ahh, that felt good.';
  if (m === 'sleepy') return 'I am drying out... ' + (nx ? nx + '?' : 'a glass with me?');
  return fmtNum(total) + ' ml so far. ' + (nx ? 'Next: ' + nx + '.' : fmtNum(left) + ' ml to go.');
}

export const CRAB_HAPPY_MS = 5000;
export const CRAB_BOOT_QUIET_MS = 4000;
export const CRAB_BUBBLE_MS = 3200;
export const CRAB_TAP_BUZZ = 8;

/** After a redraw: water went up (not in the first 4 s after start) -> happy for 5 s. Returns the new happyUntil. */
export function happyAfterSip(
  lastTotal: number | null,
  total: number,
  nowMs: number,
  bootAt: number,
  happyUntil: number,
): number {
  if (lastTotal !== null && total > lastTotal && nowMs - bootAt > CRAB_BOOT_QUIET_MS) return nowMs + CRAB_HAPPY_MS;
  return happyUntil;
}

/** CSS classes of the crab. */
export function crabClass(m: CrabMood): { cls: string; slow: boolean } {
  return {
    cls: 'pal m-' + m + (m === 'happy' || m === 'party' ? ' bounce' : ''),
    slow: m === 'sleepy' || m === 'asleep',
  };
}

export function crabAria(line: string): string {
  return 'Crab: ' + line;
}
