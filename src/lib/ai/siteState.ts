// A short, current description of the site for the AI, with ids the AI must use.
// Ported from the old index.html `buildSiteState` (~4093-4117) and `ACTIONS_SCHEMA` (~4086).
// The old code kept the id map in the global `aiIdMap`; here it is returned next to the text.
import { getDayEntries } from '../entries/entries';
import { waterTargetOf } from '../storage/store';
import { getTodayKey, shiftDateKey, sortEntries } from '../time/day';
import { AI_ACTION_NAMES, SIG_LABELS, SIG_NAMES } from './actions';
import { waterUnits } from './water';
import type { AiWorld, IdRef } from './types';

/** What the dynamic water plan says now (old window.__wp2ui.plan(), owned by the water plan area). */
export interface Wp2PlanInfo {
  drunk?: number;
  goal?: number;
  status?: string;
}

export interface SiteState {
  text: string;
  idMap: Record<string, IdRef>;
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function buildSiteState(w: AiWorld, now: Date, wp2Plan?: () => Wp2PlanInfo | null | undefined): SiteState {
  const idMap: Record<string, IdRef> = {};
  const S = w.settings;
  const p = S.profile || {};
  const mt = S.mealTimes || {};
  const u = waterUnits(S);
  const L: string[] = [];
  const target = waterTargetOf(S);
  const today = getTodayKey(now);
  const yest = shiftDateKey(today, -1);
  L.push('SITE STATE (what is set right now; use these ids exactly):');
  L.push(
    '- name: ' +
      (S.name || 'not set') +
      '; water goal ' +
      target +
      ' ml; bottle ' +
      (u.bottle ? u.bottle + ' ml' : 'not set') +
      '; glass ' +
      u.glass +
      ', cup ' +
      u.cup +
      ', katori ' +
      u.katori +
      ' ml',
  );
  L.push(
    '- display: theme ' +
      w.ui.theme +
      ', design ' +
      w.ui.design +
      ', text size ' +
      w.ui.text_size +
      ', vibration ' +
      w.ui.vibration +
      ', Copy button ' +
      w.ui.copy_button +
      ', water sound ' +
      w.ui.water_sound,
  );
  L.push(
    '- times: wake ' +
      (p.wake || 'not set') +
      ', sleep ' +
      (p.bed || 'not set') +
      ', breakfast ' +
      (mt.breakfast || '08:30') +
      ', lunch ' +
      (mt.lunch || '13:00') +
      ', dinner ' +
      (mt.dinner || '20:30'),
  );
  let plan = '';
  try {
    const P = wp2Plan && wp2Plan();
    if (P) plan = '; today ' + (P.drunk || 0) + ' of ' + (P.goal || target) + ' ml' + (P.status ? ', ' + P.status : '');
  } catch {
    // the old code ignored errors here too
  }
  L.push('- dynamic water plan: ' + (!S.wp2 || S.wp2.on !== false ? 'on' : 'off') + plan);
  const sig = ((S.wp2 && S.wp2.sig) || [])
    .filter((s) => s && now.getTime() - s.at < 36 * 3600000 && has(SIG_LABELS, s.kind))
    .map((s) => SIG_NAMES[s.kind] + ' ' + (SIG_LABELS[s.kind][s.v] || s.v));
  L.push('- body signals: ' + (sig.length ? sig.join(', ') : 'none saved'));
  const rems = ((S.reminders && S.reminders.custom) || []).slice(0, 12);
  L.push('- reminders: ' + (rems.length ? '' : 'none'));
  rems.forEach((r, i) => {
    const id = 'R' + (i + 1);
    idMap[id] = { t: 'rem', id: r.id };
    const days =
      r.days && r.days.length
        ? r.days.join() === '1,2,3,4,5'
          ? 'weekdays'
          : r.days.join() === '0,6'
            ? 'weekends'
            : 'some days'
        : 'every day';
    L.push('  ' + id + ' "' + r.label + '" at ' + r.time + ' ' + days + (r.on === false ? ' (off)' : ''));
  });
  const tds = (Array.isArray(S.todos) ? S.todos : []).filter((t) => !t.done).slice(0, 15);
  L.push('- open to-dos: ' + (tds.length ? '' : 'none'));
  tds.forEach((t, i) => {
    const id = 'T' + (i + 1);
    idMap[id] = { t: 'todo', id: t.id };
    L.push('  ' + id + ' "' + t.text + '" ' + t.when + (t.time ? ' at ' + t.time : ''));
  });
  let n = 0;
  const logs: string[] = [];
  [today, yest].forEach((k) =>
    sortEntries(getDayEntries(w.data, k)).forEach((e) => {
      if (n >= 30) return;
      n++;
      const id = 'L' + n;
      idMap[id] = { t: 'log', key: k, id: e.id };
      logs.push(
        '  ' +
          id +
          ' ' +
          (k === today ? 'today' : 'yesterday') +
          ' ' +
          e.time +
          ' [' +
          e.cat +
          '] ' +
          String(e.text).slice(0, 60),
      );
    }),
  );
  L.push('- logs (today and yesterday): ' + (logs.length ? '' : 'none'));
  logs.forEach((x) => L.push(x));
  return { text: L.join('\n'), idMap };
}

/** Response schema for "actions" (old ACTIONS_SCHEMA). */
export const ACTIONS_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      name: { type: 'STRING', enum: AI_ACTION_NAMES },
      args: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          text: { type: 'STRING' },
          category: { type: 'STRING' },
          time: { type: 'STRING' },
          when: { type: 'STRING' },
          label: { type: 'STRING' },
          repeat: { type: 'STRING' },
          on: { type: 'BOOLEAN' },
          wake: { type: 'STRING' },
          bed: { type: 'STRING' },
          breakfast: { type: 'STRING' },
          lunch: { type: 'STRING' },
          dinner: { type: 'STRING' },
          ml: { type: 'NUMBER' },
          kind: { type: 'STRING' },
          level: { type: 'NUMBER' },
          key: { type: 'STRING' },
          value: { type: 'STRING' },
          name: { type: 'STRING' },
          hide: { type: 'BOOLEAN' },
          keywords: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
    required: ['name', 'args'],
  },
} as const;
