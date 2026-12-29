import { describe, expect, it } from 'vitest';
import { homeGreeting, greetingFor, greetingWithName } from '../../src/lib/home/greeting';
import { PROVERBS, proverbDay, proverbFor, proverbVisible } from '../../src/lib/home/proverb';
import {
  clock12,
  homeItems,
  homeNowMin,
  homeToMin,
  homeView,
  inWords,
  itemText,
  laterRow,
  nextCard,
  ALL_SET,
} from '../../src/lib/home/next';
import type { HomeItemsInput } from '../../src/lib/home/next';
import { litTab, tabAction, TABS, SETTINGS_QUICK, bellBadge, bellRings } from '../../src/lib/home/tabs';
import { morningCard } from '../../src/lib/home/morning';
import type { MorningInput } from '../../src/lib/home/morning';
import { moodFor, seasonFor, sunMoon, skyColors, mixColor, hourOf, skyColorsOn } from '../../src/lib/home/sky';
import { heroDate, heroPart, heroScene, shouldCheer, todayOpenCount, CHEER_TEXT } from '../../src/lib/home/hero';
import { clockMin, dayMin, fmtNum, hm, nowDayMin } from '../../src/lib/home/format';
import { friendsCard, friendPerson } from '../../src/lib/home/friendsCard';
import {
  cleanJoinCode,
  goLink,
  launchGo,
  parseAppUrl,
  readUrlLinks,
  resolveGo,
  swGoMessage,
} from '../../src/lib/home/router';
import type { Todo } from '../../src/lib/storage/types';
import type { LbRow } from '../../src/lib/social/rpc';

const DAY = '2026-12-11';
const at = (h: number, m: number) => new Date(2026, 11, 11, h, m);
const todo = (id: string, text: string, time: string, due = DAY): Todo => ({
  id,
  text,
  when: 'today',
  due,
  time,
  done: false,
  created: 1,
});
// old home-next-tests.js fixture
const TODOS = [
  todo('t1', 'call the bank', '11:00'),
  todo('t2', 'gym bag ready', '17:00'),
  todo('t3', 'pay electricity bill', '09:00'),
  todo('t4', 'buy socks', ''),
];
const input = (o: Partial<HomeItemsInput> = {}): HomeItemsInput => ({
  now: at(10, 18),
  todayKey: DAY,
  todos: TODOS,
  reminders: [],
  plan: null,
  bottle: null,
  ...o,
});

describe('greeting', () => {
  it.each([
    [3, 59, 'Good night'],
    [4, 0, 'Good morning'],
    [10, 18, 'Good morning'], // old test: 10:18 -> Good morning
    [12, 0, 'Good afternoon'],
    [16, 59, 'Good afternoon'],
    [17, 0, 'Good evening'],
    [19, 5, 'Good evening'], // old test: 19:05 -> Good evening
    [21, 0, 'Good night'],
  ])('%i:%i -> %s', (h, m, g) => {
    expect(homeGreeting(at(h, m))).toBe(g);
  });

  it('old header greeting picks by date + hour and adds the name', () => {
    // 11 Dec, 10 h -> (11 + 10) % 2 = 1 -> 'Morning light'
    expect(greetingFor(at(10, 0))).toBe('Morning light');
    expect(greetingFor(at(9, 0))).toBe('Good morning');
    expect(greetingWithName(at(9, 0), ' Asha ')).toBe('Good morning, Asha');
    // 2 h: (11 + 2) % 2 = 1 -> 'Quiet hours'; 1 h -> 'Still up?'
    expect(greetingWithName(at(1, 0), 'Asha')).toBe('Still up, Asha?');
    expect(greetingWithName(at(1, 0), '')).toBe('Still up?');
  });
});

describe('proverb', () => {
  it('changes at 5 AM (OLD-BUG: not 4 AM) and is hidden on past days', () => {
    const a = proverbDay(at(4, 59).getTime());
    const b = proverbDay(at(5, 0).getTime());
    expect(b - a).toBe(1);
    expect(proverbFor(at(12, 0).getTime())).toBe(PROVERBS[proverbDay(at(12, 0).getTime()) % PROVERBS.length]);
    expect(PROVERBS.length).toBe(40);
    expect(proverbVisible(true)).toBe(false);
    expect(proverbVisible(false)).toBe(true);
  });
});

describe('home next', () => {
  it('time helpers', () => {
    expect(homeNowMin(at(2, 30))).toBe(1590);
    expect(homeNowMin(at(10, 18))).toBe(618);
    expect(homeToMin('09:00')).toBe(540);
    expect(homeToMin('1:30')).toBe(1530);
    expect(homeToMin('')).toBeNull();
    expect(homeToMin('9')).toBeNull();
    expect(clock12(540)).toBe('9:00 am');
    expect(clock12(660)).toBe('11:00 am');
    expect(clock12(720)).toBe('12:00 pm');
    expect(clock12(1530)).toBe('1:30 am');
    expect(clock12(null)).toBe('12:00 am');
    expect(inWords(0)).toBe('now');
    expect(inWords(-5)).toBe('now');
    expect(inWords(42)).toBe('in 42 min');
    expect(inWords(60)).toBe('in 1 h');
    expect(inWords(65)).toBe('in 1 h 5 min');
  });

  it('overdue to-do is urgent with its time; others come next / later (old home-next test)', () => {
    const I = homeItems(input());
    expect(I.late).toEqual([{ kind: 'todo', id: 't3', text: 'pay electricity bill', why: 'was due at 9:00 am' }]);
    const v = homeView(I);
    expect(v.first && itemText(v.first)).toBe('call the bank');
    const later = v.later.map((x) => itemText(x));
    expect(later).toEqual(['gym bag ready', 'buy socks']);
    expect(laterRow(v.later[1]).time).toBe('any time');
    expect(v.more).toBe(false);
  });

  it('a to-do as next up shows its time and how long until it (old: 11:00 am, in 42 min)', () => {
    const I = homeItems(input({ todos: [todo('a', 'call the bank', '11:00')] }));
    const c = nextCard(homeView(I).first!, at(10, 18));
    expect(c).toMatchObject({ time: '11:00 am', inText: 'in 42 min', what: 'call the bank', sub: 'To-do' });
    expect(c.actions).toEqual([
      { act: 'done', label: 'Mark done', id: 'a' },
      { act: 'todos', label: 'To-do list' },
    ]);
  });

  it('nothing left -> all set', () => {
    const v = homeView(homeItems(input({ todos: [] })));
    expect(v.first).toBeNull();
    expect(ALL_SET.what).toBe('All set');
  });

  it('to-dos from an earlier day are late; future ones and done ones are skipped', () => {
    const I = homeItems(
      input({
        todos: [
          todo('x', 'old one', '', '2026-12-09'),
          todo('y', 'tomorrow', '', '2026-12-12'),
          { ...todo('z', 'done', ''), done: true },
        ],
      }),
    );
    expect(I.late.map((x) => x.why)).toEqual(['from an earlier day']);
    expect(I.timed.length + I.open.length).toBe(0);
  });

  it('water plan: next sip first, sips before to-dos at the same time, only 2 sips in later', () => {
    const plan = {
      next: { now: false, at: 660, ml: 250, i: 1 },
      slots: [
        { i: 0, start: 540, state: 'past', planned: 250 },
        { i: 1, start: 660, state: 'next', planned: 250 },
        { i: 2, start: 720, state: 'future', planned: 200 },
        { i: 3, start: 780, state: 'future', planned: 200 },
        { i: 4, start: 840, state: 'future', planned: 0 },
        { i: 5, start: 900, state: 'future', planned: 200 },
      ],
    };
    const I = homeItems(input({ plan }));
    const v = homeView(I);
    expect(itemText(v.first!)).toBe('drink 250 ml');
    const sips = v.later.filter((x) => x.kind === 'water');
    expect(sips.length).toBe(2);
    expect(v.more).toBe(true);
    const c = nextCard(v.first!, at(10, 18), { sipText: (ml) => 'a glass of ' + ml + ' ml' });
    expect(c.sub).toBe('A glass of 250 ml');
    expect(c.actions[0]).toEqual({ act: 'log', label: 'Log 250 ml', ml: 250 });
    // due now
    const due = nextCard(
      homeItems(input({ plan: { next: { now: true, at: 600, ml: 200, i: 1 } } })).timed[0],
      at(10, 18),
    );
    expect(due.time).toBe('Due now');
    expect(due.inText).toBeNull();
    expect(due.sub).toBe('From your water plan');
  });

  it('bottle items replace the plan', () => {
    const I = homeItems(
      input({
        todos: [],
        plan: { next: { at: 700, ml: 250, i: 0 } },
        bottle: [{ kind: 'bottle', at: 650, ml: 300, due: false, by: '12:00', size: 750 }],
      }),
    );
    expect(I.timed.map((x) => x.kind)).toEqual(['bottle']);
    const c = nextCard(I.timed[0], at(10, 18), { bottleLabel: (ml) => ml + ' ml from the bottle' });
    expect(c.what).toBe('300 ml from the bottle');
    expect(c.sub).toBe('From your 750 ml bottle. Finish by 12:00');
    expect(laterRow(I.timed[0]).icon).toBe('drop');
  });

  it('reminders still to come show, on their days only', () => {
    const I = homeItems(
      input({
        todos: [],
        reminders: [
          { id: 'r1', label: 'Pill', time: '20:00', days: [], on: true },
          { id: 'r4', label: 'Other day', time: '22:00', days: [(new Date(2026, 11, 11).getDay() + 1) % 7], on: true },
          { id: 'r2', label: '', time: '08:00', days: [], on: true },
          { id: 'r3', label: 'Off', time: '21:00', days: [], on: false },
        ],
      }),
    );
    expect(I.timed.map((x) => itemText(x))).toEqual(['Pill']);
    expect(nextCard(I.timed[0], at(10, 18)).sub).toBe('Reminder');
    expect(laterRow(I.timed[0]).small).toBe('Reminder');
  });

  it('OLD-BUG: only an untimed to-do left -> next card reads 12:00 am / now', () => {
    const v = homeView(homeItems(input({ todos: [todo('s', 'buy socks', '')] })));
    const c = nextCard(v.first!, at(10, 18));
    expect(c.time).toBe('12:00 am');
    expect(c.inText).toBe('now');
  });
});

describe('tabs', () => {
  it('tab order and Settings tiles (old home-tabs / home-next tests)', () => {
    expect(TABS.join()).toBe('home,water,add,history,more');
    expect(SETTINGS_QUICK.map((t) => t.go).join()).toBe(
      'open-insights-btn,open-lb-btn,open-bell-btn,open-theme-btn,open-ai-btn,open-backup-btn',
    );
    expect(SETTINGS_QUICK.length).toBe(6);
  });

  it('lit tab', () => {
    const base = { settingsOpen: false, onHistory: false, onMain: true, pastDay: false, mode: 'home' as const };
    expect(litTab(base)).toBe('home');
    expect(litTab({ ...base, mode: 'water' })).toBe('water');
    expect(litTab({ ...base, mode: 'water', pastDay: true })).toBe('home'); // past day: Home is lit
    expect(litTab({ ...base, onHistory: true })).toBe('history');
    expect(litTab({ ...base, settingsOpen: true, onHistory: true })).toBe('more'); // Settings opens from More
    expect(litTab({ ...base, onMain: false, onMore: true })).toBe('more');
    expect(litTab({ ...base, onMain: false })).toBeNull();
  });

  it('tab actions', () => {
    expect(tabAction('add', { settingsOpen: false, hasQuickSheet: true }).action).toEqual({ do: 'quickSheet' });
    expect(tabAction('add', { settingsOpen: false, hasQuickSheet: false }).action).toEqual({ do: 'addEntry' });
    expect(tabAction('settings', { settingsOpen: true, hasQuickSheet: true })).toEqual({
      closeSettingsFirst: false,
      action: { do: 'closeSettings' },
    });
    expect(tabAction('home', { settingsOpen: true, hasQuickSheet: true }).closeSettingsFirst).toBe(true);
  });

  it('bell badge', () => {
    expect(bellBadge(0)).toEqual({ hidden: true, text: '0', aria: 'Updates' });
    expect(bellBadge(3)).toEqual({ hidden: false, text: '3', aria: 'Updates, 3 new' });
    expect(bellBadge(12).text).toBe('9+');
    expect(bellRings(-1, 3)).toBe(false);
    expect(bellRings(1, 3)).toBe(true);
    expect(bellRings(3, 3)).toBe(false);
  });
});

describe('morning card', () => {
  const base = (o: Partial<MorningInput> = {}): MorningInput => ({
    now: at(7, 0),
    todayKey: DAY,
    viewingPastDay: false,
    hiddenFor: null,
    settings: { name: 'Asha Rao', profile: { wake: '06:30' }, mealTimes: { lunch: '13:00', dinner: '20:30' } },
    goal: 2500,
    waterTotal: 0,
    todoStat: { done: 1, total: 3 },
    planFirstMl: null,
    ...o,
  });
  it('first glass card', () => {
    expect(morningCard(base())).toEqual({
      title: 'Good morning, Asha',
      text: 'Today: 2,500 ml of water, lunch 13:00, dinner 20:30. 2 to-dos waiting.',
      drink: { ml: 250 },
      nice: null,
    });
  });
  it('nice start, plan acts and plan amount', () => {
    const c = morningCard(
      base({
        waterTotal: 1200,
        planFirstMl: 300,
        todoStat: null,
        settings: {
          waterPlan: {
            acts: [
              { label: 'Gym', time: '18:00', days: 'daily' },
              { label: 'Walk', time: '19:00', days: 'once', date: '2026-12-10' },
            ],
          },
        },
      }),
    );
    expect(c).toEqual({
      title: 'Good morning',
      text: 'Today: 2,500 ml of water, gym 18:00.',
      drink: null,
      nice: 'Nice start, 1,200 ml done.',
    });
    expect(morningCard(base({ planFirstMl: 0 }))!.drink).toEqual({ ml: 0 });
  });
  it('hidden: past day, hidden today, too early, noon', () => {
    expect(morningCard(base({ viewingPastDay: true }))).toBeNull();
    expect(morningCard(base({ hiddenFor: DAY }))).toBeNull();
    expect(morningCard(base({ now: at(5, 59) }))).toBeNull();
    expect(morningCard(base({ now: at(6, 0) }))).not.toBeNull();
    expect(morningCard(base({ now: at(12, 0) }))).toBeNull();
    // OLD-BUG: wake 00:00 counts as 06:30
    expect(morningCard(base({ now: at(5, 0), settings: { profile: { wake: '00:00' } } }))).toBeNull();
  });
});

describe('sky and hero', () => {
  it('mood, season, sun and moon', () => {
    expect(moodFor(6, false)).toBe('dawn');
    expect(moodFor(12, false)).toBe('day');
    expect(moodFor(18, false)).toBe('dusk');
    expect(moodFor(19.5, false)).toBe('night');
    expect(moodFor(2, false)).toBe('night');
    expect(moodFor(2, true)).toBe('day');
    expect(seasonFor(12)).toBe('winter');
    expect(seasonFor(10)).toBe('autumn');
    expect(seasonFor(3)).toBe('spring');
    expect(seasonFor(6)).toBe('summer');
    expect(hourOf(at(13, 30))).toBe(13.5);
    expect(hourOf(at(13, 30), 2)).toBe(2);
    const noon = sunMoon(12.5);
    expect(noon.sunO).toBe('1');
    expect(noon.moonO).toBe('0');
    expect(noon.sunY).toBe('85px');
    expect(sunMoon(23).moonO).toBe('1');
    expect(mixColor('#000000', '#ffffff', 0.5)).toMatch(/^#|^rgb/);
    expect(skyColors(12)).not.toBeNull();
    expect(skyColorsOn({ weather: false, theme: 'forest', viewingPastDay: false })).toBe(true);
  });

  it('hero: part of day, date, night stars and fireflies (old hero test)', () => {
    expect(heroPart(at(6, 0))).toBe('dawn');
    expect(heroPart(at(7, 30))).toBe('day');
    expect(heroPart(at(17, 0))).toBe('dusk');
    expect(heroPart(at(19, 30))).toBe('night');
    expect(heroDate(at(10, 18))).toMatch(/Dec/);
    const night = heroScene('forest', 'night');
    expect((night.match(/hs-tw/g) || []).length).toBeGreaterThan(20);
    expect((night.match(/hs-ff/g) || []).length).toBeGreaterThan(0);
    expect(heroScene('forest', 'day')).toBe(heroScene('forest', 'day')); // seeded: same each draw
    expect(night.startsWith('<svg')).toBe(true);
  });

  it('cheer after the last open to-do of the day', () => {
    expect(todayOpenCount(TODOS, DAY)).toBe(4);
    expect(todayOpenCount([todo('a', 'x', '', '2026-12-12')], DAY)).toBe(0);
    expect(shouldCheer(1, 0)).toBe(true);
    expect(shouldCheer(0, 0)).toBe(false);
    expect(shouldCheer(2, 1)).toBe(false);
    expect(CHEER_TEXT).toBe('All done for today. Nicely done.');
  });
});

describe('format helpers', () => {
  it('numbers and times', () => {
    expect(fmtNum(2500)).toBe('2,500');
    expect(fmtNum(1234567.6)).toBe('1,234,568');
    expect(clockMin('7:5')).toBe(425);
    expect(clockMin('x')).toBeNull();
    expect(clockMin('8')).toBe(480);
    expect(dayMin('01:00')).toBe(1500);
    expect(nowDayMin(at(3, 0))).toBe(1620);
    expect(hm(1500)).toBe('01:00');
    expect(hm(-30)).toBe('23:30');
  });
});

describe('friends card', () => {
  const row = (o: Partial<LbRow>): LbRow => ({
    rank: 1,
    name: 'Ravi',
    anon: false,
    points: 120,
    daily: null,
    perfect: 0,
    is_me: false,
    ...o,
  });
  it('not a member -> Join', () => {
    const c = friendsCard(null, null, 35, DAY);
    expect(c.go).toBe('Join');
    expect(c.big).toBe('35');
    expect(c.empty).toMatch(/Join the leaderboard/);
  });
  it('person rows', () => {
    expect(friendPerson(row({ rank: 3 }))).toMatchObject({ letter: 'R', name: 'Ravi', sub: '3rd · 120 pts' });
    expect(friendPerson(row({ anon: true, is_me: true }))).toMatchObject({ letter: '?', name: 'You' });
  });
  it('member with a cached board of this week', () => {
    const c = friendsCard(
      { member: true },
      { global: { week: '2026-12-07', rows: [row({}), row({ rank: 2, name: 'Me', is_me: true })] } },
      50,
      DAY,
    );
    expect(c.people.length).toBeGreaterThan(0);
    const stale = friendsCard({ member: true }, { global: { week: '2026-11-30', rows: [row({})] } }, 50, DAY);
    expect(stale.people.length).toBe(0);
  });
});

describe('deep links', () => {
  const ctx = { hasWaterPlan: false, waterPlanOn: false, overlayOpen: false };
  it('targets', () => {
    expect(resolveGo('TODO', ctx)).toEqual({ closeAll: true, open: 'todo' });
    expect(resolveGo('water', ctx)).toEqual({ closeAll: true, open: 'water' });
    expect(resolveGo('water', { hasWaterPlan: true, waterPlanOn: true, overlayOpen: false })).toEqual({
      closeAll: false,
      open: 'waterplan',
    });
    expect(resolveGo('water', { hasWaterPlan: true, waterPlanOn: true, overlayOpen: true })).toEqual({
      closeAll: true,
      open: 'water',
    });
    expect(resolveGo('snippets', ctx)).toEqual({ closeAll: true, open: 'snippets' });
    expect(resolveGo('plans', ctx)!.open).toBe('plans');
    expect(resolveGo('bottle', ctx)!.open).toBe('bottle');
    // OLD-BUG: leaderboard never opens
    expect(resolveGo('leaderboard', ctx)).toEqual({ closeAll: true, open: null });
    expect(resolveGo('nope', ctx)).toBeNull();
    expect(resolveGo(undefined, ctx)).toBeNull();
  });
  it('?join= and ?go=', () => {
    expect(cleanJoinCode(' ab-c12d9 ')).toBe('ABC12D');
    expect(readUrlLinks('?join=ab-c12d&go=todo')).toEqual({ go: 'todo', join: 'ABC12D', clean: true });
    expect(readUrlLinks('?join=abc')).toEqual({ go: null, join: null, clean: true });
    expect(readUrlLinks('?join=')).toEqual({ go: null, join: null, clean: true });
    expect(readUrlLinks('?u=1')).toEqual({ go: null, join: null, clean: false });
  });
  it('native links use the new scheme', () => {
    expect(goLink('water')).toBe('com.atharva.dailylog.next://go/water');
    expect(parseAppUrl('com.atharva.dailylog.next://go/water')).toEqual({ kind: 'go', target: 'water' });
    expect(parseAppUrl('com.atharva.dailylog.next://auth?code=abc')).toEqual({ kind: 'auth', code: 'abc' });
    expect(parseAppUrl('com.atharva.dailylog.next://auth#error=denied')).toEqual({ kind: 'authError' });
    expect(parseAppUrl('com.atharva.dailylog://go/water')).toBeNull(); // the old app's scheme
    expect(parseAppUrl('not a url')).toBeNull();
  });
  it('launch link opens once per URL; sw message', () => {
    const u = 'com.atharva.dailylog.next://go/todo';
    expect(launchGo(u, null)).toEqual({ target: 'todo', remember: u });
    expect(launchGo(u, u)).toBeNull();
    expect(launchGo('com.atharva.dailylog.next://auth?code=1', null)).toBeNull();
    expect(launchGo(null, null)).toBeNull();
    expect(swGoMessage({ type: 'go', go: 'water' })).toBe('water');
    expect(swGoMessage({ type: 'other', go: 'water' })).toBeNull();
    expect(swGoMessage(null)).toBeNull();
  });
});
