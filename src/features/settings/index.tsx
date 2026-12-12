import { adminBadge } from '../../lib/admin/badge';
// Settings tab: the old "#settings-modal" shown as a full page (".as-page"), same rows, ids and words.
// Ports the static markup (old index.html ~2192-2248) and the row handlers spread over the page:
// settings block (~5893-5918), account (~6386-6455), weather row (~7346-7352), Update app (~7362-7372),
// polish block (vibration, copy, text size, invite, share picture ~7472-7550), water sound (~9917),
// tilt test (~10131), wp2 box (~11481-11499) and the openers of other sheets.
import { useEffect, useReducer, useRef, useSyncExternalStore, type MouseEvent as RMouseEvent } from 'react';
import { cloud } from '../../app/cloud';
import { ui, useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { toast } from '../../components/toast';
import { copyText } from '../../lib/copy/clipboard';
import {
  APP_INVITE_COPIED,
  APP_INVITE_TEXT,
  APP_INVITE_TITLE,
  COULD_NOT_COPY,
  SHARE_FAILED,
  SHARE_MAKING,
  SHARE_PICTURE_TEXT,
  SHARE_PICTURE_TITLE,
  SHARE_SAVED,
  shareFileName,
} from '../../lib/copy/texts';
import { lockCfg } from '../../lib/lock/lock';
import { isNative, share } from '../../lib/native/platform';
import {
  accountName,
  APP_BUILD,
  applyWp2Time,
  bottleRowText,
  catsRowText,
  cleanName,
  copyButtonOn,
  HAPTICS_ON_BUZZ,
  hapticsLabel,
  memRowText,
  nextTextSize,
  onOff,
  SIGNOUT,
  soundOn,
  stepWater,
  textSizeLabel,
  toggleHaptics,
  UPDATING,
  updateUrl,
  wp2SetNote,
  wxLabel,
} from '../../lib/settings/settings';
import { SETTINGS_ROWS_CLOSE_FIRST, viewUnderSettings } from '../../lib/home/tabs';
import { storedTheme, themeLabel } from '../../lib/settings/theme';
import { KEYS } from '../../lib/storage/keys';
import { lsGet, lsSet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { getTodayKey } from '../../lib/time/day';
import { waterSizesLabel } from '../../lib/water/quick';
import { bottleSize } from '../../lib/water/bottle';
import { C as WP2C } from '../../lib/waterPlan/v2/engine';
import { wakeBedOk, wp2On } from '../../lib/waterPlan/v2/ui';
import { buzz, drawCopyClass, readWx, reapplyBody, setWx, wxOn } from './effects';
import { AiIcon, BackupIcon, BellIcon, FriendsIcon, InsightsIcon, ThemeIcon } from './icons';
import { makeCard } from './shareCanvas';
import { playPlop } from './sound';

export { SettingsSheets } from './sheets';

/** Old copyText fallback: hidden textarea + execCommand('copy'). */
function execCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
const copy = (t: string) =>
  copyText(t, {
    writeText: navigator.clipboard ? (x: string) => navigator.clipboard.writeText(x) : null,
    execCopy,
  });

/** A sheet opened from a row (old `via` on the page: open at once, no close first). */
const openSheet = (name: string, arg?: unknown) => () => ui.open(name, arg);

/**
 * A row whose old handler first closed the Settings page, so the sheet opens over the page under it (Home, Water or
 * History), then opened the sheet, some after a short wait (see SETTINGS_ROWS_CLOSE_FIRST).
 */
const closeThenOpen = (row: string, name: string, arg?: unknown) => () => {
  ui.leaveSettings();
  const wait = SETTINGS_ROWS_CLOSE_FIRST[row] || 0;
  if (wait) setTimeout(() => ui.open(name, arg), wait);
  else ui.open(name, arg);
};

const save = (next: Settings) => {
  store.settings = next;
  store.saveSettings();
};

function TimeRow({ id, label, val }: { id: string; label: string; val: string }) {
  return (
    <label className="set-row">
      <span className="set-name">{label}</span>
      <input type="time" id={id} defaultValue={val} key={id + val} aria-label={label} />
    </label>
  );
}

interface TiltState {
  nOri: number;
  nMot: number;
  lastG: number | null;
  lastX: number | null;
}

/** Taps on the version that open the design kit gallery, and the pause that ends a run of taps. */
export const GALLERY_TAPS = 5;
export const VERSION_TAP_MS = 700;

export function SettingsPage() {
  const admBadge = useSyncExternalStore(adminBadge.subscribe, adminBadge.get);
  const s = useStore();
  useUi();
  const sync = useSyncExternalStore(cloud.subscribe, () => cloud.syncText);
  const me = cloud.me;
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const sheetRef = useRef<HTMLDivElement>(null);
  const soTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [so, setSo] = useReducer((_: string, v: string) => v, SIGNOUT.idle);
  const [build, setBuild] = useReducer((_: string, v: string) => v, APP_BUILD);
  const [tilt, setTilt] = useReducer((_: string, v: string) => v, 'Tap to test');
  const tiltOn = useRef(false);
  const tiltState = useRef<TiltState>({ nOri: 0, nMot: 0, lastG: null, lastX: null });

  // body.set-page while the page shows (old MutationObserver in the home-tabs block); scroll to top on open.
  // The page under Settings stays open in the old app, so body.hx-home / hx-water stay on (viewUnderSettings).
  // App sets the view classes in its own effect, which runs after ours, so apply again after it.
  useEffect(() => {
    const b = document.body;
    const view = viewUnderSettings(ui.underSettings, !!ui.day && ui.day !== getTodayKey(new Date()));
    const apply = () => {
      b.classList.toggle('hx-home', view === 'home');
      b.classList.toggle('hx-water', view === 'water');
    };
    apply();
    const t = setTimeout(apply, 0);
    document.body.classList.add('set-page');
    if (sheetRef.current) sheetRef.current.scrollTop = 0;
    return () => {
      clearTimeout(t);
      document.body.classList.remove('set-page');
      clearTimeout(soTimer.current);
      tiltOn.current = false;
    };
  }, []);

  // Tilt test counters (old block ~10129-10136).
  useEffect(() => {
    const st = tiltState.current;
    const ori = (e: DeviceOrientationEvent) => {
      st.nOri++;
      if (typeof e.gamma === 'number') st.lastG = e.gamma;
    };
    const mot = (e: DeviceMotionEvent) => {
      st.nMot++;
      const g = e.accelerationIncludingGravity;
      if (g && typeof g.x === 'number') st.lastX = g.x;
    };
    window.addEventListener('deviceorientation', ori);
    window.addEventListener('devicemotion', mot);
    return () => {
      window.removeEventListener('deviceorientation', ori);
      window.removeEventListener('devicemotion', mot);
    };
  }, []);

  const settings = s.settings;

  const signOut = async () => {
    if (so !== SIGNOUT.arm) {
      setSo(SIGNOUT.arm);
      soTimer.current = setTimeout(() => setSo(SIGNOUT.idle), SIGNOUT.armMs);
      return;
    }
    clearTimeout(soTimer.current);
    setSo(SIGNOUT.busy);
    await cloud.signOut();
  };

  const update = async () => {
    setBuild(UPDATING);
    try {
      if (navigator.serviceWorker) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (window.caches) {
        const ks = await caches.keys();
        await Promise.all(ks.map((k) => caches.delete(k)));
      }
    } catch {
      /* ignore */
    }
    location.replace(updateUrl(location.pathname, Date.now()));
  };

  // Dev-only design kit gallery: 5 quick taps on the version open it. A tap on the version still updates
  // the app as before, once no more taps come (VERSION_TAP_MS); taps on the rest of the row update at once.
  const verTaps = useRef<{ n: number; t?: ReturnType<typeof setTimeout> }>({ n: 0 });
  useEffect(() => () => clearTimeout(verTaps.current.t), []);
  const tapVersion = (e: RMouseEvent) => {
    e.stopPropagation();
    const v = verTaps.current;
    clearTimeout(v.t);
    v.n++;
    if (v.n >= GALLERY_TAPS) {
      v.n = 0;
      ui.open('gallery');
      return;
    }
    v.t = setTimeout(() => {
      v.n = 0;
      void update();
    }, VERSION_TAP_MS);
  };

  const invite = async () => {
    if ('share' in navigator || isNative()) {
      try {
        await share({ title: APP_INVITE_TITLE, text: APP_INVITE_TEXT });
      } catch {
        /* cancelled */
      }
    } else {
      const ok = await copy(APP_INVITE_TEXT);
      toast(ok ? APP_INVITE_COPIED : COULD_NOT_COPY);
    }
  };

  const sharePicture = async () => {
    try {
      toast(SHARE_MAKING);
      const blob = await makeCard();
      if (!blob) throw new Error('no picture');
      const file = new File([blob], shareFileName(getTodayKey()), { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: SHARE_PICTURE_TITLE, text: SHARE_PICTURE_TEXT });
        } catch {
          /* cancelled */
        }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast(SHARE_SAVED);
      }
    } catch {
      toast(SHARE_FAILED);
    }
  };

  const tiltTap = () => {
    tiltOn.current = !tiltOn.current;
    if (!tiltOn.current) {
      setTilt('Tap to test');
      return;
    }
    const calm =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      if (!tiltOn.current) return;
      const t = tiltState.current;
      // The old value is the water tank's own tilt; outside the tank the turn reading (gamma, clamped) stands in.
      const tv = Math.max(-24, Math.min(24, t.lastG || 0));
      setTilt(
        'tilt ' +
          tv.toFixed(1) +
          ' | turn ' +
          t.nOri +
          (t.lastG === null ? '' : ' (' + Math.round(t.lastG) + ')') +
          ' | motion ' +
          t.nMot +
          (t.lastX === null ? '' : ' (' + t.lastX.toFixed(1) + ')') +
          (calm ? ' | reduced motion ON' : ''),
      );
      setTimeout(tick, 300);
    };
    tick();
  };

  const wpOk = wakeBedOk(settings);
  const mt = settings.mealTimes || {};
  const pr = settings.profile || {};
  const nCustom = (settings.catCustom || []).length;
  const mem = Array.isArray(settings.aiNotes) ? settings.aiNotes.length : 0;

  return (
    <div id="settings-modal" className="overlay as-page open">
      <div className="sheet settings-sheet" role="dialog" aria-modal="true" aria-label="Settings" ref={sheetRef}>
        <div className="chat-head">
          <h2 className="sheet-title">Settings</h2>
          <div className="chat-head-btns">
            <button id="settings-close-btn" onClick={() => ui.setTab('home')}>
              Done
            </button>
          </div>
        </div>

        <div className="set-quick" id="set-quick">
          <button type="button" className="sq-tile" data-go="open-insights-btn" onClick={openSheet('insights')}>
            <span className="sq-ic">
              <InsightsIcon />
            </span>
            <span className="sq-lb">Insights</span>
          </button>
          <button type="button" className="sq-tile" data-go="open-lb-btn" onClick={openSheet('friends')}>
            <span className="sq-ic">
              <FriendsIcon />
            </span>
            <span className="sq-lb">Friends</span>
          </button>
          <button type="button" className="sq-tile" data-go="open-bell-btn" onClick={openSheet('snippets', 'updates')}>
            <span className="sq-ic">
              <BellIcon />
            </span>
            <span className="sq-lb">Updates</span>
          </button>
          <button type="button" className="sq-tile" data-go="open-theme-btn" onClick={openSheet('theme')}>
            <span className="sq-ic">
              <ThemeIcon />
            </span>
            <span className="sq-lb">Theme</span>
          </button>
          <button type="button" className="sq-tile" data-go="open-ai-btn" onClick={openSheet('ai-settings')}>
            <span className="sq-ic">
              <AiIcon />
            </span>
            <span className="sq-lb">AI</span>
          </button>
          <button type="button" className="sq-tile" data-go="open-backup-btn" onClick={openSheet('backup')}>
            <span className="sq-ic">
              <BackupIcon />
            </span>
            <span className="sq-lb">Backup</span>
          </button>
        </div>

        <div className="set-group" id="set-account">
          <div className="set-label">Account</div>
          <div className="set-row">
            <span className="set-name" id="acc-email">
              {accountName(me && me.email)}
            </span>
            <span className="set-val" id="acc-sync">
              {sync}
            </span>
          </div>
          <button className="set-row set-link" id="set-update-row" type="button" onClick={update}>
            <span className="set-name">Update app</span>
            <span className="set-val" id="app-build" onClick={tapVersion}>
              {build}
            </span>
          </button>
          <button
            className="set-row set-link"
            id="set-admin-row"
            hidden={!(me && me.admin)}
            onClick={closeThenOpen('set-admin-row', 'admin')}
          >
            <span className="set-name">Admin</span>
            <span className="set-val" id="adm-badge">
              {admBadge}
            </span>
          </button>
          <button className="set-row set-link" id="set-signout-row" onClick={signOut}>
            <span className="set-name">Sign out</span>
            <span className="set-val" id="so-val" data-arm={so === SIGNOUT.arm ? '1' : ''}>
              {so}
            </span>
          </button>
        </div>

        <div className="set-group">
          <div className="set-label">Profile</div>
          <label className="set-row">
            <span className="set-name">Your name</span>
            <input
              id="set-name"
              className="set-input"
              type="text"
              maxLength={24}
              autoComplete="off"
              placeholder="Optional"
              defaultValue={settings.name || ''}
              onInput={(e) => save({ ...store.settings, name: cleanName(e.currentTarget.value) })}
            />
          </label>
          <div className="set-row">
            <span className="set-name">Daily water goal</span>
            <span className="stepper">
              <button
                type="button"
                id="set-water-minus"
                aria-label="Less water"
                onClick={() => save({ ...store.settings, waterTarget: stepWater(store.waterTarget, -1) })}
              >
                -
              </button>
              <output id="set-water-val">{s.waterTarget}</output>
              <button
                type="button"
                id="set-water-plus"
                aria-label="More water"
                onClick={() => save({ ...store.settings, waterTarget: stepWater(store.waterTarget, 1) })}
              >
                +
              </button>
            </span>
          </div>
          <p className="set-note">Goal in ml. Changes by 250 each tap.</p>
          <div
            id="wp2-set"
            className="wp2-set"
            onChange={(e) => {
              const t = e.target as HTMLInputElement;
              if (t.id === 'wp2-sw') {
                save({ ...store.settings, wp2: { ...(store.settings.wp2 || {}), on: t.checked } });
                return;
              }
              if (t.type !== 'time') return;
              save(applyWp2Time(store.settings, t.id, t.value));
            }}
          >
            <div className="set-row">
              <span className="set-name">Dynamic water plan</span>
              <label className="switch">
                <input
                  type="checkbox"
                  id="wp2-sw"
                  aria-label="Dynamic water plan"
                  checked={wp2On(settings)}
                  disabled={!wpOk}
                  onChange={() => {}}
                />
                <span></span>
              </label>
            </div>
            <p className="set-note">{wp2SetNote(wpOk, WP2C.MAX_PER_HOUR, WP2C.STOP_BEFORE_BED)}</p>
            <TimeRow id="wp2-wake" label="Wake time" val={pr.wake || ''} />
            <TimeRow id="wp2-bed" label="Sleep time" val={pr.bed || ''} />
            <TimeRow id="wp2-breakfast" label="Breakfast" val={mt.breakfast || '08:30'} />
            <TimeRow id="wp2-lunch" label="Lunch" val={mt.lunch || '13:00'} />
            <TimeRow id="wp2-dinner" label="Dinner" val={mt.dinner || '20:30'} />
          </div>
          <button
            className="set-row set-link"
            id="set-bottle-row"
            type="button"
            onClick={closeThenOpen('set-bottle-row', 'bottle', 'size')}
          >
            <span className="set-name">My water bottle</span>
            <span className="set-val" id="set-bottle-val">
              {bottleRowText(bottleSize(settings))}
            </span>
          </button>
          <p className="set-note">
            Tell the app your bottle size. Drink the whole bottle, tap Finished, and the water is spread across the time
            you took.
          </p>
          <button
            className="set-row set-link"
            id="set-wsz-row"
            type="button"
            onClick={closeThenOpen('set-wsz-row', 'water-sizes')}
          >
            <span className="set-name">Water sizes</span>
            <span className="set-val" id="set-wsz-val">
              {waterSizesLabel(settings)}
            </span>
          </button>
          <p className="set-note">
            Used when you type or tell the AI &quot;1 glass&quot;, &quot;2 cups&quot; or &quot;1 katori&quot;. The entry
            is saved in ml, so old totals never change. &quot;Bottle&quot; uses My water bottle.
          </p>
        </div>

        <div className="set-group">
          <div className="set-label">App</div>
          <button
            className="set-row set-link"
            id="set-plan-row"
            onClick={closeThenOpen('set-plan-row', 'onboarding', 'redo')}
          >
            <span className="set-name">My plan</span>
            <span className="set-val">Redo questions</span>
          </button>
          <button
            className="set-row set-link"
            id="set-mem-row"
            type="button"
            onClick={closeThenOpen('set-mem-row', 'memory')}
          >
            <span className="set-name">What the AI remembers</span>
            <span className="set-val" id="set-mem-val">
              {memRowText(mem)}
            </span>
          </button>
          <button className="set-row set-link" id="set-cats-row" onClick={closeThenOpen('set-cats-row', 'categories')}>
            <span className="set-name">Categories</span>
            <span className="set-val" id="set-cats-val">
              {catsRowText(nCustom)}
            </span>
          </button>
          <button className="set-row set-link" id="set-theme-row" onClick={openSheet('theme')}>
            <span className="set-name">Theme</span>
            <span className="set-val" id="set-theme-val">
              {themeLabel(storedTheme(lsGet(KEYS.theme)))}
            </span>
          </button>
          <button
            className="set-row set-link"
            id="set-lock-row"
            type="button"
            onClick={closeThenOpen('set-lock-row', 'lock')}
          >
            <span className="set-name">Lock</span>
            <span className="set-val" id="set-lock-val">
              {onOff(!!lockCfg(lsGet(KEYS.lock)))}
            </span>
          </button>
          <button className="set-row set-link" id="set-wx-row" onClick={() => setWx(!wxOn())}>
            <span className="set-name">Weather sky</span>
            <span className="set-val">{wxLabel(wxOn(), readWx())}</span>
          </button>
          <button className="set-row set-link" id="set-rem-row" onClick={closeThenOpen('set-rem-row', 'reminders')}>
            <span className="set-name">Reminders</span>
            <span className="set-val">Water and your own</span>
          </button>
          <button
            className="set-row set-link"
            id="set-ai-row"
            onClick={() => {
              ui.open('ai-settings');
              cloud.refreshAccess(true);
            }}
          >
            <span className="set-name">AI helper</span>
            <span className="set-val" id="set-ai-val">
              {onOff(cloud.aiOn())}
            </span>
          </button>
          <button className="set-row set-link" id="set-fb-row" onClick={closeThenOpen('set-fb-row', 'feedback')}>
            <span className="set-name">Send feedback</span>
            <span className="set-val">Tell me what to fix</span>
          </button>
          <button
            className="set-row set-link"
            id="set-ts-row"
            type="button"
            onClick={() => {
              lsSet(KEYS.textSize, nextTextSize(lsGet(KEYS.textSize)));
              reapplyBody();
              bump();
            }}
          >
            <span className="set-name">Text size</span>
            <span className="set-val" id="set-ts-val">
              {textSizeLabel(lsGet(KEYS.textSize))}
            </span>
          </button>
          <button
            className="set-row set-link"
            id="set-hap-row"
            type="button"
            onClick={() => {
              const v = toggleHaptics(lsGet(KEYS.haptics));
              lsSet(KEYS.haptics, v);
              bump();
              if (v !== 'off') buzz(HAPTICS_ON_BUZZ);
            }}
          >
            <span className="set-name">Vibration</span>
            <span className="set-val" id="set-hap-val">
              {hapticsLabel(lsGet(KEYS.haptics))}
            </span>
          </button>
          <button className="set-row set-link" id="set-tilt-row" type="button" onClick={tiltTap}>
            <span className="set-name">Tilt test</span>
            <span className="set-val" id="set-tilt-val">
              {tilt}
            </span>
          </button>
          <button
            className="set-row set-link"
            id="set-snd-row"
            type="button"
            onClick={() => {
              lsSet(KEYS.sound, soundOn(lsGet(KEYS.sound)) ? 'off' : 'on');
              bump();
              playPlop();
            }}
          >
            <span className="set-name">Water sound</span>
            <span className="set-val" id="set-snd-val">
              {onOff(soundOn(lsGet(KEYS.sound)))}
            </span>
          </button>
        </div>

        {/* Data (Home restyle, old PR #15): backup moved here from App, and the copy buttons' switch (off by default) */}
        <div className="set-group">
          <div className="set-label">Data</div>
          <button className="set-row set-link" id="set-backup-row" onClick={openSheet('backup')}>
            <span className="set-name">Backup and restore</span>
            <span className="set-val">Export / import</span>
          </button>
          <div className="set-row">
            <span className="set-name">Show copy buttons</span>
            <label className="switch">
              <input
                type="checkbox"
                id="set-copy-sw"
                checked={copyButtonOn(lsGet(KEYS.copyBtn))}
                onChange={(e) => {
                  lsSet(KEYS.copyBtn, e.currentTarget.checked ? 'on' : 'off');
                  drawCopyClass();
                  bump();
                }}
              />
              <span></span>
            </label>
          </div>
          <p className="set-note">Adds Copy today and Last 3 days to Home.</p>
        </div>

        <div className="set-group">
          <div className="set-label">Share</div>
          <button
            className="set-row set-link"
            id="set-lb-row"
            type="button"
            onClick={closeThenOpen('set-lb-row', 'friends')}
          >
            <span className="set-name">Leaderboard</span>
            <span className="set-val">Compete with friends</span>
          </button>
          <button className="set-row set-link" id="set-share-row" type="button" onClick={sharePicture}>
            <span className="set-name">Share today as a picture</span>
            <span className="set-val">Your day and streak</span>
          </button>
          <button className="set-row set-link" id="set-invite-row" type="button" onClick={invite}>
            <span className="set-name">Invite a friend</span>
            <span className="set-val">Send the app link</span>
          </button>
        </div>
      </div>
    </div>
  );
}
