// One live line per place on the More page, from the same rules the places themselves use.
import { clock12, homeToMin } from '../../lib/home/next';
import { firstDay, forestStats } from '../../lib/forest/forest';
import { activePlans, progress, type PlanItem, type PlanTodo } from '../../lib/plans/plans';
import { weekScore } from '../../lib/social/leaderboard';
import { dueSoon } from '../../lib/social/snippets';
import type { AllData, Settings } from '../../lib/storage/types';
import { getTodayKey, mondayOf, shiftDateKey } from '../../lib/time/day';
import { habitsOn } from '../../lib/track/habits';
import { dosesOn, lowLines, meds } from '../../lib/track/meds';
import { weightStats } from '../../lib/track/weight';
import { counters, tapsOn } from '../../lib/track/counters';
import { dayEntries, getWaterTotal } from '../../lib/water/amount';
import type { PlaceId } from './art';

export interface LinesIn {
  data: AllData;
  settings: Settings;
  goal: number;
  now: Date;
  /** on the leaderboard */
  member: boolean;
  snippets: { ready: boolean; groups: number; loaded: boolean; unseen: number };
}

export function placeLines(i: LinesIn): Record<PlaceId, string> {
  const { data, settings: s, goal, now } = i;
  const today = getTodayKey(now);
  const waterOf = (k: string) => getWaterTotal(dayEntries(data, k));

  let days = 0;
  let met = 0;
  for (let k = mondayOf(today); k <= today; k = shiftDateKey(k, 1)) {
    days++;
    if (waterOf(k) >= goal) met++;
  }

  const todos = s.todos as PlanTodo[] | undefined;
  // copies: reading progress may tick a step whose to-do is done
  const act = activePlans(
    ((s.plans || []) as PlanItem[]).map((p) => ({ ...p, steps: p.steps.map((x) => ({ ...x })) })),
  );
  const one = act.length === 1 ? progress(act[0], todos) : null;

  const st = forestStats(firstDay(data, today), today, waterOf, goal);
  const custom = ((s.reminders && s.reminders.custom) || []).filter((x) => x.on !== false);
  const next = dueSoon(custom, now)[0];
  const doses = dosesOn(s, today);
  const low = lowLines(s).length;
  const hab = habitsOn(s, today);
  const kg = weightStats(data, now).week;
  const sn = i.snippets;
  const cs = counters(s);
  const marked = cs.reduce((n, c) => n + tapsOn(s, c.id, today).length, 0);

  return {
    insights: 'Goal met ' + met + ' of ' + days + (days === 1 ? ' day' : ' days'),
    plans: one ? one.d + ' of ' + one.n + ' steps done' : act.length ? act.length + ' plans going' : 'Pick a big goal',
    snippets: !sn.ready
      ? 'Sign in to share'
      : sn.unseen
        ? sn.unseen + ' new to open'
        : sn.loaded && !sn.groups
          ? 'Start a group'
          : 'Share a moment',
    forest: st.trees ? st.trees + (st.trees === 1 ? ' tree' : ' trees') + ' so far' : 'Grow your first tree',
    friends: i.member
      ? weekScore(today, { data, todos: s.todos, goal, waterTotal: getWaterTotal }).points + ' points this week'
      : 'Join the leaderboard',
    reminders: next
      ? 'Next at ' + clock12(homeToMin(next.time))
      : custom.length
        ? custom.length + ' set'
        : 'None set yet',
    meds: low
      ? low + ' running low'
      : doses.length
        ? doses.filter((d) => d.at).length + ' of ' + doses.length + ' taken'
        : meds(s).length
          ? 'None due today'
          : 'None added yet',
    habits: hab.length ? hab.filter((x) => x.done).length + ' of ' + hab.length + ' done' : 'None added yet',
    weight: isNaN(kg) ? 'Not logged this week' : Math.round(kg * 10) / 10 + ' kg this week',
    counts: !cs.length ? 'None added yet' : marked ? marked + ' marked today' : 'Nothing marked today',
  };
}
