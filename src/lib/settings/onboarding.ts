// First-run questionnaire (onboarding): answers, steps, the water goal it suggests, which categories it shows and
// what it saves. Ports `defaults`, `calcWater`, `visibleCats`, `STEPS`/`liveSteps`, the button rules of `draw`,
// the Next click rules, the plan stepper, the AI answer parse of `askAi`, `finish` and the first-run check
// (old index.html ~6900-7020). The AI call itself (aiGenerate) is the AI area's; here we only build its prompt and
// read its answer.
import { C } from '../../design/jsPalette';
import type { AllData, CustomCategory, Settings } from '../storage/types';

export const GOALS = [
  ['water', '💧', 'Drink more water', 'Hit a daily target'],
  ['gain', '📈', 'Gain weight', 'Eat more, steadily'],
  ['lose', '📉', 'Lose weight', 'Track food and weight'],
  ['food', '🍽️', 'Eat better', 'Log meals and snacks'],
  ['digestion', '🌿', 'Better digestion', 'Fibre, stool, symptoms'],
  ['sleep', '🌙', 'Sleep better', 'Bed and wake times'],
  ['meds', '💊', 'Remember medicines', 'Tablets and supplements'],
  ['diary', '📝', 'Just a daily diary', 'Keep it simple'],
] as const;

export const ACTIVITY = [
  ['light', '🪑', 'Mostly sitting', 'Desk, study, light walking'],
  ['moderate', '🚶', 'Moderately active', 'On my feet, regular walks'],
  ['active', '🏃', 'Very active', 'Workouts or physical work'],
] as const;

/** Same colours as the categories area uses for custom categories (old CUSTOM_COLORS). */
export const CUSTOM_COLORS = [
  C.c_e07a5f,
  C.c_3d8fa6,
  C.c_81b29a,
  C.c_f2cc8f,
  C.c_9b7ede,
  C.c_d4829b,
  C.c_6d8f4e,
  C.c_c28a3a,
] as const;

/** The ids of the ready-made categories (old BASE_CATEGORIES order). */
export const BASE_CAT_IDS = [
  'water',
  'food',
  'fibre',
  'gudlax',
  'stool',
  'medicines',
  'symptoms',
  'sleep',
  'weight',
  'notes',
] as const;

export interface AiCat {
  name: string;
  keywords: string[];
  off?: boolean;
}

export interface OnbAnswers {
  name: string;
  goals: string[];
  age: number | string;
  height: number | string;
  weight: number | string;
  activity: string;
  wake: string;
  bed: string;
  breakfast: string;
  lunch: string;
  dinner: string;
  extra: string;
  aiCats: AiCat[];
  aiPlan?: Record<string, boolean> | null;
  /** Switches the person flipped on the plan step. */
  show?: Record<string, boolean>;
  /** Water goal on the plan step (null after body/activity changed). */
  water?: number | null;
  touched: { weight?: 1; age?: 1; height?: 1; water?: number };
}

export function onbDefaults(s: Settings): OnbAnswers {
  const pr = s.profile || {};
  const mt = s.mealTimes || {};
  return {
    name: s.name || '',
    goals: pr.goals || [],
    age: pr.age || 25,
    height: pr.height || 170,
    weight: pr.weight || 65,
    activity: pr.activity || 'moderate',
    wake: pr.wake || '06:30',
    bed: pr.bed || '23:00',
    breakfast: mt.breakfast || '08:30',
    lunch: mt.lunch || '13:00',
    dinner: mt.dinner || '20:30',
    extra: pr.extra || '',
    aiCats: [],
    touched: {},
  };
}

/** 35 ml per kg in 250 ml steps, +500 very active / +250 moderate, kept within 1500..4000. */
export function calcWater(weight: number | string, activity: string): number {
  let w = Math.round((+weight * 35) / 250) * 250;
  w += activity === 'active' ? 500 : activity === 'moderate' ? 250 : 0;
  return Math.min(4000, Math.max(1500, w));
}

/** Which categories the plan turns on (from the AI answer, else from the goals). */
export function visibleCats(P: Pick<OnbAnswers, 'goals' | 'aiPlan'>): Record<string, 1> {
  if (P.aiPlan) {
    const ap: Record<string, 1> = { water: 1, notes: 1 };
    Object.keys(P.aiPlan).forEach((k) => {
      if (P.aiPlan && P.aiPlan[k]) ap[k] = 1;
    });
    return ap;
  }
  const g = P.goals;
  const show: Record<string, 1> = { water: 1, food: 1, notes: 1 };
  if (!g.length || g.indexOf('diary') >= 0) ['medicines', 'sleep', 'weight'].forEach((c) => (show[c] = 1));
  if (g.indexOf('digestion') >= 0) show.fibre = show.stool = show.symptoms = 1;
  if (g.indexOf('sleep') >= 0) show.sleep = 1;
  if (g.indexOf('meds') >= 0) show.medicines = 1;
  if (g.indexOf('gain') >= 0 || g.indexOf('lose') >= 0) show.weight = 1;
  return show;
}

/** A redo with the same goals and words: the person's own choice of categories stays. */
export function keepsCats(P: Pick<OnbAnswers, 'goals' | 'extra'>, s: Settings): boolean {
  if (!s.onboarded) return false;
  const was = s.profile?.goals || [];
  return was.length === P.goals.length && was.every((g) => P.goals.includes(g)) && (s.profile?.extra || '') === P.extra;
}

/** What the plan step's switches show (before any flip on that step). */
export function planShown(P: OnbAnswers, s: Settings): Record<string, unknown> {
  if (!keepsCats(P, s)) return visibleCats(P);
  const hidden = s.catHidden || [];
  return Object.fromEntries(BASE_CAT_IDS.map((id) => [id, !hidden.includes(id)]));
}

/** The goal already set, while weight and activity are as saved; else null. */
function keptWater(P: OnbAnswers, s: Settings): number | null {
  const was = onbDefaults(s);
  return s.waterTarget && +P.weight === +was.weight && P.activity === was.activity ? s.waterTarget : null;
}

/** AI suggestions that are not already among the person's own categories. */
export function newAiCats(cats: AiCat[], s: Settings): AiCat[] {
  const have = new Set((s.catCustom || []).map((c) => c.name.trim().toLowerCase()));
  return cats.filter((c) => {
    const n = c.name.trim().toLowerCase();
    if (have.has(n)) return false;
    have.add(n);
    return true;
  });
}

export const ONB_STEPS = ['welcome', 'goals', 'rank', 'body', 'activity', 'rhythm', 'extra', 'plan'] as const;
export type OnbStep = (typeof ONB_STEPS)[number];

/** The "rank" step only shows with more than one goal. */
export function liveSteps(goals: readonly string[]): OnbStep[] {
  return ONB_STEPS.filter((s) => s !== 'rank' || goals.length > 1);
}

export interface OnbButtons {
  back: boolean;
  skip: boolean;
  skipAll: boolean;
  next: string;
}

export function onbButtons(stepIndex: number, id: OnbStep): OnbButtons {
  return {
    back: stepIndex !== 0,
    skip: !(id === 'plan' || id === 'welcome'),
    skipAll: id !== 'plan',
    next: id === 'plan' ? 'Start tracking' : id === 'welcome' ? "Let's go" : 'Continue',
  };
}

/** Progress dots: 'on' for the current step, 'done' before it. */
export function onbDots(count: number, step: number): ('on' | 'done' | '')[] {
  return Array.from({ length: count }, (_, i) => (i === step ? 'on' : i < step ? 'done' : ''));
}

/** Next on a step that is not "plan" (the AI ask after "extra" happens before this). */
export function onbNext(P: OnbAnswers, step: number): { P: OnbAnswers; step: number } {
  const id = liveSteps(P.goals)[step];
  const out: OnbAnswers = { ...P, touched: { ...P.touched } };
  if (id === 'body') out.touched.weight = 1;
  if (id === 'body' || id === 'activity') out.water = null;
  return { P: out, step: Math.min(step + 1, liveSteps(out.goals).length - 1) };
}
export function onbBack(step: number): number {
  return Math.max(0, step - 1);
}
export function onbSkip(goals: readonly string[], step: number): number {
  return Math.min(step + 1, liveSteps(goals).length - 1);
}

/** Toggle a goal chip. */
export function toggleGoal(goals: readonly string[], g: string): string[] {
  const i = goals.indexOf(g);
  return i >= 0 ? goals.filter((_, k) => k !== i) : goals.concat([g]);
}

export interface PlanView {
  title: string;
  water: number;
  waterNote: string;
  catsHead: string;
}

/** The plan step: fills in the water goal the first time. */
export function planView(P: OnbAnswers, s: Settings = {}): PlanView {
  const kept = keptWater(P, s);
  const w = P.touched.water || kept || calcWater(P.weight, P.activity);
  return {
    title: 'Your plan' + (P.name ? ', ' + P.name : ''),
    water: P.water || w,
    waterNote: kept ? 'Your current goal' : P.touched.weight ? 'From your weight and activity' : 'Standard goal',
    catsHead: P.aiPlan && !keepsCats(P, s) ? 'PICKED FOR YOU' : "WHAT YOU'LL SEE",
  };
}

/** Plan stepper: clamp 500..6000. */
export function planWater(v: number): number {
  return Math.min(6000, Math.max(500, v));
}

/** Categories listed on the plan step (not custom, not gudlax; with an AI plan only water + picked). */
export function planCats<T extends { id: string; custom?: boolean }>(
  cats: readonly T[],
  P: Pick<OnbAnswers, 'goals' | 'aiPlan'>,
): T[] {
  const show = visibleCats(P);
  return cats.filter((c) => !c.custom && c.id !== 'gudlax' && (!P.aiPlan || c.id === 'water' || show[c.id]));
}

export const ONB_TEXTS = {
  welcomeH: "Welcome. Let's set up your log.",
  welcomeP: 'A few quick questions so the app fits you. You can skip anything and change it later.',
  namePh: 'What should I call you?',
  goalsH: 'What do you want from this app?',
  goalsP: 'Pick all that apply.',
  rankH: 'What matters most?',
  rankP: 'Drag the handle to put your top goal first.',
  bodyH: 'A little about you',
  bodyP: 'Used only to suggest a water goal. Drag the sliders.',
  activityH: 'How active are you?',
  activityP: 'On a normal day.',
  rhythmH: 'Your usual day',
  rhythmP: 'So reminders and water tips fit your meals.',
  extraH: 'Anything else?',
  extraAi:
    'Tell me anything about you or what you want to track or improve. The AI builds your categories from all your answers, so only what fits you shows up.',
  extraNoAi: 'Tell me what else you want to track. (With AI switched on, your categories are built from your answers.)',
  extraPh: 'e.g. I drink lots of coffee and want to cut down, and I get headaches in the evening',
  planP: 'Change anything before you start.',
  planNote: 'These are general targets, not medical advice. For health concerns, talk to a doctor.',
  building: 'Building your plan from your answers…',
  ready: 'Your plan is ready',
} as const;

/** Slider ranges on the body step. */
export const BODY_RANGES = { age: [10, 90], height: [120, 220], weight: [30, 160] } as const;
export const NAME_MAX = 24;
export const EXTRA_MAX = 400;

/** The question sent to the AI after the "extra" step (the call is done by the AI area). */
export function aiPlanPrompt(P: OnbAnswers): string {
  const goals =
    P.goals
      .map((g) => {
        const d = GOALS.filter((x) => x[0] === g)[0];
        return d ? d[2] : g;
      })
      .join(', ') || 'none picked';
  return (
    'A person is setting up a personal daily tracking diary. Choose which tracking categories suit THIS person only. ' +
    'Their goals, most important first: ' +
    goals +
    '. Age ' +
    P.age +
    ', height ' +
    P.height +
    ' cm, weight ' +
    P.weight +
    ' kg, activity: ' +
    P.activity +
    '. Wake ' +
    P.wake +
    ', bed ' +
    P.bed +
    '. ' +
    'In their own words: "' +
    (P.extra || 'nothing added').replace(/"/g, "'") +
    '". ' +
    'Ready-made categories you may keep (use these exact ids): food (meals and snacks), fibre (fibre supplements), stool (bowel movements), medicines (tablets, vitamins, supplements), symptoms (headache, gas, pain, anything off), sleep (sleep and wake times), weight (body weight). ' +
    'Rules: keep only categories that clearly fit what they said or their goals. Do NOT include stool, fibre or symptoms unless they asked about digestion, gut, stomach, constipation, pain or similar. Include medicines only if they mention tablets, vitamins, supplements or the medicines goal. Include sleep only for the sleep goal or if they mention sleep. Include weight only for gain or lose weight goals or if they mention it. Water and notes are always on, do not list them. ' +
    'Also suggest 0 to 4 extra custom categories that fit their own words (name 1 to 2 words, plus 3 to 6 lowercase keywords that would appear in diary lines for it, for example coffee, study, workout, mood). Do not repeat the ready-made ones. This is not medical advice.'
  );
}

const AI_KEEP_IDS = ['food', 'fibre', 'stool', 'medicines', 'symptoms', 'sleep', 'weight'] as const;

/** Read the AI answer (JSON text). Bad JSON -> no plan. */
export function parseAiPlan(raw: string): { aiPlan: Record<string, boolean> | null; aiCats: AiCat[] } {
  try {
    const j = JSON.parse(raw) as { keep?: unknown; categories?: unknown };
    const keep = (Array.isArray(j.keep) ? j.keep : []).map((x) => String(x).toLowerCase());
    const plan: Record<string, boolean> = { food: false };
    AI_KEEP_IDS.forEach((id) => (plan[id] = keep.indexOf(id) >= 0));
    if (!AI_KEEP_IDS.some((id) => plan[id])) plan.food = true;
    const cats = (Array.isArray(j.categories) ? j.categories : []) as unknown[];
    const aiCats = cats
      .slice(0, 4)
      .filter(
        (c): c is { name: unknown; keywords?: unknown } =>
          !!c && typeof c === 'object' && !!(c as { name?: unknown }).name,
      )
      .map((c) => ({
        name: String(c.name).slice(0, 24),
        keywords: (Array.isArray(c.keywords) ? c.keywords : []).map((k) => String(k).toLowerCase()).slice(0, 8),
      }));
    return { aiPlan: plan, aiCats };
  } catch {
    return { aiPlan: null, aiCats: [] };
  }
}

function hasAnyData(data: AllData): boolean {
  return Object.keys(data).some((k) => Array.isArray(data[k]) && data[k].length > 0);
}

/**
 * "Start tracking": the new settings. `rand` = Math.random (for custom category ids).
 * Returns a new Settings object; the caller saves it and shows ONB_TEXTS.ready.
 */
export function finishOnboarding(s: Settings, P: OnbAnswers, data: AllData, rand: () => number): Settings {
  const show: Record<string, unknown> = Object.assign(planShown(P, s), P.show || {});
  const out: Settings = { ...s };
  out.name = P.name;
  out.waterTarget = Math.min(6000, Math.max(500, P.water || planView(P, s).water));
  out.profile = {
    goals: P.goals,
    age: P.age,
    height: P.height,
    weight: P.weight,
    activity: P.activity,
    wake: P.wake,
    bed: P.bed,
    extra: P.extra,
  };
  out.mealTimes = { breakfast: P.breakfast, lunch: P.lunch, dinner: P.dinner };
  const hide: string[] = [];
  BASE_CAT_IDS.forEach((id) => {
    if (id === 'water') return;
    if (id === 'gudlax') {
      const fresh = !keepsCats(P, s) && !hasAnyData(data);
      if (fresh || (s.catHidden || []).indexOf('gudlax') >= 0) hide.push('gudlax');
      return;
    }
    if (!show[id]) hide.push(id);
  });
  out.catHidden = hide.concat((s.catHidden || []).filter((id) => id.indexOf('c_') === 0));
  let custom: CustomCategory[] | undefined = s.catCustom;
  newAiCats(P.aiCats, s).forEach((c) => {
    if (c.off) return;
    const id =
      'c_' +
      c.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 10) +
      Math.floor(rand() * 900 + 100);
    const list = custom || [];
    custom = list.concat([
      {
        id,
        name: c.name,
        color: CUSTOM_COLORS[list.length % CUSTOM_COLORS.length],
        keywords: c.keywords.length ? c.keywords : [c.name.toLowerCase()],
      },
    ]);
  });
  if (custom !== s.catCustom) out.catCustom = custom;
  out.onboarded = 'done';
  return out;
}

/** First run: 'skip' when already onboarded, 'existing' when there is data, else 'open'. */
export function firstRun(s: Settings, data: AllData): 'skip' | 'existing' | 'open' {
  if (s.onboarded) return 'skip';
  if (hasAnyData(data)) return 'existing';
  return 'open';
}

/** The AI request body of `askAi` (prompt + JSON answer schema, temperature 0.3). Sent with a 20 s timeout. */
export function aiPlanRequest(P: OnbAnswers): unknown {
  return {
    contents: [{ parts: [{ text: aiPlanPrompt(P) }] }],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          keep: { type: 'ARRAY', items: { type: 'STRING' } },
          categories: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: { name: { type: 'STRING' }, keywords: { type: 'ARRAY', items: { type: 'STRING' } } },
              required: ['name', 'keywords'],
            },
          },
        },
        required: ['keep', 'categories'],
      },
    },
  };
}
export const AI_PLAN_TIMEOUT_MS = 20000;

/** Start of `askAi`: the old AI picks are cleared (also when AI is off). */
export function clearAiPlan(P: OnbAnswers): OnbAnswers {
  return { ...P, aiPlan: null, aiCats: [] };
}

/** End of `askAi`: read the answer (null = no answer). A good answer also clears the plan-step switches. */
export function withAiPlan(P: OnbAnswers, raw: string | null): OnbAnswers {
  const r = parseAiPlan(raw == null ? 'null' : raw);
  if (!r.aiPlan) return { ...P, aiPlan: null, aiCats: [] };
  return { ...P, aiPlan: r.aiPlan, aiCats: r.aiCats, show: {} };
}
