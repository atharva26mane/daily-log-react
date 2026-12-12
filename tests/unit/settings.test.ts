import { describe, expect, it } from 'vitest';
import * as st from '../../src/lib/settings/settings';
import * as th from '../../src/lib/settings/theme';
import * as onb from '../../src/lib/settings/onboarding';
import { journey, shareCard } from '../../src/lib/settings/shareCard';
import type { Entry, Settings } from '../../src/lib/storage/types';

const e = (cat: string, text = 'x'): Entry => ({ id: cat + text, text, cat, time: '09:00', createdAt: 1 });

describe('settings rows', () => {
  it('name and water goal', () => {
    expect(st.cleanName('  Asha Rao the very long name here  ')).toBe('Asha Rao the very long n');
    expect(st.clampWater(100)).toBe(500);
    expect(st.clampWater(9000)).toBe(6000);
    expect(st.stepWater(2500, 1)).toBe(2750);
    expect(st.stepWater(500, -1)).toBe(500);
    expect(st.stepWater(5900, 1)).toBe(6000);
    expect(st.stepWater(2600, -1)).toBe(2350); // no rounding to 250
  });
  it('vibration', () => {
    expect(st.hapticsOn(null)).toBe(true);
    expect(st.hapticsOn('off')).toBe(false);
    expect(st.toggleHaptics(null)).toBe('off');
    expect(st.toggleHaptics('off')).toBe('on');
    expect(st.hapticsLabel('on')).toBe('On');
    const calls: (number | number[])[] = [];
    const vib = (p: number | number[]) => (calls.push(p), true);
    expect(st.vibrateIf('off', vib, 20)).toBe(false);
    expect(st.vibrateIf(null, null, 20)).toBe(false);
    expect(st.vibrateIf('on', vib, [1, 2])).toBe(true);
    expect(calls).toEqual([[1, 2]]);
  });
  it('copy button and text size', () => {
    expect(st.copyButtonOn(null)).toBe(false); // off by default since the Home restyle
    expect(st.copyButtonOn('on')).toBe(true);
    expect(st.copyButtonOn('off')).toBe(false);
    expect(st.textSizeLabel(null)).toBe('Normal');
    expect(st.textSizeLabel('xl')).toBe('Extra large');
    expect(st.textSizeLabel('zz')).toBe('Normal');
    expect(st.nextTextSize(null)).toBe('l');
    expect(st.nextTextSize('l')).toBe('xl');
    expect(st.nextTextSize('xl')).toBe('');
    expect(st.nextTextSize('zz')).toBe('l');
  });
  it('offline banner', () => {
    expect(st.offlineBanner(false, false)).toEqual({ text: st.OFFLINE_TEXT, show: true, hideAfter: null });
    expect(st.offlineBanner(true, true)).toEqual({ text: 'Back online. Syncing now.', show: true, hideAfter: 1800 });
    expect(st.offlineBanner(true, false)).toBeNull();
  });
  it('weather', () => {
    const kinds = [0, 1, 2, 3, 45, 48, 51, 57, 61, 67, 80, 82, 71, 77, 85, 86, 95, 99, 58, 90].map(st.wxKind);
    expect(kinds).toEqual([
      'clear',
      'clear',
      'cloud',
      'cloud',
      'fog',
      'fog',
      'drizzle',
      'drizzle',
      'rain',
      'rain',
      'rain',
      'rain',
      'snow',
      'snow',
      'snow',
      'snow',
      'storm',
      'storm',
      'clear',
      'clear',
    ]);
    expect(st.wxUrl(18.5204, 73.8567)).toBe(
      'https://api.open-meteo.com/v1/forecast?latitude=18.52&longitude=73.86&current=weather_code,temperature_2m',
    );
    const w = st.wxFromApi(1, 2, { current: { weather_code: 3, temperature_2m: 21.6 } }, 1000);
    expect(w).toEqual({ lat: 1, lon: 2, code: 3, temp: 21.6, t: 1000 });
    expect(st.wxFromApi(1, 2, {}, 1000)).toBeNull();
    expect(st.wxStale(w!, 1000 + 30 * 60000)).toBe(false);
    expect(st.wxStale(w!, 1001 + 30 * 60000)).toBe(true);
    expect(st.wxLabel(true, w)).toBe('22° · cloud');
    expect(st.wxLabel(true, null)).toBe('On');
    expect(st.wxLabel(false, w)).toBe('Off');
  });
  it('update app', () => {
    expect(st.updateUrl('/app/', 123)).toBe('/app/?u=123');
  });
});

describe('theme', () => {
  it('names and texts', () => {
    expect(th.storedTheme(null)).toBe('forest');
    expect(th.themeClasses('volcano')).toEqual({ volcano: true, himalaya: false });
    expect(th.effectiveTheme('weird')).toBe('forest');
    expect(th.themeLabel('himalaya')).toBe('Himalaya');
    expect(th.themeLabel('x')).toBe('Forest');
    expect(th.shoreTexts('forest').title).toBe('Your week on the shore');
    expect(th.shoreTexts('volcano').title).toBe('Your week');
    expect(th.shoreTexts('x')).toEqual({ title: 'Your week', sub: th.SHORE_SUB_FOREST });
  });
});

describe('onboarding', () => {
  it('defaults', () => {
    const P = onb.onbDefaults({});
    expect(P).toMatchObject({
      age: 25,
      height: 170,
      weight: 65,
      activity: 'moderate',
      wake: '06:30',
      bed: '23:00',
      breakfast: '08:30',
      lunch: '13:00',
      dinner: '20:30',
    });
    expect(onb.onbDefaults({ name: 'A', profile: { weight: 80 }, mealTimes: { lunch: '12:30' } })).toMatchObject({
      name: 'A',
      weight: 80,
      lunch: '12:30',
    });
  });
  it('water from weight and activity', () => {
    expect(onb.calcWater(65, 'moderate')).toBe(2500); // 2275 -> 2250 + 250
    expect(onb.calcWater(65, 'light')).toBe(2250);
    expect(onb.calcWater(65, 'active')).toBe(2750);
    expect(onb.calcWater(30, 'light')).toBe(1500); // 1000 -> at least 1500
    expect(onb.calcWater(160, 'active')).toBe(4000);
  });
  it('categories by goal', () => {
    expect(Object.keys(onb.visibleCats({ goals: [] })).sort()).toEqual([
      'food',
      'medicines',
      'notes',
      'sleep',
      'water',
      'weight',
    ]);
    expect(Object.keys(onb.visibleCats({ goals: ['digestion'] })).sort()).toEqual([
      'fibre',
      'food',
      'notes',
      'stool',
      'symptoms',
      'water',
    ]);
    expect(Object.keys(onb.visibleCats({ goals: ['lose', 'meds'] })).sort()).toEqual([
      'food',
      'medicines',
      'notes',
      'water',
      'weight',
    ]);
    expect(Object.keys(onb.visibleCats({ goals: ['water'], aiPlan: { food: false, sleep: true } })).sort()).toEqual([
      'notes',
      'sleep',
      'water',
    ]);
  });
  it('steps and buttons', () => {
    expect(onb.liveSteps(['water'])).not.toContain('rank');
    expect(onb.liveSteps(['water', 'sleep'])).toContain('rank');
    expect(onb.onbButtons(0, 'welcome')).toEqual({ back: false, skip: false, skipAll: true, next: "Let's go" });
    expect(onb.onbButtons(2, 'body')).toEqual({ back: true, skip: true, skipAll: true, next: 'Continue' });
    expect(onb.onbButtons(6, 'plan')).toEqual({ back: true, skip: false, skipAll: false, next: 'Start tracking' });
    expect(onb.onbDots(3, 1)).toEqual(['done', 'on', '']);
    expect(onb.onbBack(0)).toBe(0);
    expect(onb.onbSkip([], 6)).toBe(6);
    expect(onb.toggleGoal(['a', 'b'], 'a')).toEqual(['b']);
    expect(onb.toggleGoal(['a'], 'c')).toEqual(['a', 'c']);
  });
  it('next marks weight touched and resets the water goal', () => {
    const P = { ...onb.onbDefaults({}), water: 3000 };
    const body = onb.liveSteps(P.goals).indexOf('body');
    const r = onb.onbNext(P, body);
    expect(r.step).toBe(body + 1);
    expect(r.P.touched.weight).toBe(1);
    expect(r.P.water).toBeNull();
    expect(P.touched.weight).toBeUndefined(); // input not changed
    const pv = onb.planView({ ...r.P, name: 'Asha' });
    expect(pv).toEqual({
      title: 'Your plan, Asha',
      water: 2500,
      waterNote: 'From your weight and activity',
      catsHead: "WHAT YOU'LL SEE",
    });
    expect(onb.planView(onb.onbDefaults({})).waterNote).toBe('Standard goal');
    expect(onb.planWater(250)).toBe(500);
  });
  it('plan categories list', () => {
    const cats = ['water', 'food', 'gudlax', 'sleep']
      .map((id) => ({ id }))
      .concat([{ id: 'c_x', custom: true } as { id: string; custom?: boolean }]);
    expect(onb.planCats(cats, { goals: [] }).map((c) => c.id)).toEqual(['water', 'food', 'sleep']);
    expect(onb.planCats(cats, { goals: [], aiPlan: { sleep: true } }).map((c) => c.id)).toEqual(['water', 'sleep']);
  });
  it('AI answer', () => {
    expect(onb.parseAiPlan('not json')).toEqual({ aiPlan: null, aiCats: [] });
    const r = onb.parseAiPlan(
      JSON.stringify({
        keep: ['Sleep'],
        categories: [{ name: 'Coffee cups and more words here!!', keywords: ['COFFEE', 'Latte'] }, { keywords: ['x'] }],
      }),
    );
    expect(r.aiPlan).toEqual({
      food: false,
      fibre: false,
      stool: false,
      medicines: false,
      symptoms: false,
      sleep: true,
      weight: false,
    });
    expect(r.aiCats).toEqual([{ name: 'Coffee cups and more wor', keywords: ['coffee', 'latte'] }]);
    expect(onb.parseAiPlan(JSON.stringify({ keep: [], categories: [] })).aiPlan!.food).toBe(true);
    expect(onb.aiPlanPrompt({ ...onb.onbDefaults({}), goals: ['sleep', 'water'], extra: 'say "hi"' })).toContain(
      'Their goals, most important first: Sleep better, Drink more water.',
    );
    expect(onb.aiPlanPrompt(onb.onbDefaults({}))).toContain('"nothing added"');
  });
  it('finish saves the plan', () => {
    const s: Settings = { catHidden: ['gudlax', 'c_old1', 'food'], catCustom: [] };
    const P: onb.OnbAnswers = {
      ...onb.onbDefaults({}),
      name: 'Asha',
      goals: ['water'],
      aiCats: [
        { name: 'Coffee!', keywords: [] },
        { name: 'Off', keywords: [], off: true },
      ],
    };
    const out = onb.finishOnboarding(s, P, { '2026-12-01': [e('water')] }, () => 0.5);
    expect(out.name).toBe('Asha');
    expect(out.waterTarget).toBe(2500);
    expect(out.onboarded).toBe('done');
    expect(out.mealTimes).toEqual({ breakfast: '08:30', lunch: '13:00', dinner: '20:30' });
    expect(out.catHidden).toEqual(['fibre', 'gudlax', 'stool', 'medicines', 'symptoms', 'sleep', 'weight', 'c_old1']);
    expect(out.catCustom).toEqual([{ id: 'c_coffee550', name: 'Coffee!', color: '#e07a5f', keywords: ['coffee!'] }]);
    // no data at all -> gudlax hidden; data and not hidden before -> shown
    expect(onb.finishOnboarding({}, P, {}, () => 0).catHidden).toContain('gudlax');
    expect(onb.finishOnboarding({}, P, { k: [e('food')] }, () => 0).catHidden).not.toContain('gudlax');
    // switches flipped on the plan step win
    expect(onb.finishOnboarding({}, { ...P, show: { sleep: true } }, {}, () => 0).catHidden).not.toContain('sleep');
  });
  it('first run', () => {
    expect(onb.firstRun({ onboarded: 'skipped' }, {})).toBe('skip');
    expect(onb.firstRun({}, { k: [e('water')] })).toBe('existing');
    expect(onb.firstRun({}, { k: [] })).toBe('open');
  });
});

describe('share card', () => {
  it('journey: days logged and streak', () => {
    const data = {
      '2026-12-10': [e('water')],
      '2026-12-11': [e('food')],
      '2026-12-08': [e('food')],
      '2026-12-09': [],
      junk: [e('x')],
    };
    expect(journey(data, '2026-12-12')).toEqual({ days: 3, streak: 2 }); // today empty -> from yesterday
    expect(journey({ ...data, '2026-12-12': [e('x')] }, '2026-12-12')).toEqual({ days: 4, streak: 3 });
    expect(journey({}, '2026-12-12')).toEqual({ days: 0, streak: 0 });
  });
  it('card words', () => {
    const cats = [
      { id: 'water', name: 'Water' },
      { id: 'food', name: 'Food' },
      { id: 'sleep', name: 'Sleep', hidden: true },
      { id: 'notes', name: 'Notes' },
    ];
    const c = shareCard({
      name: ' Asha ',
      entries: [e('food', 'a'), e('food', 'b'), e('sleep'), e('water')],
      waterMl: 1250,
      goal: 2500,
      cats,
      journey: { days: 1, streak: 1 },
    });
    expect(c).toEqual({
      title: "Asha's day",
      water: '1250',
      goal: ' / 2500 ml',
      bar: 420,
      rows: [['Food', 2]],
      empty: null,
      streak: '1 day streak',
      days: '1 day logged',
    });
    const z = shareCard({ name: '', entries: [], waterMl: 10, goal: 2500, cats, journey: { days: 5, streak: 5 } });
    expect(z).toMatchObject({
      title: 'My day',
      bar: 40,
      empty: 'Just getting started today.',
      streak: '5 day streak',
      days: '5 days logged',
    });
    expect(shareCard({ name: '', entries: [], waterMl: 0, goal: 0, cats, journey: { days: 0, streak: 0 } }).bar).toBe(
      0,
    );
  });
});
