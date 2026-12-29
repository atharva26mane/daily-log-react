// Clock times in a sentence, worked out by code (not guessed by the AI). Ported 1:1 from the old
// index.html NLP block (~8481-8541): `findTimes` (window.__nlpTimes), `replyTimes` (window.__timesIn)
// and window.__timesMatch.
import type { HHMM } from '../time/day';

export interface FoundTime {
  time: HHMM;
  /** No am/pm and no 24-hour hint ("at 3.45"): 1-6 were guessed as pm. */
  ambiguous: boolean;
  /** Index in the (padded, lower-cased) sentence; used for ordering. */
  at: number;
}

const pad = (n: number) => (n < 10 ? '0' : '') + n;

/** Every clock time in a sentence, in order. */
export function findTimes(raw: unknown): FoundTime[] {
  const t =
    ' ' +
    String(raw || '')
      .toLowerCase()
      .replace(/(\d)\.([0-5]\d)(?=\s*[ap]\.?m\b)/g, '$1:$2') // 3.45 pm -> 3:45 pm
      .replace(/(\b(?:at|by|@)\s*\d{1,2})\.([0-5]\d)\b/g, '$1:$2') // at 3.45 -> at 3:45
      .replace(/[.,!?]/g, ' ') +
    ' ';
  const found: FoundTime[] = [];
  let m: RegExpExecArray | null;
  let re: RegExp;
  const evening = /\b(evening|afternoon|night|tonight|shaa?m|raat|dopahar)\b/.test(t);
  const morning = /\b(morning|subah)\b/.test(t);
  // Ask E: a meal or bed word next to the hour says which half of the day ("8 dinner" is 20:00, "8 breakfast" 08:00).
  const near = (at: number): 'am' | 'pm' | '' => {
    let best = 99;
    let out: 'am' | 'pm' | '' = '';
    const hw = /\b(dinner|supper|bed|bedtime|breakfast)\b/g;
    let w: RegExpExecArray | null;
    while ((w = hw.exec(t))) {
      const d = Math.abs(w.index - at);
      if (d <= 28 && d < best) {
        best = d;
        out = w[1] === 'breakfast' ? 'am' : 'pm';
      }
    }
    return out;
  };
  function put(at: number, h: number, mi: number, ap: string, bare?: boolean) {
    if (mi < 0 || mi > 59) return;
    let amb = false;
    if (ap) {
      if (h < 1 || h > 12) return;
      h = (h % 12) + (ap === 'p' ? 12 : 0);
    } else if (bare) {
      if (h < 0 || h > 23) return;
      const hint = h >= 1 && h <= 12 ? near(at) : '';
      if (hint) h = (h % 12) + (hint === 'pm' ? 12 : 0);
      else if (h >= 1 && h <= 12) {
        if (morning) h = h % 12;
        else if (evening) h = (h % 12) + 12;
        else {
          amb = true;
          if (h <= 6) h += 12;
        }
      }
    } else if (h < 0 || h > 23) return;
    found.push({ time: pad(h) + ':' + pad(mi), ambiguous: amb, at });
  }
  re = /\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\b/g;
  while ((m = re.exec(t))) put(m.index, +m[1], +(m[2] || 0), m[3]);
  // "6 baje" (before the HH:MM pass, so "6:30 baje" is read here); "raat 1 baje" is at night
  re = /\b(\d{1,2})(?::([0-5]\d))?\s*baje\b/g;
  while ((m = re.exec(t))) {
    const h = +m[1];
    if (/\braat\b/.test(t) && (h <= 4 || h === 12)) found.push({ time: pad(h % 12) + ':' + (m[2] || '00'), ambiguous: false, at: m.index });
    else put(m.index, h, +(m[2] || 0), '', true);
  }
  re = /\b(0\d|1[3-9]|2[0-3]|[01]?\d):([0-5]\d)\b(?!\s*[ap]\.?m)/g;
  while ((m = re.exec(t))) {
    const h0 = +m[1];
    const lead = /^0\d$/.test(m[1]);
    put(m.index, h0, +m[2], '', !(lead || h0 === 0 || h0 >= 13));
  }
  re = /\b(quarter|half|\d{1,2})\s+(to|past)\s+(\d{1,2})\b(?!\s*[:.]\d)(?:\s*([ap])\.?m\b)?/g;
  while ((m = re.exec(t))) {
    // "2 to 3 rotis", "8 to 10 pushups" are counts, not times
    if (/^\d/.test(m[1]) && !m[4] && !/\b(?:at|by|@)\s*$/.test(t.slice(0, m.index))) {
      const after = t.slice(m.index + m[0].length);
      if (+m[1] % 5 || !/^\s*(?:$|(?:to|in|for|at|today|tonight|tomorrow|morning|evening|daily|and)\b)/.test(after))
        continue;
    }
    let n = m[1] === 'quarter' ? 15 : m[1] === 'half' ? 30 : +m[1];
    let hh = +m[3];
    if (m[2] === 'to') {
      hh = hh - 1;
      n = 60 - n;
      if (m[1] === 'half') n = 30;
    }
    if (hh < 0) hh = 23;
    if (m[4]) put(m.index, hh === 0 ? 12 : hh, n, m[4]);
    else put(m.index, hh === 0 ? 12 : hh, n, '', true);
  }
  re = /\b(\d{1,2})\s*o'?clock\b/g;
  while ((m = re.exec(t))) put(m.index, +m[1], 0, '', true);
  re = /\b(?:at|by|@)\s*(\d{1,2})\b(?!\s*[:.]?\d|\s*[ap]\.?m\b|\s*(?:o'?clock|to|past)\b)/g;
  while ((m = re.exec(t))) {
    const h1 = +m[1];
    if (h1 >= 1 && h1 <= 12) put(m.index, h1, 0, '', true);
  }
  // "8 dinner", "10 bed": an hour said right before a meal or bed word
  re = /\b(\d{1,2})\s+(?=(?:for\s+|before\s+|after\s+)?(?:dinner|supper|breakfast|lunch|bed|bedtime)\b)/g;
  while ((m = re.exec(t))) {
    const h2 = +m[1];
    const before = t.slice(0, m.index);
    if (h2 >= 1 && h2 <= 12 && !/[:.]$/.test(before) && !/\b(?:at|by|@)\s*$/.test(before))
      put(m.index, h2, 0, '', true);
  }
  re = /\b(noon|midday|midnight)\b/g;
  while ((m = re.exec(t))) found.push({ time: m[1] === 'midnight' ? '00:00' : '12:00', ambiguous: false, at: m.index });
  found.sort((x, y) => x.at - y.at);
  return found.filter((f, i) => !i || f.at !== found[i - 1].at);
}

/** Every time in the AI's own sentence, as HH:MM. A time without am/pm counts as both am and pm. */
export function replyTimes(reply: unknown): HHMM[] {
  const out: HHMM[] = [];
  findTimes(reply).forEach((f) => {
    out.push(f.time);
    if (f.ambiguous) {
      const h = +f.time.slice(0, 2);
      out.push(pad((h + 12) % 24) + f.time.slice(2));
    }
  });
  const t = String(reply || '').toLowerCase();
  const re = /\b(\d{1,2}):([0-5]\d)\b(?!\s*[ap]\.?m)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    out.push(pad(+m[1] % 24) + ':' + m[2]);
    if (+m[1] >= 1 && +m[1] <= 12) out.push(pad((+m[1] + 12) % 24) + ':' + m[2]);
  }
  return out;
}

/** Do all cards agree with the time the AI wrote in its sentence? (A sentence with no time agrees with any card.) */
export function timesMatch(reply: unknown, cards: ReadonlyArray<{ time?: string }>): boolean {
  const rt = replyTimes(reply);
  return cards.every((c) => !c.time || !rt.length || rt.indexOf(c.time) >= 0);
}
