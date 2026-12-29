// Common change requests understood here with no AI call. Anything unclear goes to the AI.
// Ported from the old index.html `STOPW`, `resolveEntries`, `cardFrom`, `TIMEPAIR`, `localCommand`
// and `LOGCHG_RE` (~4135-4225).
import { categoryState } from '../categories/categories';
import { getDayEntries } from '../entries/entries';
import type { Entry } from '../storage/types';
import { getTodayKey, shiftDateKey, timeToSortMinutes, type DayKey } from '../time/day';
import { timeNear } from '../nlp/clock';
import { AI_ACTIONS, UI_SET, actionCard } from './actions';
import { designFromWords, worldFromWords } from '../settings/look';
import { TIME_FIELDS } from './normalize';
import type { ActionArgs, AiEnv, AiWorld, Proposal, UiKey } from './types';

export const STOPW = new Set([
  'my',
  'the',
  'that',
  'this',
  'last',
  'latest',
  'recent',
  'recently',
  'entry',
  'entries',
  'log',
  'logs',
  'logged',
  'line',
  'item',
  'just',
  'one',
  'time',
  'from',
  'for',
  'today',
  'yesterday',
  'please',
  'and',
  'with',
  'was',
  'added',
  'add',
  'wrong',
  'previous',
  'newest',
  'first',
  'of',
  'to',
  'in',
  'at',
  'on',
  'did',
  'had',
  'have',
  'which',
  'what',
]);

export interface EntryHit {
  k: DayKey;
  e: Entry;
}

/** Find the log entries (today and yesterday) a phrase like "my last idli entry" points to. */
export function resolveEntries(
  phrase: unknown,
  w: AiWorld,
  now: Date,
): { cands: EntryHit[]; wantLast: boolean; latest: EntryHit | undefined } {
  const p = String(phrase).toLowerCase();
  const wantLast = /\b(last|latest|recent|recently|just|previous|newest)\b/.test(p);
  const today = getTodayKey(now);
  const yest = shiftDateKey(today, -1);
  const keys = /\byesterday\b/.test(p) ? [yest] : /\btoday\b/.test(p) ? [today] : [today, yest];
  const toks = (p.match(/[a-z0-9]+/g) || []).filter((x) => x.length >= 3 && !STOPW.has(x));
  const cats = categoryState(w.settings).categories;
  const list: EntryHit[] = [];
  keys.forEach((k) => getDayEntries(w.data, k).forEach((e) => list.push({ k, e })));
  const cands = list
    .filter((x) =>
      toks.length
        ? toks.some(
            (t) =>
              new RegExp('\\b' + t).test(String(x.e.text).toLowerCase()) ||
              x.e.cat === t ||
              (cats.find((c) => c.id === x.e.cat) || { name: '' }).name.toLowerCase().indexOf(t) === 0,
          )
        : wantLast,
    )
    .sort(
      (x, y) =>
        (x.k === y.k ? 0 : x.k === today ? 1 : -1) ||
        timeToSortMinutes(x.e.time) - timeToSortMinutes(y.e.time) ||
        (x.e.createdAt || 0) - (y.e.createdAt || 0),
    );
  return { cands, wantLast, latest: cands[cands.length - 1] };
}

/** A card for one action, or the refusal text (old cardFrom). */
export function cardFrom(
  name: string,
  args: ActionArgs,
  w: AiWorld,
  env: AiEnv,
): { msg: string } | { card: Proposal; detail: string } {
  const r = AI_ACTIONS[name].plan(args, w, env);
  if ('err' in r) return { msg: 'I did not change anything. ' + r.err };
  return { card: actionCard(name, args, r), detail: r.detail };
}

export const TIMEPAIR =
  /\b(wake(?:\s*up)?|sleep|bed(?:\s*time)?|bedtime|breakfast|lunch|dinner)(?:\s*time)?\s*(?:to|at|=|is)?\s*(\d{1,2}(?:\s*[:.]\s*\d{2})?\s*(?:[ap]\.?\s*m\.?)?)(?!\d)(?!\s*(?!(?:a\.?m|p\.?m|and|in|from|today|tomorrow|tonight|please|now|daily|every|onwards|sharp|baje|o'?clock|wake|sleep|bed|bedtime|breakfast|lunch|dinner)\b)[a-z])/gi;

/** null: not a command handled here. { msg }: an answer with nothing to apply. { cards, reply }: cards to Apply. */
export type LocalCommand = null | { msg: string } | { cards: Proposal[]; reply: string };

const DESIGN_NOUN = '(?:design|look|style|ui|layout)';
const DESIGN_KIND = '(?:old|previous|classic|earlier|original|new|living)';
/** "use the old design", "go back to the previous look", "turn on the new worlds" */
const DESIGN_RE = new RegExp(
  '^(?:i want(?: to)?\\s+)?(?:(?:use|show|change|switch|set|go|move|return|bring|give|get|take|put|try|turn on|want|have)\\b(?:\\s+(?:me|us|back|to|on|the|my|app))*\\s+)?(?:the\\s+)?' +
    '(' +
    DESIGN_KIND +
    ')\\s+(?:app\\s+)?(?:' +
    DESIGN_NOUN +
    '|(?:living\\s+)?worlds)(?:\\s+(?:back|again|now|please|of the app|on))*[.! ]*$',
  'i',
);
/** "change the design to classic", "set the look to new" */
const DESIGN_TO_RE = new RegExp(
  '^(?:change|switch|set|put|turn|make)\\s+(?:the\\s+|my\\s+)?(?:app\\s+)?' +
    DESIGN_NOUN +
    '\\s+(?:back\\s+)?(?:to\\s+)?(?:the\\s+)?(' +
    DESIGN_KIND +
    ')(?:\\s+(?:one|worlds|design|look))?[.! ]*$',
  'i',
);
const DESIGN_OFF_RE = new RegExp(
  '^(?:turn|switch)\\s+off\\s+(?:the\\s+)?(new|living|old|previous)\\s+(?:' + DESIGN_NOUN + '|worlds)[.! ]*$',
  'i',
);
const WORLD_WORD = '(forest|volcano|himalayas?|ocean|sea|monsoon)';
const THEME_RE = new RegExp(
  '\\b(?:theme|world)\\b.*?\\b' + WORLD_WORD + '\\b|\\b' + WORLD_WORD + '\\b.*\\b(?:theme|world)\\b',
  'i',
);

/** The design switch, or null when the line is not about it. */
export function designCommand(t: string): 'new' | 'previous' | null {
  const off = DESIGN_OFF_RE.exec(t);
  if (off) return designFromWords(off[1]) === 'new' ? 'previous' : 'new';
  const m = DESIGN_RE.exec(t) || DESIGN_TO_RE.exec(t);
  return m ? designFromWords(m[1]) : null;
}

export function localCommand(raw: unknown, w: AiWorld, env: AiEnv): LocalCommand {
  const t = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^(?:(?:hey|hi|ok|okay|please|kindly|can you|could you|would you)[ ,]+)+/i, '');
  const design = designCommand(t);
  const useTheme = /^(?:use|show(?: me)?|try|go to)\s+(?:the\s+)?/i.test(t) ? THEME_RE.exec(t) : null;
  if (
    !design &&
    !useTheme &&
    !/^(?:please\s+)?(?:change|set|move|update|edit|make|turn|switch|delete|remove|erase|correct)\b/i.test(t)
  )
    return null;
  const one = (name: string, args: ActionArgs, verb?: string): LocalCommand => {
    const c = cardFrom(name, args, w, env);
    return 'msg' in c
      ? { msg: c.msg }
      : { cards: [c.card], reply: 'I will ' + (verb || 'change') + ': ' + c.detail + '. Okay?' };
  };
  if (design) return one('setting_set', { key: 'design', value: design }, 'change the design');
  // wake, sleep and meal times
  const pairs: Record<string, string> = {};
  let m: RegExpExecArray | null;
  const re = new RegExp(TIMEPAIR.source, TIMEPAIR.flags);
  while ((m = re.exec(t))) {
    const key = m[1].toLowerCase().replace(/\s+/g, '_');
    const f =
      (Object.prototype.hasOwnProperty.call(TIME_FIELDS, key) ? TIME_FIELDS[key] : '') ||
      (/^bed/i.test(m[1]) ? 'bed' : /^wake/i.test(m[1]) ? 'wake' : '');
    if (f) pairs[f] = m[2].replace(/\s+/g, '');
  }
  if (
    Object.keys(pairs).length &&
    !/^(?:please\s+)?(?:delete|remove|erase)\b/i.test(t) &&
    !/\btime\s+(?:of|for)\b/i.test(t)
  )
    return one('set_times', pairs, 'change your times');
  // water goal
  m = /\b(?:water\s+)?goal\b.*?\b(?:to|at|=)\s*(\d[\d,.]*)\s*(ml|l|litres?|liters?)?/i.exec(t);
  // "steps goal" or "protein goal" is not the water goal
  const kind = /\b([a-z]+)\s+goal\b/i.exec(t)?.[1];
  const otherGoal =
    !!kind && !/\b(?:water|paani|pani)\b/i.test(t) && !/^(?:my|the|a|daily|set|change|update|edit|make)$/i.test(kind);
  if (m && !otherGoal) {
    let v = parseFloat(m[1].replace(/,/g, ''));
    if (m[2] && /^l/i.test(m[2])) v *= 1000;
    return one('set_water_goal', { ml: Math.round(v) }, 'change the water goal');
  }
  // dynamic water plan
  m =
    /\b(?:turn|switch)\s+(on|off)\s+(?:the\s+|my\s+)?(?:dynamic\s+)?water\s+plan|\b(?:dynamic\s+)?water\s+plan\b.*\b(on|off)\b/i.exec(
      t,
    );
  if (m) return one('water_plan', { on: (m[1] || m[2]).toLowerCase() === 'on' }, 'change the water plan');
  // display settings
  const onoff = /\b(on|show|enable|enabled)\b/i.test(t)
    ? 'on'
    : /\b(off|hide|disable|disabled)\b/i.test(t)
      ? 'off'
      : '';
  const uiList: [RegExp, UiKey][] = [
    [/copy\s*button/i, 'copy_button'],
    [/vibration|haptic/i, 'vibration'],
    [/water\s*sound|sound/i, 'water_sound'],
  ];
  const ui = uiList.find((x) => x[0].test(t));
  if (ui)
    return onoff
      ? one('setting_set', { key: ui[1], value: onoff }, 'change a setting')
      : { msg: 'Do you want ' + UI_SET[ui[1]].name + ' on or off?' };
  m = THEME_RE.exec(t);
  if (m && !/\b(?:remind\w*|to-?dos?|tasks?|entry|log)\b/i.test(t))
    return one('setting_set', { key: 'theme', value: worldFromWords(m[1] || m[2]) }, 'change the theme');
  m = /\b(?:text|font)\s*size\b.*?\b(normal|default|large|big|extra\s*large|xl)\b/i.exec(t);
  if (m) return one('setting_set', { key: 'text_size', value: m[1] }, 'change the text size');
  // a log entry: delete it, or change its time
  const today = getTodayKey(env.now);
  const pick = (phrase: string, after: (x: EntryHit) => LocalCommand): LocalCommand => {
    const r = resolveEntries(phrase, w, env.now);
    if (!r.cands.length) return null;
    if (r.cands.length > 1 && !r.wantLast)
      return {
        msg:
          'Which entry do you mean? ' +
          r.cands
            .slice(-3)
            .reverse()
            .map((x) => '"' + x.e.text + '" (' + x.e.time + ', ' + (x.k === today ? 'today' : 'yesterday') + ')')
            .join('; ') +
          '. Say "last" for the newest one.',
      };
    const x = r.cands.length === 1 ? r.cands[0] : (r.latest as EntryHit);
    return after(x);
  };
  m = /^(?:please\s+)?(?:delete|remove|erase)\s+(.+)$/i.exec(t);
  if (m && !/\b(reminders?|to-?dos?|tasks?|categor\w*|plan|goal|alerts?|theme|setting)\b/i.test(m[1])) {
    return pick(m[1], (x) => one('log_delete', { ref: { t: 'log', key: x.k, id: x.e.id } }, 'delete'));
  }
  m =
    /^(?:please\s+)?(?:edit|change|move|update|set|correct)\s+(?:the\s+)?(?:time|timing)\s+(?:of|for)\s+(?:my\s+|the\s+)?(.+?)\s+to\s+(.+)$/i.exec(
      t,
    ) || /^(?:please\s+)?(?:edit|change|move|update|set|correct)\s+(?:my\s+|the\s+)?(.+?)\s+time\s+to\s+(.+)$/i.exec(t);
  if (m) {
    const mm = m;
    if (/\b(reminders?|to-?dos?|tasks?)\b/i.test(mm[1])) return null;
    return pick(mm[1], (x) => {
      const nt = timeNear(mm[2], x.e.time);
      return nt
        ? one('log_edit', { ref: { t: 'log', key: x.k, id: x.e.id }, time: nt }, 'change')
        : { msg: 'I am not sure about the time. What time should it be? For example "8:15 am".' };
    });
  }
  return null;
}

/** A message that asks to change or delete a log entry (old LOGCHG_RE). */
export const LOGCHG_RE =
  /^(?:please\s+)?(?:delete|remove|erase)\b|\b(?:edit|change|move|update|correct)\b[^.]*\b(?:entry|entries|log|logged)\b|\btime of my\b/i;
