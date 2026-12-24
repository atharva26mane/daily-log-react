// The bridge between the AI logic (src/lib/ai, pure) and the live app: the day open in the app,
// the "world" the actions read, saving a changed world, and the one AI client.
// Old globals: activeDateKey, viewingPastDay, allData, SETTINGS, getAiKey, aiGenerate, window.__aiWhy.
import { schedSoon } from '../../app/native';
import { readLook } from '../../app/body';
import { ui } from '../../app/ui';
import { cloud } from '../../app/cloud';
import { AiClient, aiWhyText } from '../../lib/ai/client';
import type { ProposalEnv } from '../../lib/ai/proposals';
import type { AiWorld, UiPrefs } from '../../lib/ai/types';
import { canEdit } from '../../lib/entries/entries';
import { isNative } from '../../lib/native/platform';
import { worldOf } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { getTodayKey, type DayKey } from '../../lib/time/day';
import { setSignal } from '../../lib/waterPlan/v2/ui';
import { setData, setSettings, setPref, redraw } from '../../app/actions';
import { switchLook, switchWorld } from '../worlds/picker/switch';

/** The day open in the app (old activeDateKey). */
export function activeDay(now: Date = new Date()): DayKey {
  return ui.day || getTodayKey(now);
}
/** Old viewingPastDay. */
export function viewingPastDay(now: Date = new Date()): boolean {
  return activeDay(now) !== getTodayKey(now);
}

/** The one AI client (keeps the 3-failures pause and the last error, like the old globals). */
export const aiClient = new AiClient({
  isOn: () => cloud.aiOn(),
  server: (body, ms) => cloud.aiServer(body, ms),
});
/** Old getAiKey(): AI is on for this account. */
export const aiOn = (): boolean => aiClient.hasAi();
/** Old window.__aiWhy(). */
export const aiWhy = (): string => aiWhyText(cloud.me);

// ---------- display settings that live on this phone (old UI_SET get/set) ----------
const TS_IN: Record<string, UiPrefs['text_size']> = { '': 'normal', l: 'large', xl: 'xlarge' };
const TS_OUT: Record<UiPrefs['text_size'], string> = { normal: '', large: 'l', xlarge: 'xl' };

export function readUi(): UiPrefs {
  const b = typeof document !== 'undefined' ? document.body : null;
  return {
    theme: worldOf(lsGet(KEYS.theme)),
    design: readLook() === 'classic' ? 'previous' : 'new',
    text_size: TS_IN[lsGet(KEYS.textSize) || ''] || 'normal',
    vibration: lsGet(KEYS.haptics) === 'off' ? 'off' : 'on',
    copy_button: b && b.classList.contains('no-copy') ? 'off' : lsGet(KEYS.copyBtn) === 'off' ? 'off' : 'on',
    water_sound: lsGet(KEYS.sound) === 'on' ? 'on' : 'off',
  };
}

function writeUi(next: UiPrefs, cur: UiPrefs): void {
  const b = document.body;
  if (next.theme !== cur.theme) {
    switchWorld(next.theme);
  }
  if (next.design !== cur.design) switchLook(next.design === 'previous' ? 'classic' : 'worlds');
  if (next.text_size !== cur.text_size) {
    const v = TS_OUT[next.text_size];
    setPref(KEYS.textSize, v);
    if (v) b.dataset.ts = v;
    else delete b.dataset.ts;
  }
  if (next.vibration !== cur.vibration) setPref(KEYS.haptics, next.vibration);
  if (next.copy_button !== cur.copy_button) {
    setPref(KEYS.copyBtn, next.copy_button);
    b.classList.toggle('no-copy', next.copy_button === 'off');
  }
  if (next.water_sound !== cur.water_sound) setPref(KEYS.sound, next.water_sound);
}

/** What the actions read: the live data and settings. */
export function getWorld(): AiWorld {
  return { data: store.data, settings: store.settings, ui: readUi() };
}

/** Save what an action or a card changed (old saveData + saveSettings + renderMain). */
export function applyWorld(w: AiWorld): void {
  const cur = getWorld();
  if (w.data !== cur.data) {
    setData(w.data);
  }
  if (w.settings !== cur.settings) {
    setSettings(w.settings);
    schedSoon();
  }
  const keys = Object.keys(w.ui) as (keyof UiPrefs)[];
  if (keys.some((k) => w.ui[k] !== cur.ui[k])) {
    writeUi(w.ui, cur.ui);
    redraw('ui');
  }
}

/** Old alertsOn(): native -> daily_log_push_v1 === '1'; web -> notification permission granted. */
export function alertsOn(): boolean {
  try {
    if (isNative()) return lsGet(KEYS.push) === '1';
  } catch {
    /* ignore */
  }
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/** Everything a card or an action needs from the app. */
export function proposalEnv(now: Date = new Date()): ProposalEnv {
  return {
    now,
    dayKey: activeDay(now),
    alertsOn: alertsOn(),
    canEdit: (k) => canEdit(k, now),
    setSignal: (s, kind, level, nowMs) => setSignal(s, kind, level, nowMs),
  };
}
