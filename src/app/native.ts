// Android app only: everything the page does with the phone. Ports, in the old index.html:
//   - the reminders block's phone part (~6636-6690): LN, goFor, channels, nativeSchedule, pushSchedule, schedSoon,
//     the notification tap listener, the native branches of enablePush / disablePush / the test alert (~6695-6830);
//   - the widget block (~13600-13666): summary, push only when changed, takeWater, askPerms, the screenshot block;
//   - the wp2-native block (~13668-13714): level check, plan reminders to the phone, plan summary, widget signals.
// The payloads come from the pure builders in src/lib/nativeBridge. On the website none of this starts (isNative()).
// The website's own alerts schedule (old pushSchedule without LN: the next alerts go to the shared `reminders`
// table) is at the end of this file (startWebAlerts), because it shares currentSchedule and schedSoon.
//
// New here: the Android Back button (lib/native/screen.ts).
import { worldOf } from '../lib/settings/look';
import { readLook } from './body';
import type { ActionPerformed, Channel, LocalNotificationsPlugin } from '@capacitor/local-notifications';
import { toast } from '../components/toast';
import { S as snState } from '../features/snippets/snStore';
import { isNative } from '../lib/native/platform';
import { goBack } from '../lib/native/screen';
import { noteLaunchTarget } from '../lib/native/updates';
import {
  phoneSetup,
  widgetBridge,
  wp2Bridge,
  type PhoneSetupPlugin,
  type WidgetBridgePlugin,
  type Wp2BridgePlugin,
} from '../lib/native/plugins';
import { buzzTimes, REMINDER_CHANNEL } from '../lib/native/phoneSetup';
import {
  ASK_PERMS_AFTER_MS,
  GEO_PERM_OPTIONS,
  SECURE_CHECK_MS,
  WIDGET_FIRST_TAKE_MS,
  WIDGET_PUSH_DEBOUNCE_MS,
  WIDGET_PUSH_EVERY_MS,
  secureChange,
  takePending,
  widgetPayload,
  widgetSummary,
  widgetWaterToast,
  type WidgetSummary,
} from '../lib/nativeBridge/widget';
import {
  WP2_INIT_MS,
  WP2_PUSH_DEBOUNCE_MS,
  WP2_SIGNALS_EVERY_MS,
  clearJson,
  parseSignals,
  splitReminders,
  parseVisits,
  wp2Level,
  wp2Payload,
  wp2Ready,
  type SchedItem,
} from '../lib/nativeBridge/wp2';
import {
  buildSchedule,
  goFor,
  liveSources,
  schedContext,
  scheduleSig,
  type ScheduleItem,
} from '../lib/reminders/schedule';
import { anyCall, askFullScreenNow, CALLS_LEVEL, migrateAlerts, tagAlerts } from '../lib/reminders/alerts';
import { alertsFromHere, healthRefresh, healthTestBoot } from '../lib/reminders/health';
import { weeklyBackupCheck } from './backup';
import { ALL_ON_PHONE_LEVEL } from '../lib/nativeBridge/constants';
import { visitEntry, visitsOf } from '../lib/water/urine';
import { createWebSchedule, type WebSchedule } from '../lib/reminders/webSchedule';
import { PUSH_TOASTS, TEST_ALERT, subscribedHere } from '../lib/reminders/push';
import { KEYS } from '../lib/storage/keys';
import { lsGet } from '../lib/storage/local';
import { store } from '../lib/storage/store';
import type { Entry } from '../lib/storage/types';
import { getTodayKey } from '../lib/time/day';
import { sleepHours } from '../lib/insights/trends';
import { todoStat, type TodoItem } from '../lib/todos';
import { dayEntries, getWaterTotal } from '../lib/water/amount';
import { bottleLive } from '../lib/home/inputs';
import { bottleDrives, bottleLastDrink, bottleStepAlerts, bottleWidget } from '../lib/water/bottleSteps';
import { wpIsOn } from '../lib/waterPlan/v1/diary';
import { reminders as wp1Reminders, widgetPlan } from '../lib/waterPlan/v1/today';
import {
  addSignals,
  nativeSummary,
  reminders as wp2Reminders,
  wp2On,
  type NativeSummary,
} from '../lib/waterPlan/v2/ui';
import { cloud } from './cloud';
import { go } from './go';
import { ui } from './ui';

/** Old `schedSoon`: alerts are rebuilt 4 s after the last change. */
/** While the app is in front, how often it picks up water and signals logged from a notification or widget button. */
export const PHONE_TAKE_EVERY_MS = 5000;
export const SCHED_DEBOUNCE_MS = 4000;
/** Old: the first schedule 3 s after start. */
export const SCHED_FIRST_MS = 3000;
/** While the app is open, the alerts are rebuilt every 3 hours too (the next 24 hours move on). */
export const SCHED_REFRESH_MS = 3 * 3600000;
/** Old: the screenshot block follows the snippet viewer (#sn-view) only. */
export const SECURE_VIEW_IDS = ['sn-view'] as const;
/** Old `channels()`: quiet alerts for hours you never miss, firm ones for hours you often forget. */
export const WATER_CHANNELS: readonly Channel[] = [
  {
    id: 'water_quiet',
    name: 'Water (quiet)',
    description: 'Water reminders in hours you rarely miss',
    importance: 2,
    visibility: 1,
    vibration: false,
  },
  {
    id: 'water_firm',
    name: 'Water (firm)',
    description: 'Water reminders in hours you often forget',
    importance: 4,
    visibility: 1,
    vibration: true,
  },
];
/** Your own reminders and meal reminders: high, and they vibrate (on silent the PhoneSetup buzz takes over). */
export const REMINDER_CHANNELS: readonly Channel[] = [
  {
    id: REMINDER_CHANNEL,
    name: 'Reminders',
    description: 'Your own reminders and meal reminders',
    importance: 4,
    visibility: 1,
    vibration: true,
  },
];
export const TEST_ALERT_ID = 9999;
/** Shown just before Android's "Alarms and reminders" screen opens. */
export const EXACT_WHY = 'Turn on Alarms and reminders so reminders ring on their minute.';
export const TEST_ALERT_DELAY_MS = 2000;

/** The part of the LocalNotifications plugin the app uses. */
export type Notes = Pick<
  LocalNotificationsPlugin,
  | 'getPending'
  | 'cancel'
  | 'schedule'
  | 'createChannel'
  | 'checkPermissions'
  | 'requestPermissions'
  | 'checkExactNotificationSetting'
  | 'changeExactNotificationSetting'
  | 'addListener'
>;

export interface NativeDeps {
  widget: WidgetBridgePlugin | null;
  wp2: Wp2BridgePlugin | null;
  notes: Notes | null;
  go: (target: string) => void;
  toast: (msg: string) => void;
  /** Unseen snippets from friends (old `__sn.S.feed.filter(!mine && !seen).length`). */
  unseenSnippets: () => number;
  /** 3 random id characters for widget water entries. */
  rand3: () => string;
  /** Old askPerms: open the location question when location is not granted yet (weather). */
  askGeo: () => Promise<void>;
  /** Phone setup plugin (buzz on silent); missing on the website and in older tests. */
  setup?: PhoneSetupPlugin | null;
  /** Open the one-time "allow full screen alerts" question (call-like alerts). */
  askFullScreen?: () => void;
}

/** Old `buildSchedule()` with this app's plan modules: custom reminders, to-dos, bottle, water plan v1/v2 or smart water. */
export function currentSchedule(now: Date = new Date(), phone = false): ScheduleItem[] {
  let settings = store.settings;
  const data = store.data;
  const ctx = { data, settings, now };
  const v2 = wp2On(settings);
  // a bottle drunk to the end no longer pauses the water reminders, even before it is closed
  const L = bottleLive(data, settings, store.waterTarget, now);
  if (L && L.b && L.b.finished) settings = { ...settings, bottleOpen: null };
  return buildSchedule({
    now,
    settings,
    data,
    phone,
    ctx: schedContext(settings, data, now, store.waterTarget),
    wpOn: wpIsOn(settings),
    wp2On: v2,
    planReminders: (h) => (v2 ? wp2Reminders(ctx, h) : wp1Reminders(ctx, h)) as ScheduleItem[],
    bottleAlerts: (h) => bottlePaceAlerts(now, h),
  });
}

/**
 * The open bottle's step alerts ("Drink to mark 2 now"), from the same steps Home and the widget show.
 * Like the old `ensure()`, an open bottle with no finish-by time gets one saved.
 */
function bottlePaceAlerts(now: Date, horizon: number): ScheduleItem[] {
  const L = bottleLive(store.data, store.settings, store.waterTarget, now);
  if (!L) return [];
  if (L.changed) {
    store.patchSettings({ bottleOpen: L.o });
  }
  return L.b && !L.b.finished
    ? (bottleStepAlerts(L.b, now.getTime(), horizon, bottleLastDrink(store.data, L.o, now.getTime())) as ScheduleItem[])
    : [];
}

/**
 * What the phone gets for the plan widgets and plan reminders: the water plan summary, plus the open bottle's
 * steps (`bottle`) so the Next sip widget shows the same next step as Home. A bottle alone (plan off) is sent too.
 */
export function phoneSummary(now: Date): NativeSummary | Record<string, unknown> {
  const s0 = nativeSummary({ data: store.data, settings: store.settings, now });
  // bathroom visits of the last hours: the Urine widget counts them ("3 visits in 2 hours")
  const ms = now.getTime();
  const visits = visitsOf(store.data, ms)
    .filter((x) => ms - x.at <= 3 * 3600000)
    .map((x) => x.at);
  const s = visits.length ? { ...s0, visits } : s0;
  const L = bottleLive(store.data, store.settings, store.waterTarget, now);
  if (!L || !bottleDrives(L.b)) return s;
  return { ...s, pushedAt: now.getTime(), bottle: bottleWidget(L.b, L.o) };
}

/** Bathroom visits tapped on the Urine widget -> diary entries on their own day, with their real time. */
export function addVisits(list: readonly [number, 0 | 1 | 2 | 3][], rand: () => number = Math.random): number {
  let n = 0;
  let data = store.data;
  list.forEach(([ms, v]) => {
    const key = getTodayKey(new Date(ms));
    const cur: Entry[] = Array.isArray(data[key]) ? data[key] : [];
    if (cur.some((e) => Number(e.createdAt) === ms && (e as { urine?: unknown }).urine === v)) return; // already saved
    data = { ...data, [key]: [...cur, visitEntry(v, ms, rand)] };
    n++;
  });
  if (n) {
    store.commit({ data }, 'phone');
  }
  return n;
}

/** Old widget `summary()`. */
export function currentWidgetSummary(unseen: number, now: Date = new Date()): WidgetSummary {
  const key = getTodayKey(now);
  let st: { done: number; total: number } | null = null;
  try {
    st = todoStat((store.settings.todos || []) as TodoItem[], now);
  } catch {
    st = null;
  }
  let plan: unknown = null;
  try {
    plan = widgetPlan({ data: store.data, settings: store.settings, now });
  } catch {
    plan = null;
  }
  const summary = widgetSummary({
    todayKey: key,
    waterMl: getWaterTotal(dayEntries(store.data, key), store.settings),
    goal: store.waterTarget,
    todoStat: st,
    todos: store.settings.todos,
    unseenSnippets: unseen,
    plan,
    sleepHours: sleepHours(store.data, key),
  });
  // the phone's call-like alert wears the same world; the previous look keeps its plain page
  return readLook() === 'worlds' ? { ...summary, world: worldOf(lsGet(KEYS.theme)) } : summary;
}

export interface NativeApi {
  start(): () => void;
  /** Old `window.__schedSoon`: forget the last schedule sent and rebuild in 4 s. */
  schedSoon(): void;
  /** Old `pushSchedule` (rebuild now, skipped when nothing changed). */
  pushSchedule(): Promise<void>;
  enableAlerts(): Promise<boolean>;
  disableAlerts(): Promise<void>;
  quiet(): Promise<void>;
  testAlert(): Promise<void>;
  takeWater(): Promise<void>;
  takeSignals(): Promise<void>;
  pushWidget(): void;
  pushWp2(): void;
  checkSecure(): void;
  wp2IsReady(): boolean;
}

export function createNative(d: NativeDeps): NativeApi {
  // ---------- home-screen widgets (WidgetBridge) ----------
  let lastW = '';
  let wTimer: ReturnType<typeof setTimeout> | undefined;
  function pushWidget(): void {
    if (!d.widget) return;
    let p: { json: string } | null = null;
    try {
      p = signedOut()
        ? lastW === '{}'
          ? null
          : { json: '{}' }
        : widgetPayload(currentWidgetSummary(d.unseenSnippets()), lastW);
    } catch {
      p = null;
    }
    if (!p) return;
    lastW = p.json;
    d.widget.update(p).catch(() => {
      lastW = ''; // not taken by the phone: send it again at the next check
    });
  }
  function soonWidget(): void {
    clearTimeout(wTimer);
    wTimer = setTimeout(pushWidget, WIDGET_PUSH_DEBOUNCE_MS);
  }
  /** Water added from a widget while the app was closed: into the 4 AM day of each tap. */
  async function takeWater(): Promise<void> {
    // signed out (also an expired session): the taps stay on the phone until someone signs in again
    if (!d.widget || signedOut()) return;
    try {
      const raw = await d.widget.takePending();
      if (signedOut()) return;
      const items = takePending(raw, Date.now(), d.rand3, store.settings.bottleOpen);
      if (!items.length) return;
      const data = { ...store.data };
      items.forEach((it) => {
        const list: Entry[] = Array.isArray(data[it.key]) ? data[it.key] : [];
        data[it.key] = [...list, it.entry];
      });
      store.commit({ data }, 'phone');
      const t = widgetWaterToast(items);
      if (t) d.toast(t);
    } catch {
      /* ignore, like the old code */
    }
  }
  // every time the app opens: check permissions and ask for the ones that are missing
  async function askPerms(): Promise<void> {
    try {
      if (d.notes) {
        const pr = await d.notes.checkPermissions();
        if (!pr || pr.display !== 'granted') await d.notes.requestPermissions();
      }
    } catch {
      /* ignore */
    }
    try {
      await d.askGeo();
    } catch {
      /* ignore */
    }
  }
  // Snippets screen: block screenshots and screen recording while a snippet is on screen
  let sec = false;
  function checkSecure(): void {
    if (!d.widget) return;
    const open = SECURE_VIEW_IDS.some((id) => {
      const v = document.getElementById(id);
      return !!(v && !v.hidden);
    });
    const c = secureChange(sec, open);
    if (!c) return;
    sec = c.on;
    d.widget.secure(c).catch(() => {});
  }

  // ---------- water plan v2 on the phone (Wp2Bridge, level 4+) ----------
  let lvl = 0;
  let lastP = '';
  let pTimer: ReturnType<typeof setTimeout> | undefined;
  let lvlKnown = false;
  const ready = () => wp2Ready(lvl, !!d.wp2);
  /** The app level, asked once. Before it is known nothing may be scheduled: plan alerts would ring twice. */
  async function readLevel(): Promise<void> {
    if (!d.wp2 || lvlKnown) return;
    try {
      lvl = wp2Level(await d.wp2.info());
      lvlKnown = true;
    } catch {
      lvl = 0;
    }
  }
  function pushWp2(): void {
    if (!d.wp2) return;
    let p: { json: string } | null = null;
    try {
      p = signedOut()
        ? ready() && lastP !== '{}'
          ? { json: '{}' }
          : null
        : wp2Payload(phoneSummary(new Date()), lastP, ready());
    } catch {
      p = null;
    }
    if (!p) return;
    lastP = p.json;
    d.wp2.update(p).catch(() => {
      lastP = '';
    });
  }
  function soonWp2(): void {
    clearTimeout(pTimer);
    pTimer = setTimeout(pushWp2, WP2_PUSH_DEBOUNCE_MS);
  }
  async function takeSignals(): Promise<void> {
    if (!ready() || !d.wp2 || signedOut()) return; // signed out: they wait on the phone
    try {
      // visits first: the urine signal below then points at a saved visit
      if (lvl >= CALLS_LEVEL && d.wp2.takeVisits) {
        const vs = parseVisits(await d.wp2.takeVisits());
        if (!signedOut() && vs.length && addVisits(vs)) schedSoon();
      }
    } catch {
      /* ignore */
    }
    try {
      const list = parseSignals(await d.wp2.takeSignals());
      if (!list.length || signedOut()) return;
      const r = addSignals(store.settings, list as unknown[][], Date.now());
      if (r.n) {
        store.commit({ settings: r.settings }, 'phone');
      }
    } catch {
      /* ignore */
    }
  }
  async function initWp2(): Promise<void> {
    if (!d.wp2) return;
    await readLevel();
    if (!ready()) return;
    if (lvl >= CALLS_LEVEL) {
      // once after the update: the reminders you already had become call-like (the rest of each stays)
      const m = migrateAlerts(store.settings);
      if (m) {
        store.commit({ settings: m });
      }
    }
    await takeSignals();
    pushWp2();
    schedSoon(); // move the plan reminders over to the phone
    void askFullScreenOnce();
  }
  /** Call-like alerts need "Full screen alerts" (Android 14+): ask once, with the reason, and a button to settings. */
  async function askFullScreenOnce(): Promise<void> {
    if (!d.setup || !d.askFullScreen) return;
    try {
      const st = await d.setup.status();
      const show = askFullScreenNow({
        native: true,
        level: lvl,
        anyCall: anyCall(store.settings),
        allowed: st ? st.fullScreen : undefined,
        asked: !!store.settings.fullScreenAsked,
      });
      if (!show) return;
      store.patchSettings({ fullScreenAsked: true });
      d.askFullScreen();
    } catch {
      /* ignore */
    }
  }
  /** Old `__wp2native.take`: plan reminders go to the phone (replacing its list), the rest stays here. */
  function wp2Take(list: ScheduleItem[]): ScheduleItem[] {
    const all = lvl >= ALL_ON_PHONE_LEVEL;
    const s = splitReminders(list as SchedItem[], ready(), all);
    if (s.toPhone !== null && d.wp2) {
      const o: { json: string; live?: string } = { json: s.toPhone };
      // level 6: say which reminders still exist, so the phone drops snoozes of deleted or changed ones
      if (all) o.live = JSON.stringify(liveSources(store.settings));
      d.wp2.setReminders(o).catch(() => {
        lastSig = ''; // not saved on the phone: send again at the next change or resume
      });
    }
    return s.rest.filter((x): x is SchedItem => !!x) as ScheduleItem[];
  }
  const ownList = () => ready() && lvl >= ALL_ON_PHONE_LEVEL;
  function wp2Clear(): void {
    const j = clearJson(ready());
    if (j !== null && d.wp2) d.wp2.setReminders(ownList() ? { json: j, off: true } : { json: j }).catch(() => {});
  }

  // ---------- reminders scheduled on the phone (LocalNotifications) ----------
  let schedTimer: ReturnType<typeof setTimeout> | undefined;
  let lastSig = '';
  let chOk = false;
  // alerts on here, and not handed to another of the owner's apps on this phone ("This app sends my alerts")
  const signedOut = () => lsGet(KEYS.signedOut) === '1';
  const alertsHere = () => !signedOut() && subscribedHere(lsGet(KEYS.push)) && alertsFromHere(lsGet(KEYS.alertsFrom));
  function soonSched(): void {
    clearTimeout(schedTimer);
    schedTimer = setTimeout(() => void pushSchedule(), SCHED_DEBOUNCE_MS);
  }
  function schedSoon(): void {
    lastSig = '';
    soonSched();
    healthRefresh(); // a reminder was saved: check again that the phone can still ring it
  }
  async function channels(n: Notes): Promise<void> {
    if (chOk) return;
    try {
      for (const c of WATER_CHANNELS.concat(REMINDER_CHANNELS)) await n.createChannel(c);
      chOk = true;
    } catch {
      chOk = false;
    }
  }
  function setBuzz(times: number[]): void {
    if (d.setup) d.setup.setBuzz({ json: JSON.stringify(times) }).catch(() => {});
  }
  async function nativeSchedule(): Promise<void> {
    const n = d.notes;
    if (!n) return;
    try {
      try {
        const p = await n.getPending();
        if (p && p.notifications && p.notifications.length)
          await n.cancel({ notifications: p.notifications.map((x) => ({ id: x.id })) });
      } catch {
        lastSig = ''; // try again at the next change; the phone's own alerts below still go out
      }
      if (d.wp2 && !lvlKnown) await readLevel();
      if (!alertsHere()) {
        wp2Clear();
        setBuzz([]);
        return;
      }
      let list = currentSchedule(new Date(), ownList());
      // app level 5: bottle steps and call-like alerts run on the phone too (Drank it, Snooze, full screen)
      if (ready() && lvl >= CALLS_LEVEL) list = tagAlerts(list, store.settings);
      list = wp2Take(list); // app level 4: plan reminders run on the phone (snooze, restart)
      setBuzz(buzzTimes(list, Date.now())); // your own reminders still buzz when the phone is on silent
      if (!list.length) return;
      await channels(n);
      await n.schedule({
        notifications: list.map((x, i) => ({
          id: i + 1,
          title: x.title,
          body: x.body,
          schedule: { at: new Date(x.at), allowWhileIdle: true },
          extra: { go: goFor(x.tag) },
          ...(x.channel && chOk ? { channelId: x.channel } : {}),
        })),
      });
    } catch {
      lastSig = ''; // send again at the next change or resume
    }
  }
  async function pushSchedule(): Promise<void> {
    if (!d.notes) return;
    if (d.wp2 && !lvlKnown) await readLevel();
    let sg = '';
    try {
      const list = currentSchedule(new Date(), ownList());
      sg = scheduleSig(list) + alertsHere();
      // the phone's own list also holds how each alert shows, its days and what still exists: a change of only that
      // (from sync, or a to-do done after its alert was snoozed) must reach the phone too
      if (ownList())
        sg += JSON.stringify([
          tagAlerts(list, store.settings).map((x) => [x.al, x.rep, x.hm, x.once]),
          liveSources(store.settings),
        ]);
    } catch {
      return;
    }
    if (sg === lastSig) return;
    lastSig = sg;
    await nativeSchedule();
  }

  /** Native branch of the old enablePush (Settings > Reminders > Alerts on this phone). */
  async function enableAlerts(): Promise<boolean> {
    const n = d.notes;
    if (!n) {
      d.toast(PUSH_TOASTS.failed);
      return false;
    }
    try {
      let pr = await n.checkPermissions();
      if (!pr || pr.display !== 'granted') pr = await n.requestPermissions();
      if (!pr || pr.display !== 'granted') {
        d.toast(PUSH_TOASTS.nativeBlocked);
        return false;
      }
      try {
        const ex = await n.checkExactNotificationSetting();
        if (ex && ex.exact_alarm !== 'granted') {
          d.toast(EXACT_WHY);
          await n.changeExactNotificationSetting();
        }
      } catch {
        /* ignore */
      }
      store.setLocal(KEYS.push, '1');
      lastSig = '';
      void pushSchedule();
      return true;
    } catch {
      d.toast(PUSH_TOASTS.failed);
      return false;
    }
  }
  /** Log out: cancel every alert and empty the widgets, before the page reloads. */
  async function quiet(): Promise<void> {
    clearTimeout(schedTimer);
    clearTimeout(wTimer);
    clearTimeout(pTimer);
    lastSig = '';
    // an explicit log out: waiting widget taps are dropped, so they never reach the next account
    try {
      await d.widget?.takePending();
      if (ready() && d.wp2) {
        if (lvl >= CALLS_LEVEL) await d.wp2.takeVisits?.();
        await d.wp2.takeSignals();
      }
    } catch {
      /* logging out goes on */
    }
    lastW = '';
    lastP = '';
    if (d.widget) await d.widget.update({ json: '{}' }).catch(() => {});
    if (d.wp2) await d.wp2.update({ json: '{}' }).catch(() => {});
    await nativeSchedule();
  }

  /** Native branch of the old disablePush: the caller removed the flag; cancel everything here and on the phone. */
  async function disableAlerts(): Promise<void> {
    lastSig = '';
    await nativeSchedule();
  }
  async function testAlert(): Promise<void> {
    const n = d.notes;
    try {
      if (!n) throw new Error('no plugin');
      const pr = await n.checkPermissions();
      if (!pr || pr.display !== 'granted') {
        d.toast(PUSH_TOASTS.turnOnFirst);
        return;
      }
      await n.schedule({
        notifications: [
          {
            id: TEST_ALERT_ID,
            title: TEST_ALERT.title,
            body: TEST_ALERT.body,
            schedule: { at: new Date(Date.now() + TEST_ALERT_DELAY_MS), allowWhileIdle: true },
          },
        ],
      });
      d.toast(PUSH_TOASTS.testSoon);
    } catch {
      d.toast(PUSH_TOASTS.testFailed);
    }
  }

  function start(): () => void {
    const offs: (() => void)[] = [];
    const later = (f: () => void, ms: number) => {
      const t = setTimeout(f, ms);
      offs.push(() => clearTimeout(t));
    };
    const every = (f: () => void, ms: number) => {
      const t = setInterval(f, ms);
      offs.push(() => clearInterval(t));
    };
    // data or settings changed (old renderMain hooks + the __cloud.dirty hook)
    offs.push(
      store.subscribe(() => {
        if (d.widget) soonWidget();
        if (ready()) soonWp2();
        if (d.notes) soonSched();
      }),
    );
    const vis = () => {
      const shown = document.visibilityState === 'visible';
      if (d.widget) {
        if (shown) void takeWater().then(soonWidget);
        else pushWidget();
      }
      if (d.wp2) {
        if (shown) void takeSignals().then(soonWp2);
        else pushWp2();
      }
      if (shown) healthRefresh(); // back in the app: permissions may have been turned off meanwhile
      if (d.notes) {
        if (shown) soonSched();
        else {
          clearTimeout(schedTimer);
          void pushSchedule();
        }
      }
    };
    document.addEventListener('visibilitychange', vis);
    offs.push(() => document.removeEventListener('visibilitychange', vis));

    if (d.widget) {
      every(soonWidget, WIDGET_PUSH_EVERY_MS);
      later(() => void takeWater().then(pushWidget), WIDGET_FIRST_TAKE_MS);
      // a notification's Drank it (or a widget tap) while the app is in front: show it here within seconds
      every(() => {
        if (document.visibilityState === 'visible') void takeWater();
      }, PHONE_TAKE_EVERY_MS);
      later(() => void askPerms(), ASK_PERMS_AFTER_MS);
      every(checkSecure, SECURE_CHECK_MS);
    }
    if (d.wp2) {
      every(() => {
        void takeSignals();
        soonWp2();
      }, WP2_SIGNALS_EVERY_MS);
      every(() => {
        if (document.visibilityState === 'visible') void takeSignals();
      }, PHONE_TAKE_EVERY_MS);
      later(() => void initWp2(), WP2_INIT_MS);
    }
    if (d.notes) {
      // a notification tapped: open the screen it is about
      const h = d.notes.addListener('localNotificationActionPerformed', (e: ActionPerformed) => {
        const g = e && e.notification && e.notification.extra && (e.notification.extra as { go?: unknown }).go;
        if (typeof g === 'string' && g) d.go(g);
      });
      offs.push(() => {
        void h.then((x) => x.remove()).catch(() => {});
      });
      later(soonSched, SCHED_FIRST_MS);
      every(schedSoon, SCHED_REFRESH_MS);
    }
    return () => {
      offs.forEach((f) => f());
      clearTimeout(wTimer);
      clearTimeout(pTimer);
      clearTimeout(schedTimer);
      if (sec && d.widget) {
        sec = false;
        d.widget.secure({ on: false }).catch(() => {});
      }
    };
  }

  return {
    start,
    schedSoon,
    pushSchedule,
    enableAlerts,
    disableAlerts,
    quiet,
    testAlert,
    takeWater,
    takeSignals,
    pushWidget,
    pushWp2,
    checkSecure,
    wp2IsReady: ready,
  };
}

// ---------- the one running instance ----------

let active: NativeApi | null = null;

/** Old askPerms' location part: ask once when location is not granted (weather uses it). */
async function askGeo(): Promise<void> {
  if (!navigator.permissions || !navigator.geolocation) return;
  const st = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
  if (st.state !== 'granted')
    navigator.geolocation.getCurrentPosition(
      () => {},
      () => {},
      GEO_PERM_OPTIONS,
    );
}

let backOn = false;
/** Android Back. A listener replaces Capacitor's default, which did nothing here (the app keeps no page history). */
async function listenBack(): Promise<void> {
  if (backOn) return;
  backOn = true;
  try {
    const { App } = await import('@capacitor/app');
    await App.addListener('backButton', () => goBack(() => void App.exitApp()));
  } catch {
    backOn = false;
  }
}

/** Start the phone side (App.tsx, once). Does nothing on the website. Returns a stop function. */
export function startNative(): () => void {
  healthTestBoot();
  if (!isNative()) return () => {};
  let stop: (() => void) | null = null;
  let cancelled = false;
  void (async () => {
    let notes: Notes | null = null;
    try {
      notes = (await import('@capacitor/local-notifications')).LocalNotifications;
    } catch {
      notes = null;
    }
    if (cancelled) return;
    const api = createNative({
      widget: widgetBridge(),
      wp2: wp2Bridge(),
      setup: phoneSetup(),
      notes,
      go: (target) => {
        noteLaunchTarget();
        go(target);
      },
      toast,
      unseenSnippets: () => snState.feed.filter((x) => !x.mine && !x.seen).length,
      rand3: () => Math.random().toString(36).slice(2, 5),
      askGeo,
      askFullScreen: () => ui.open('fs-ask'),
    });
    active = api;
    stop = api.start();
    void listenBack();
    healthRefresh(); // app opened: are notifications, alarms, full screen and battery still allowed?
  })();
  // weekly backup on the phone: a little after opening (the day's data is loaded), and when the app comes back
  const bk = () => void weeklyBackupCheck();
  const bkTimer = setTimeout(bk, 10000);
  const bkVis = () => {
    if (document.visibilityState === 'visible') bk();
  };
  document.addEventListener('visibilitychange', bkVis);
  return () => {
    cancelled = true;
    stop?.();
    active = null;
    clearTimeout(bkTimer);
    document.removeEventListener('visibilitychange', bkVis);
  };
}

/** Log out in the app (cloud.ts). Does nothing on the website. */
export async function nativeQuiet(): Promise<void> {
  await active?.quiet();
}

/** Old `window.__schedSoon`: rebuild every alert 4 s from now (phone alerts in the app, the web schedule on the site). */
export function schedSoon(): void {
  active?.schedSoon();
  web?.schedSoon();
}

/** Settings > Reminders switch turned on, in the app: ask for notifications (and exact alarms), then schedule. */
export async function nativeAlertsOn(): Promise<boolean> {
  if (!active) {
    toast(PUSH_TOASTS.failed);
    return false;
  }
  return active.enableAlerts();
}

/** Phone setup > Notifications: Android's question. False when it was not allowed (then its settings screen opens). */
export async function nativeAskNotes(): Promise<boolean> {
  try {
    const n = (await import('@capacitor/local-notifications')).LocalNotifications;
    let pr = await n.checkPermissions();
    if (!pr || pr.display !== 'granted') pr = await n.requestPermissions();
    return !!pr && pr.display === 'granted';
  } catch {
    return false;
  }
}

/** Settings > Reminders switch turned off, in the app (after the flag was removed): cancel all alerts. */
export async function nativeAlertsOff(): Promise<void> {
  await active?.disableAlerts();
}

/** "Send a test alert" in the app. */
export async function nativeTestAlert(): Promise<void> {
  if (!active) {
    toast(PUSH_TOASTS.testFailed);
    return;
  }
  await active.testAlert();
}

// ---------- website alerts (web push schedule) ----------

let web: WebSchedule | null = null;

/**
 * Start the website's alerts schedule (App.tsx, once). Does nothing in the Android app.
 * When alerts are on here and the user is approved, the next alerts are written to the `reminders` table:
 * 4 s after each change, at once when the app is hidden, 4 s after it shows again. Returns a stop function.
 */
export function startWebAlerts(): () => void {
  if (isNative()) return () => {};
  const w = createWebSchedule({
    db: () => cloud.client(),
    me: () => cloud.me,
    alertsHere: () => subscribedHere(lsGet(KEYS.push)),
    schedule: (now) => currentSchedule(now),
  });
  web = w;
  // data or settings changed (old __cloud.dirty hook)
  const offStore = store.subscribe(() => w.soon());
  const vis = () => w.onVisibility(document.visibilityState === 'hidden');
  document.addEventListener('visibilitychange', vis);
  return () => {
    offStore();
    document.removeEventListener('visibilitychange', vis);
    w.stop();
    if (web === w) web = null;
  };
}

/** Alerts were just turned on on the website: send the schedule now (old `lastSig = ''; pushSchedule()`). */
export async function webAlertsOn(): Promise<void> {
  await web?.pushFresh();
}
