import { adminBadge } from '../../lib/admin/badge';
// Settings tab: the old "#settings-modal" shown as a full page (".as-page"), same rows, ids and words.
// Ports the static markup (old index.html ~2192-2248) and the row handlers spread over the page:
// settings block (~5893-5918), account (~6386-6455), weather row (~7346-7352), Update app (~7362-7372),
// polish block (vibration, copy, text size, invite, share picture ~7472-7550), water sound (~9917),
// tilt test (~10131), wp2 box (~11481-11499) and the openers of other sheets.
import {
  Fragment,
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent as RMouseEvent,
  type ReactNode,
} from 'react';
import { cloud } from '../../app/cloud';
import { readLook } from '../../app/body';
import { ui, useUi } from '../../app/ui';
import { useStore } from '../../app/useStore';
import {
  haptic,
  Icon,
  IconButton,
  PageHeader,
  SearchField,
  SettingsGroup,
  SettingsRow,
  showToast,
  Switch,
  type IconName,
} from '../../components/kit';
import { isNative } from '../../lib/native/platform';
import { applyUpdate, BUILD_ID, checkForUpdate, UPDATE_ACTIVITY } from '../../lib/native/updates';
import { showActivity, useActivities } from '../../lib/activity';
import { lockCfg } from '../../lib/lock/lock';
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
  SIGNOUT_UNSENT,
  stepWater,
  soundOn,
  textSizeLabel,
  toggleHaptics,
  UPDATING,
  updateUrl,
  wp2SetNote,
  wxLabel,
} from '../../lib/settings/settings';
import { DESIGN_WORDS } from '../../lib/settings/look';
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
import { playPlop } from './sound';
import { alertsSummary } from '../../lib/reminders/alerts';
import { cafCutoff } from '../../lib/track/caffeine';
import { habits } from '../../lib/track/habits';
import { meds } from '../../lib/track/meds';
import { setSettings, setPref } from '../../app/actions';

import { WorldBand } from '../worlds/band';
import { DesignRow } from './DesignRow';
import { AppearanceRow } from './AppearanceRow';
import { StateView } from '../states/StateView';

export { SettingsSheets } from './sheets';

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

/** A row that opens and closes the rows under it (Advanced, and the times of the water plan). */
function OpenRow({
  id,
  icon,
  color,
  label,
  value,
  open,
  onToggle,
}: {
  id: string;
  icon: IconName;
  color: string;
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      id={id}
      className={'ds-set-row set-open-row' + (open ? ' is-open' : '')}
      style={{ '--row-c': color } as CSSProperties}
      aria-expanded={open}
      onClick={() => {
        haptic('tap');
        onToggle();
      }}
    >
      <span className="ds-set-ic">
        <Icon name={icon} />
      </span>
      <span className="ds-set-label">{label}</span>
      <span className="ds-set-val">{value}</span>
      <span className="set-open-chev" aria-hidden="true">
        <Icon name="caret-down" />
      </span>
    </button>
  );
}

/** A long email breaks after "@" or before a dot first, and in the middle of a word only when nothing else fits. */
function Email({ text }: { text: string }) {
  return (
    <>
      {text.split(/(?<=@)|(?=\.)/).map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {p}
        </Fragment>
      ))}
    </>
  );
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
  const [advOpen, setAdvOpen] = useState(false);
  const [timesOpen, setTimesOpen] = useState(false);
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
  const worlds = readLook() === 'worlds';

  const signingOut = useRef(false);
  const signOut = async () => {
    if (signingOut.current) return;
    if (so !== SIGNOUT.arm) {
      setSo(SIGNOUT.arm);
      soTimer.current = setTimeout(() => setSo(SIGNOUT.idle), SIGNOUT.armMs);
      return;
    }
    clearTimeout(soTimer.current);
    setSo(SIGNOUT.busy);
    signingOut.current = true;
    try {
      // 'unsent': nothing was wiped, because some entries have not reached the account yet
      if ((await cloud.signOut()) !== 'unsent') return;
      if (confirm(SIGNOUT_UNSENT)) {
        await cloud.signOut({ force: true });
        return;
      }
    } catch {
      showToast('Could not sign out. Try again.');
    }
    signingOut.current = false;
    setSo(SIGNOUT.idle);
  };

  /** Phone app: ask for a newer version of the app's own files. */
  const [appBusy, setAppBusy] = useState('');
  const down = useActivities().find((a) => a.id === UPDATE_ACTIVITY);
  const appState = down ? 'Downloading' + (down.percent === null ? '...' : ' ' + down.percent + '%') : appBusy;
  const updating = useRef(false);
  /** The person asked to update: look, download and switch to it, without a second tap. */
  const checkApp = async () => {
    showActivity(UPDATE_ACTIVITY);
    if (updating.current) return;
    updating.current = true;
    setAppBusy('Checking...');
    const r = await checkForUpdate();
    if (r === 'ready') {
      setAppBusy('Installing...');
      if (!(await applyUpdate())) showToast('Could not install the update. Tap Update app again.');
    } else
      showToast(
        r === 'none'
          ? 'You have the latest version'
          : r === 'broken'
            ? 'The newest version did not start on this phone. The next one will be offered.'
            : r === 'publishing'
              ? 'A new version is being published right now. Try again in a minute.'
              : r === 'download'
                ? 'Found a new version but could not download it. Check the internet and tap Update app again.'
                : 'Could not check right now. Check the internet and try again.',
      );
    updating.current = false;
    setAppBusy('');
  };

  const update = async () => {
    if (isNative()) return checkApp();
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
  const shoreOn = lsGet(KEYS.shoreAnim) !== 'off';
  const timeRow = (id: string, icon: IconName, label: string, val: string) => (
    <FormRow key={id} icon={icon} label={label} tap>
      <input type="time" id={id} className="ds-input r4-time" defaultValue={val} key={id + val} aria-label={label} />
    </FormRow>
  );

  const all = !q;
  const timeWords = 'wake sleep bed breakfast lunch dinner meal times dynamic water plan';

  const rows = {
    email: has('account email sync') && (
      <FormRow
        key="email"
        className="set-email"
        icon="user"
        color="var(--cat-mood)"
        label={
          <span id="acc-email">
            {worlds ? <Email text={accountName(me && me.email)} /> : accountName(me && me.email)}
          </span>
        }
      >
        <span className="r4-val" id="acc-sync">
          {sync}
        </span>
      </FormRow>
    ),
    admin: isAdmin && has('admin') && (
      <SettingsRow
        key="admin"
        id="set-admin-row"
        icon="star"
        color="var(--cat-meds)"
        label="Admin"
        value={<span id="adm-badge">{admBadge}</span>}
        onClick={closeThenOpen('set-admin-row', 'admin')}
      />
    ),
    lock: has('lock pin') && (
      <SettingsRow
        key="lock"
        id="set-lock-row"
        icon="lock"
        color="var(--cat-body)"
        label="Lock"
        value={<span id="set-lock-val">{onOff(!!lockCfg(lsGet(KEYS.lock)))}</span>}
        onClick={closeThenOpen('set-lock-row', 'lock')}
      />
    ),
    signout: has('sign out log out') && (
      <SettingsRow
        key="signout"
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
    ),
    name: has('your name profile') && (
      <FormRow key="name" icon="user" color="var(--cat-mood)" label="Your name" tap>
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
    ),
    plan: has('my plan redo questions goals profile') && (
      <SettingsRow
        key="plan"
        id="set-plan-row"
        icon="target"
        color="var(--cat-move)"
        label="My plan"
        value="Redo questions"
        onClick={closeThenOpen('set-plan-row', 'onboarding', 'redo')}
      />
    ),
    goal: has('daily water goal ml') && (
      <FormRow key="goal" icon="drop" color="var(--cat-water)" label="Daily water goal" sub="Changes by 250 ml a tap">
        <GoalStepper
          value={s.waterTarget}
          unit="ml"
          lessLabel="Less water"
          moreLabel="More water"
          ids={{ minus: 'set-water-minus', plus: 'set-water-plus', value: 'set-water-val' }}
          onStep={(dir) => save({ ...store.settings, waterTarget: stepWater(store.waterTarget, dir) })}
        />
      </FormRow>
    ),
    wp2: has(timeWords) && (
      <div
        key="wp2"
        id="wp2-set"
        onChange={(e) => {
          const t = e.target as HTMLInputElement;
          if (t.type !== 'time') return;
          save(applyWp2Time(store.settings, t.id, t.value));
          showToast('Saved');
        }}
      >
        <OpenRow
          id="set-times-row"
          icon="lightning"
          color="var(--cat-water)"
          label="Dynamic water plan"
          value={onOff(wp2On(settings))}
          open={!!q || timesOpen}
          onToggle={() => setTimesOpen(!timesOpen)}
        />
        {(!!q || timesOpen) && (
          <div className="set-fold" id="set-times">
            <FormRow icon="lightning" color="var(--cat-water)" label="Use the dynamic plan" tap>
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
      </div>
    ),
    bottle: has('my water bottle size finished') && (
      <SettingsRow
        key="bottle"
        id="set-bottle-row"
        icon="drop"
        color="var(--cat-water)"
        label="My water bottle"
        value={<span id="set-bottle-val">{bottleRowText(bottleSize(settings))}</span>}
        onClick={closeThenOpen('set-bottle-row', 'bottle', 'size')}
      />
    ),
    sizes: has('water sizes glass cup katori') && (
      <SettingsRow
        key="sizes"
        id="set-wsz-row"
        icon="bowl"
        color="var(--cat-water)"
        label="Water sizes"
        value={<span id="set-wsz-val">{waterSizesLabel(settings)}</span>}
        onClick={closeThenOpen('set-wsz-row', 'water-sizes')}
      />
    ),
    alerts: has('alerts call-like full screen lock screen quiet') && (
      <SettingsRow
        key="alerts"
        id="set-alerts-row"
        icon="bell"
        color="var(--cat-meds)"
        label="Alerts"
        value={<span id="set-alerts-val">{alertsSummary(settings)}</span>}
        onClick={closeThenOpen('set-alerts-row', 'alerts')}
      />
    ),
    meds: has('tracking medicines') && (
      <SettingsRow
        key="meds"
        id="set-meds-row"
        icon="pill"
        color="var(--cat-meds)"
        label="Medicines"
        value={<span id="set-meds-val">{meds(settings).length || 'None'}</span>}
        onClick={closeThenOpen('set-meds-row', 'meds')}
      />
    ),
    habits: has('tracking habits') && (
      <SettingsRow
        key="habits"
        id="set-habits-row"
        icon="star"
        color="var(--accent)"
        label="Habits"
        value={<span id="set-habits-val">{habits(settings).length || 'None'}</span>}
        onClick={closeThenOpen('set-habits-row', 'habits')}
      />
    ),
    cats: has('categories hide rename tracking') && (
      <SettingsRow
        key="cats"
        id="set-cats-row"
        icon="list"
        color="var(--cat-food)"
        label="Categories"
        value={<span id="set-cats-val">{catsRowText(nCustom)}</span>}
        onClick={closeThenOpen('set-cats-row', 'categories')}
      />
    ),
    caf: has('tracking caffeine cutoff coffee chai tea cola') && (
      <div
        key="caf"
        onChange={(e) => {
          const t = e.target as HTMLInputElement;
          if (t.id !== 'set-caf-cut' || !/^\d{2}:\d{2}$/.test(t.value)) return;
          save({ ...store.settings, caffeine: { ...(store.settings.caffeine || {}), cutoff: t.value } });
          showToast('Saved');
        }}
      >
        <FormRow icon="coffee" color="var(--cat-food)" label="Caffeine cutoff" sub="A gentle note after this time" tap>
          <input
            type="time"
            id="set-caf-cut"
            className="ds-input r4-time"
            defaultValue={cafCutoff(settings)}
            key={'set-caf-cut' + cafCutoff(settings)}
            aria-label="Caffeine cutoff"
          />
        </FormRow>
      </div>
    ),
    ai: has('ai helper assistant chat') && (
      <SettingsRow
        key="ai"
        id="set-ai-row"
        icon="ai"
        label="AI helper"
        value={<span id="set-ai-val">{onOff(cloud.aiOn())}</span>}
        onClick={() => {
          ui.open('ai-settings');
          cloud.refreshAccess(true);
        }}
      />
    ),
    theme: has(
      'theme world forest shore volcano foundry himalaya stars rooftop ocean monsoon colour color dark light',
    ) && (
      <SettingsRow
        key="theme"
        id="set-theme-row"
        icon="palette"
        color="var(--cat-sleep)"
        label="Theme"
        value={<span id="set-theme-val">{themeLabel(storedTheme(lsGet(KEYS.theme)), readLook())}</span>}
        onClick={openSheet('theme')}
      />
    ),
    mode: has('appearance mode dark light phone device night colour color') && <AppearanceRow key="mode" />,
    design: has(DESIGN_WORDS) && <DesignRow key="design" />,
    size: has('text size font') && (
      <SettingsRow
        key="size"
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
    ),
    backup: has('backup and restore export import data') && (
      <SettingsRow
        key="backup"
        id="set-backup-row"
        icon="download"
        color="var(--cat-body)"
        label="Backup and restore"
        value="Export / import"
        onClick={openSheet('backup')}
      />
    ),
    update: has('update app version build about') && (
      <SettingsRow
        key="update"
        id="set-update-row"
        icon="download"
        color="var(--cat-body)"
        label="Update app"
        value={
          <span id="app-build" onClick={tapVersion}>
            {isNative() ? <span id="set-update-val">{appState || BUILD_ID}</span> : build}
          </span>
        }
        onClick={update}
      />
    ),
    fb: has('send feedback about') && (
      <SettingsRow
        key="fb"
        id="set-fb-row"
        icon="note"
        color="var(--cat-mood)"
        label="Send feedback"
        value="Tell me what to fix"
        onClick={closeThenOpen('set-fb-row', 'feedback')}
      />
    ),
  };
  const adv = {
    tilt: has('advanced tilt test') && (
      <SettingsRow
        key="tilt"
        id="set-tilt-row"
        icon="timer"
        color="var(--cat-sleep)"
        label="Tilt test"
        sub={<span id="set-tilt-val">{tilt}</span>}
        chevron={false}
        onClick={tiltTap}
      />
    ),
    snd: has('advanced water sound plop') && (
      <SettingsRow
        key="snd"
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
    ),
    shore: has('advanced shore animation sea waves crab home') && (
      <SettingsRow
        key="shore"
        id="set-shore-row"
        icon="drop"
        color="var(--cat-water)"
        label="Shore animation"
        sub={worlds ? 'The moving sea on Home in the previous design' : 'The moving sea on Home (Forest theme)'}
        value={<span id="set-shore-val">{onOff(shoreOn)}</span>}
        chevron={false}
        onClick={() => {
          setPref(KEYS.shoreAnim, shoreOn ? 'off' : 'on');
          bump();
        }}
      />
    ),
    wx: has('advanced weather sky') && (
      <SettingsRow
        key="wx"
        id="set-wx-row"
        icon="cloud"
        color="var(--cat-water)"
        label="Weather sky"
        value={wxText}
        chevron={false}
        onClick={() => setWx(!wxOn())}
      />
    ),
    mem: has('advanced what the ai remembers memory') && (
      <SettingsRow
        key="mem"
        id="set-mem-row"
        icon="sparkle"
        color="var(--accent)"
        label="What the AI remembers"
        value={<span id="set-mem-val">{memRowText(mem)}</span>}
        onClick={closeThenOpen('set-mem-row', 'memory')}
      />
    ),
    copy: has('advanced show copy buttons home') && (
      <FormRow
        key="copy"
        icon="copy"
        color="var(--cat-food)"
        label="Show copy buttons"
        sub="Copy today and Last 3 days on Home"
        tap
      >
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
    ),
    hap: has('advanced vibration haptics test') && (
      <SettingsRow
        key="hap"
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
    ),
  };
  const group = (id: string, title: string, items: ReactNode[]) => {
    const shown = items.filter(Boolean);
    return shown.length ? (
      <SettingsGroup title={title} className="r4-group" key={id}>
        {shown}
      </SettingsGroup>
    ) : null;
  };
  const advShown = Object.values(adv).filter(Boolean);
  const groups = [
    group('account', 'Account', [rows.email, rows.admin, rows.lock, rows.signout]),
    group('profile', 'Profile', [rows.name, rows.plan]),
    group('water', 'Water and meals', [rows.goal, rows.wp2, rows.bottle, rows.sizes]),
    group('rem', 'Reminders and alerts', [rows.alerts]),
    group('track', 'Tracking', [rows.meds, rows.habits, rows.cats, rows.caf, rows.ai]),
    group('look', 'Appearance', [rows.mode, rows.theme, rows.design, rows.size]),
    group('data', 'Data', [rows.backup]),
    group('about', 'About', [rows.update, rows.fb]),
  ];
  const any = groups.some(Boolean) || advShown.length > 0;

  return (
    <div id="settings-modal" className="overlay as-page open r4-page ds-body">
      <main className="r4-scroll" aria-label="Settings" ref={sheetRef}>
        <WorldBand
          screen="settings"
          title={
            <PageHeader
              title="Settings"
              className="r4-title"
              actions={
                <IconButton
                  id="set-back-more"
                  icon="x"
                  label="Close settings"
                  variant="plain"
                  onClick={() => ui.leaveSettings()}
                />
              }
            />
          }
        />
        <SearchField
          label="Search settings"
          placeholder="Search settings"
          value={query}
          onChange={setQuery}
          className="r4-search"
        />

        {groups}

        {/* Advanced: closed until tapped; a search opens it to show what matches */}
        {advShown.length > 0 && (
          <SettingsGroup title="Advanced" className="r4-group" key="adv">
            {all && (
              <OpenRow
                id="set-adv-row"
                icon="settings"
                color="var(--text-2)"
                label="Advanced"
                value={advShown.length + ' items'}
                open={advOpen}
                onToggle={() => setAdvOpen(!advOpen)}
              />
            )}
            {(!all || advOpen) && (
              <div className="set-fold" id="set-adv">
                {advShown}
              </div>
            )}
          </SettingsGroup>
        )}

        {!any && (
          <StateView
            kind="noResults"
            className="r4-empty"
            text={'Nothing matches "' + query.trim() + '".'}
            action={{ label: 'Clear search', onClick: () => setQuery('') }}
          />
        )}
      </main>
    </div>
  );
}
