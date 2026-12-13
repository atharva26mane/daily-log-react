import { adminBadge } from '../../lib/admin/badge';
// Settings tab: the old "#settings-modal" shown as a full page (".as-page"), same rows, ids and words.
// Ports the static markup (old index.html ~2192-2248) and the row handlers spread over the page:
// settings block (~5893-5918), account (~6386-6455), weather row (~7346-7352), Update app (~7362-7372),
// polish block (vibration, copy, text size, invite, share picture ~7472-7550), water sound (~9917),
// tilt test (~10131), wp2 box (~11481-11499) and the openers of other sheets.
import { useEffect, useReducer, useRef, useState, useSyncExternalStore, type MouseEvent as RMouseEvent } from 'react';
import { cloud } from '../../app/cloud';
import { ui, useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import {
  haptic,
  PageHeader,
  SearchField,
  SettingsGroup,
  SettingsRow,
  Switch,
  Tile,
  TileGrid,
  type IconName,
} from '../../components/kit';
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
  stepWater,
  soundOn,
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
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { getTodayKey } from '../../lib/time/day';
import { waterSizesLabel } from '../../lib/water/quick';
import { bottleSize } from '../../lib/water/bottle';
import { C as WP2C } from '../../lib/waterPlan/v2/engine';
import { wakeBedOk, wp2On } from '../../lib/waterPlan/v2/ui';
import { buzz, drawCopyClass, readWx, reapplyBody, setWx, wxOn } from './effects';
import { FormRow, GoalStepper, Note } from '../../components/kit';
import { makeCard } from './shareCanvas';
import { playPlop } from './sound';
import { alertsSummary } from '../../lib/reminders/alerts';
import { cafCutoff } from '../../lib/track/caffeine';
import { habits } from '../../lib/track/habits';
import { meds } from '../../lib/track/meds';
import { setSettings, setPref } from '../../app/actions';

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
  setSettings(next);
};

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
  const [query, setQuery] = useState('');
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
    haptic('tap');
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

  // The search box filters rows by their words; a group with no row left hides, and so do the tiles.
  const q = query.trim().toLowerCase();
  const has = (...words: string[]) => !q || words.join(' ').toLowerCase().includes(q);
  const isAdmin = !!(me && me.admin);
  const wxText = wxLabel(wxOn(), readWx());
  const sizeText = textSizeLabel(lsGet(KEYS.textSize));
  const hapText = hapticsLabel(lsGet(KEYS.haptics));
  const sndOn = soundOn(lsGet(KEYS.sound));
  const timeRow = (id: string, icon: IconName, label: string, val: string) => (
    <FormRow key={id} icon={icon} label={label} tap>
      <input type="time" id={id} className="ds-input r4-time" defaultValue={val} key={id + val} aria-label={label} />
    </FormRow>
  );

  const showAccount =
    has('account email sync') ||
    has('update app version build') ||
    (isAdmin && has('admin')) ||
    has('sign out log out');
  const showWater =
    has('daily water goal ml') ||
    has('dynamic water plan wake sleep breakfast lunch dinner meals') ||
    has('my water bottle size') ||
    has('water sizes glass cup katori');
  const showProfile = has('your name profile');
  const appRows = [
    has('my plan redo questions'),
    has('what the ai remembers memory'),
    has('categories hide rename'),
    has('theme forest volcano himalaya colour'),
    has('lock pin'),
    has('weather sky'),
    has('reminders alerts water'),
    has('ai helper'),
    has('send feedback'),
    has('alerts call-like full screen lock screen'),
  ];
  const phoneRows = [has('text size'), has('vibration haptics'), has('tilt test'), has('water sound plop')];
  const dataRows = [has('backup and restore export import'), has('show copy buttons home')];
  const shareRows = [
    has('leaderboard friends compete'),
    has('share today as a picture streak'),
    has('invite a friend app link'),
  ];
  const tiles = has('insights friends updates theme ai backup');
  const any =
    showAccount ||
    showWater ||
    showProfile ||
    [...appRows, ...phoneRows, ...dataRows, ...shareRows].some(Boolean) ||
    tiles;

  return (
    <div id="settings-modal" className="overlay as-page open r4-page ds-body">
      <main className="r4-scroll" aria-label="Settings" ref={sheetRef}>
        <PageHeader title="Settings" className="r4-title" />
        <SearchField
          label="Search settings"
          placeholder="Search settings"
          value={query}
          onChange={setQuery}
          className="r4-search"
        />

        {!q && (
          <div id="set-quick">
            <TileGrid cols={3} className="r4-tiles">
              <Tile
                className="sq-tile"
                icon="chart"
                color="var(--cat-mood)"
                label="Insights"
                data-go="open-insights-btn"
                onClick={openSheet('insights')}
              />
              <Tile
                className="sq-tile"
                icon="user"
                color="var(--cat-move)"
                label="Friends"
                data-go="open-lb-btn"
                onClick={openSheet('friends')}
              />
              <Tile
                className="sq-tile"
                icon="bell"
                color="var(--cat-meds)"
                label="Updates"
                data-go="open-bell-btn"
                onClick={openSheet('snippets', 'updates')}
              />
              <Tile
                className="sq-tile"
                icon="palette"
                color="var(--cat-sleep)"
                label="Theme"
                data-go="open-theme-btn"
                onClick={openSheet('theme')}
              />
              <Tile
                className="sq-tile"
                icon="ai"
                color="var(--accent)"
                label="AI"
                data-go="open-ai-btn"
                onClick={openSheet('ai-settings')}
              />
              <Tile
                className="sq-tile"
                icon="download"
                color="var(--cat-body)"
                label="Backup"
                data-go="open-backup-btn"
                onClick={openSheet('backup')}
              />
            </TileGrid>
          </div>
        )}

        {showAccount && (
          <SettingsGroup title="Account" className="r4-group">
            {has('account email sync') && (
              <FormRow
                icon="user"
                color="var(--cat-mood)"
                label={<span id="acc-email">{accountName(me && me.email)}</span>}
              >
                <span className="r4-val" id="acc-sync">
                  {sync}
                </span>
              </FormRow>
            )}
            {has('update app version build') && (
              <SettingsRow
                id="set-update-row"
                icon="download"
                color="var(--cat-body)"
                label="Update app"
                value={
                  <span id="app-build" onClick={tapVersion}>
                    {build}
                  </span>
                }
                onClick={update}
              />
            )}
            {isAdmin && has('admin') && (
              <SettingsRow
                id="set-admin-row"
                icon="star"
                color="var(--cat-meds)"
                label="Admin"
                value={<span id="adm-badge">{admBadge}</span>}
                onClick={closeThenOpen('set-admin-row', 'admin')}
              />
            )}
            {has('sign out log out') && (
              <SettingsRow
                id="set-signout-row"
                icon="user"
                label="Sign out"
                danger={so !== SIGNOUT.idle}
                chevron={false}
                value={
                  <span id="so-val" data-arm={so === SIGNOUT.arm ? '1' : ''}>
                    {so}
                  </span>
                }
                onClick={signOut}
              />
            )}
          </SettingsGroup>
        )}

        {showProfile && (
          <SettingsGroup title="Profile" className="r4-group">
            <FormRow icon="user" color="var(--cat-mood)" label="Your name" tap>
              <input
                id="set-name"
                className="ds-input r4-input"
                type="text"
                maxLength={24}
                autoComplete="off"
                placeholder="Optional"
                aria-label="Your name"
                defaultValue={settings.name || ''}
                onInput={(e) => save({ ...store.settings, name: cleanName(e.currentTarget.value) })}
              />
            </FormRow>
          </SettingsGroup>
        )}

        {showWater && (
          <SettingsGroup title="Water" className="r4-group">
            {has('daily water goal ml') && (
              <>
                <FormRow icon="drop" color="var(--cat-water)" label="Daily water goal">
                  <GoalStepper
                    value={s.waterTarget}
                    unit="ml"
                    lessLabel="Less water"
                    moreLabel="More water"
                    ids={{ minus: 'set-water-minus', plus: 'set-water-plus', value: 'set-water-val' }}
                    onStep={(dir) => save({ ...store.settings, waterTarget: stepWater(store.waterTarget, dir) })}
                  />
                </FormRow>
                <Note>Goal in ml. Changes by 250 each tap.</Note>
              </>
            )}
            {has('dynamic water plan wake sleep breakfast lunch dinner meals') && (
              <div
                id="wp2-set"
                onChange={(e) => {
                  const t = e.target as HTMLInputElement;
                  if (t.type !== 'time') return;
                  save(applyWp2Time(store.settings, t.id, t.value));
                }}
              >
                <FormRow icon="lightning" color="var(--cat-water)" label="Dynamic water plan" tap>
                  <Switch
                    as="span"
                    id="wp2-sw"
                    label="Dynamic water plan"
                    checked={wp2On(settings)}
                    disabled={!wpOk}
                    onChange={(on) => save({ ...store.settings, wp2: { ...(store.settings.wp2 || {}), on } })}
                  />
                </FormRow>
                <Note>{wp2SetNote(wpOk, WP2C.MAX_PER_HOUR, WP2C.STOP_BEFORE_BED)}</Note>
                {timeRow('wp2-wake', 'sun', 'Wake time', pr.wake || '')}
                {timeRow('wp2-bed', 'moon', 'Sleep time', pr.bed || '')}
                {timeRow('wp2-breakfast', 'coffee', 'Breakfast', mt.breakfast || '08:30')}
                {timeRow('wp2-lunch', 'food', 'Lunch', mt.lunch || '13:00')}
                {timeRow('wp2-dinner', 'bowl', 'Dinner', mt.dinner || '20:30')}
              </div>
            )}
            {has('my water bottle size') && (
              <>
                <SettingsRow
                  id="set-bottle-row"
                  icon="drop"
                  color="var(--cat-water)"
                  label="My water bottle"
                  value={<span id="set-bottle-val">{bottleRowText(bottleSize(settings))}</span>}
                  onClick={closeThenOpen('set-bottle-row', 'bottle', 'size')}
                />
                <Note>
                  Tell the app your bottle size. Drink the whole bottle, tap Finished, and the water is spread across
                  the time you took.
                </Note>
              </>
            )}
            {has('water sizes glass cup katori') && (
              <>
                <SettingsRow
                  id="set-wsz-row"
                  icon="bowl"
                  color="var(--cat-water)"
                  label="Water sizes"
                  value={<span id="set-wsz-val">{waterSizesLabel(settings)}</span>}
                  onClick={closeThenOpen('set-wsz-row', 'water-sizes')}
                />
                <Note>
                  Used when you type or tell the AI &quot;1 glass&quot;, &quot;2 cups&quot; or &quot;1 katori&quot;. The
                  entry is saved in ml, so old totals never change. &quot;Bottle&quot; uses My water bottle.
                </Note>
              </>
            )}
          </SettingsGroup>
        )}

        {has('tracking medicines habits caffeine cutoff coffee chai tea') && (
          <SettingsGroup title="Tracking" className="r4-group">
            <SettingsRow
              id="set-meds-row"
              icon="pill"
              color="var(--cat-meds)"
              label="Medicines"
              value={<span id="set-meds-val">{meds(settings).length || 'None'}</span>}
              onClick={closeThenOpen('set-meds-row', 'meds')}
            />
            <SettingsRow
              id="set-habits-row"
              icon="star"
              color="var(--accent)"
              label="Habits"
              value={<span id="set-habits-val">{habits(settings).length || 'None'}</span>}
              onClick={closeThenOpen('set-habits-row', 'habits')}
            />
            <div
              onChange={(e) => {
                const t = e.target as HTMLInputElement;
                if (t.id !== 'set-caf-cut' || !/^\d{2}:\d{2}$/.test(t.value)) return;
                save({ ...store.settings, caffeine: { ...(store.settings.caffeine || {}), cutoff: t.value } });
              }}
            >
              {timeRow('set-caf-cut', 'coffee', 'Caffeine cutoff', cafCutoff(settings))}
            </div>
            <Note>After this time, a chai, coffee, tea or cola gets a gentle note about sleep.</Note>
          </SettingsGroup>
        )}

        {appRows.some(Boolean) && (
          <SettingsGroup title="App" className="r4-group">
            {appRows[0] && (
              <SettingsRow
                id="set-plan-row"
                icon="target"
                color="var(--cat-move)"
                label="My plan"
                value="Redo questions"
                onClick={closeThenOpen('set-plan-row', 'onboarding', 'redo')}
              />
            )}
            {appRows[1] && (
              <SettingsRow
                id="set-mem-row"
                icon="sparkle"
                color="var(--accent)"
                label="What the AI remembers"
                value={<span id="set-mem-val">{memRowText(mem)}</span>}
                onClick={closeThenOpen('set-mem-row', 'memory')}
              />
            )}
            {appRows[2] && (
              <SettingsRow
                id="set-cats-row"
                icon="list"
                color="var(--cat-food)"
                label="Categories"
                value={<span id="set-cats-val">{catsRowText(nCustom)}</span>}
                onClick={closeThenOpen('set-cats-row', 'categories')}
              />
            )}
            {appRows[3] && (
              <SettingsRow
                id="set-theme-row"
                icon="palette"
                color="var(--cat-sleep)"
                label="Theme"
                value={<span id="set-theme-val">{themeLabel(storedTheme(lsGet(KEYS.theme)))}</span>}
                onClick={openSheet('theme')}
              />
            )}
            {appRows[4] && (
              <SettingsRow
                id="set-lock-row"
                icon="lock"
                color="var(--cat-body)"
                label="Lock"
                value={<span id="set-lock-val">{onOff(!!lockCfg(lsGet(KEYS.lock)))}</span>}
                onClick={closeThenOpen('set-lock-row', 'lock')}
              />
            )}
            {appRows[5] && (
              <SettingsRow
                id="set-wx-row"
                icon="cloud"
                color="var(--cat-water)"
                label="Weather sky"
                value={wxText}
                chevron={false}
                onClick={() => setWx(!wxOn())}
              />
            )}
            {appRows[6] && (
              <SettingsRow
                id="set-rem-row"
                icon="bell"
                color="var(--cat-meds)"
                label="Reminders"
                value="Water and your own"
                onClick={closeThenOpen('set-rem-row', 'reminders')}
              />
            )}
            {appRows[9] && (
              <SettingsRow
                id="set-alerts-row"
                icon="bell"
                color="var(--cat-meds)"
                label="Alerts"
                value={<span id="set-alerts-val">{alertsSummary(settings)}</span>}
                onClick={closeThenOpen('set-alerts-row', 'alerts')}
              />
            )}
            {appRows[7] && (
              <SettingsRow
                id="set-ai-row"
                icon="ai"
                label="AI helper"
                value={<span id="set-ai-val">{onOff(cloud.aiOn())}</span>}
                onClick={() => {
                  ui.open('ai-settings');
                  cloud.refreshAccess(true);
                }}
              />
            )}
            {appRows[8] && (
              <SettingsRow
                id="set-fb-row"
                icon="note"
                color="var(--cat-mood)"
                label="Send feedback"
                value="Tell me what to fix"
                onClick={closeThenOpen('set-fb-row', 'feedback')}
              />
            )}
          </SettingsGroup>
        )}

        {phoneRows.some(Boolean) && (
          <SettingsGroup title="This phone" className="r4-group">
            {phoneRows[0] && (
              <SettingsRow
                id="set-ts-row"
                icon="edit"
                color="var(--cat-body)"
                label="Text size"
                value={<span id="set-ts-val">{sizeText}</span>}
                chevron={false}
                onClick={() => {
                  setPref(KEYS.textSize, nextTextSize(lsGet(KEYS.textSize)));
                  reapplyBody();
                  bump();
                }}
              />
            )}
            {phoneRows[1] && (
              <SettingsRow
                id="set-hap-row"
                icon="vibrate"
                color="var(--cat-move)"
                label="Vibration"
                value={<span id="set-hap-val">{hapText}</span>}
                chevron={false}
                onClick={() => {
                  const v = toggleHaptics(lsGet(KEYS.haptics));
                  setPref(KEYS.haptics, v);
                  bump();
                  if (v !== 'off') buzz(HAPTICS_ON_BUZZ);
                }}
              />
            )}
            {phoneRows[2] && (
              <SettingsRow
                id="set-tilt-row"
                icon="timer"
                color="var(--cat-sleep)"
                label="Tilt test"
                sub={<span id="set-tilt-val">{tilt}</span>}
                chevron={false}
                onClick={tiltTap}
              />
            )}
            {phoneRows[3] && (
              <SettingsRow
                id="set-snd-row"
                icon="speaker"
                color="var(--cat-water)"
                label="Water sound"
                value={<span id="set-snd-val">{onOff(sndOn)}</span>}
                chevron={false}
                onClick={() => {
                  setPref(KEYS.sound, sndOn ? 'off' : 'on');
                  bump();
                  playPlop();
                }}
              />
            )}
          </SettingsGroup>
        )}

        {/* Data (Home restyle, old PR #15): backup moved here from App, and the copy buttons' switch (off by default) */}
        {dataRows.some(Boolean) && (
          <SettingsGroup title="Data" className="r4-group">
            {dataRows[0] && (
              <SettingsRow
                id="set-backup-row"
                icon="download"
                color="var(--cat-body)"
                label="Backup and restore"
                value="Export / import"
                onClick={openSheet('backup')}
              />
            )}
            {dataRows[1] && (
              <>
                <FormRow icon="copy" color="var(--cat-food)" label="Show copy buttons" tap>
                  <Switch
                    as="span"
                    id="set-copy-sw"
                    label="Show copy buttons"
                    checked={copyButtonOn(lsGet(KEYS.copyBtn))}
                    onChange={(on) => {
                      setPref(KEYS.copyBtn, on ? 'on' : 'off');
                      drawCopyClass();
                      bump();
                    }}
                  />
                </FormRow>
                <Note>Adds Copy today and Last 3 days to Home.</Note>
              </>
            )}
          </SettingsGroup>
        )}

        {shareRows.some(Boolean) && (
          <SettingsGroup title="Share" className="r4-group">
            {shareRows[0] && (
              <SettingsRow
                id="set-lb-row"
                icon="star"
                color="var(--cat-meds)"
                label="Leaderboard"
                value="Compete with friends"
                onClick={closeThenOpen('set-lb-row', 'friends')}
              />
            )}
            {shareRows[1] && (
              <SettingsRow
                id="set-share-row"
                icon="share"
                color="var(--cat-move)"
                label="Share today as a picture"
                sub="Your day and streak"
                chevron={false}
                onClick={sharePicture}
              />
            )}
            {shareRows[2] && (
              <SettingsRow
                id="set-invite-row"
                icon="heart"
                color="var(--cat-mood)"
                label="Invite a friend"
                sub="Send the app link"
                chevron={false}
                onClick={invite}
              />
            )}
          </SettingsGroup>
        )}

        {!any && <p className="r4-empty">Nothing matches &quot;{query.trim()}&quot;.</p>}
      </main>
    </div>
  );
}
