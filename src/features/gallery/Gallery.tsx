// Gallery screen (dev only): every kit component in every state, with a theme and mode switcher.
// Opened from Settings: tap the version ("Version …" on the Update app row) 5 times. Lazy-loaded, so the
// app does not download it until then. A port of the old repo's design/gallery.html, built from the
// React kit (src/components/kit). Theme and mode sit on this screen's own root, so the app behind it
// does not change. Choices are kept apart from the app (ds_gallery_v1, ds_gallery_colours_v1).
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  AIInputBar,
  AlertCard,
  BottomSheet,
  Button,
  Card,
  Chip,
  Chips,
  ChoiceChips,
  CountDot,
  Divider,
  EmptyState,
  Fab,
  HeroCard,
  Icon,
  IconButton,
  ICON_NAMES,
  ListRowCard,
  MOOD_LABELS,
  MoodPicker,
  MoodShape,
  PageHeader,
  SearchField,
  SegmentedControl,
  SettingsGroup,
  SettingsRow,
  Slider,
  Stepper,
  SwipeList,
  SwipeRow,
  SwipeRowContent,
  Switch,
  TabBar,
  TextField,
  Tick,
  Tile,
  TileGrid,
  ToastHost,
  WeekStrip,
  enter,
  haptic,
  pop,
  showToast,
  type HapticType,
  type IconName,
  type KitTab,
  type WeekDay,
} from '../../components/kit';
import { lsGet, lsJson } from '../../lib/storage/local';
import './gallery.css';
import { setPref } from '../../app/actions';
import { kitMode } from '../../app/body';

export type Theme = 'forest' | 'volcano' | 'himalaya';
export type Mode = 'light' | 'dark' | 'device';
export const THEMES: Theme[] = ['forest', 'volcano', 'himalaya'];
export const MODES: Mode[] = ['light', 'dark', 'device'];
const PREFS_KEY = 'ds_gallery_v1';
const COLOURS_KEY = 'ds_gallery_colours_v1';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (n: number) => n.toLocaleString('en-IN');

function useDarkPhone(): boolean {
  const q = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia(q).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const m = window.matchMedia(q);
    const f = () => setDark(m.matches);
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return dark;
}

// ---------- colour swatches with live editing (old gallery "Tokens") ----------
const ROLES: [string, string][] = [
  ['bg', 'Page'],
  ['surface', 'Card'],
  ['surface-2', 'Subtle fill'],
  ['surface-press', 'Pressed fill'],
  ['text', 'Text'],
  ['text-2', 'Secondary'],
  ['text-3', 'Hint'],
  ['accent', 'Accent'],
  ['on-accent', 'On accent'],
  ['accent-press', 'Accent pressed'],
  ['accent-soft', 'Accent soft'],
  ['line', 'Line'],
  ['good', 'Good'],
  ['warn', 'Warn'],
  ['bad', 'Bad'],
  ['water', 'Water'],
  ['water-soft', 'Water soft'],
  ['overlay', 'Overlay'],
];
type Overrides = Record<string, Record<string, string>>;
const BLACK = '#' + '0'.repeat(6);
function toHex(c: string): string {
  const m = c.match(/\d+(\.\d+)?/g);
  if (!m || m.length < 3) return BLACK;
  return (
    '#' +
    m
      .slice(0, 3)
      .map((x) => ('0' + Math.round(+x).toString(16)).slice(-2))
      .join('')
  );
}
function resolved(root: HTMLElement, role: string): string {
  const d = document.createElement('i');
  d.style.color = 'var(--' + role + ')';
  root.appendChild(d);
  const c = getComputedStyle(d).color;
  d.remove();
  return c;
}

function Section({ id, title, text, children }: { id: string; title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <section className="g-sec" id={id}>
      <h2 className="ds-h2">{title}</h2>
      {text !== undefined && <p className="ds-text-2">{text}</p>}
      {children}
    </section>
  );
}
function Sub({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <h3 className="g-sub" style={style}>
      {children}
    </h3>
  );
}
function State({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={'g-state' + (wide ? ' g-state--wide' : '')}>
      <small>{label}</small>
      {children}
    </div>
  );
}

const NAV: [string, string][] = [
  ['tokens', 'Tokens'],
  ['icons', 'Icons'],
  ['buttons', 'Buttons'],
  ['cards', 'Cards'],
  ['chips', 'Chips'],
  ['inputs', 'Inputs'],
  ['controls', 'Controls'],
  ['tiles', 'Tiles'],
  ['settings', 'Settings rows'],
  ['layout', 'Layout'],
  ['week', 'Week strip'],
  ['swipe', 'Swipe row'],
  ['badge', 'Count dot'],
  ['mood', 'Mood shape'],
  ['motion', 'Motion'],
  ['home', 'Home mock'],
];

const DAYS: WeekDay[] = (
  [
    ['Mon', 7, 1],
    ['Tue', 8, 0.8],
    ['Wed', 9, 1],
    ['Thu', 10, 0.45],
    ['Fri', 11, 0.9],
    ['Sat', 12, 0.5, 1],
    ['Sun', 13, 0, 0, 1],
  ] as [string, number, number, number?, number?][]
).map(([name, date, p, today, future]) => ({
  name,
  date,
  p,
  today: !!today,
  future: !!future,
  water: !!today || p < 1,
}));

interface Row {
  key: string;
  icon: IconName;
  color: string;
  title: string;
  sub: string;
  time: string;
  deleted: string;
}
const SWIPE_ROWS: Row[] = [
  {
    key: 'w',
    icon: 'drop',
    color: 'var(--cat-water)',
    title: 'Water 250 ml',
    sub: 'Glass',
    time: '08:10',
    deleted: 'Water 250 ml deleted',
  },
  {
    key: 'b',
    icon: 'food',
    color: 'var(--cat-food)',
    title: 'Idli 3 with sambar',
    sub: 'Breakfast',
    time: '09:05',
    deleted: 'Breakfast deleted',
  },
  {
    key: 'm',
    icon: 'pill',
    color: 'var(--cat-meds)',
    title: 'Vitamin D',
    sub: '1 tablet',
    time: '10:30',
    deleted: 'Medicine deleted',
  },
];
interface Todo {
  key: string;
  title: string;
  sub: string;
  time?: string;
  done: boolean;
  focus?: boolean;
}
const TODOS: Todo[] = [
  { key: 't1', title: 'Call the bank', sub: 'To-do', time: '11:00 am', done: false },
  { key: 't2', title: 'Pay electricity bill', sub: 'Done', time: '9:00 am', done: true },
  { key: 't3', title: 'Buy socks', sub: 'Any time (focus)', done: false, focus: true },
];

export default function Gallery({ onClose }: { onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const prefs = lsJson<{ theme?: Theme; mode?: Mode }>(PREFS_KEY, {});
  const [theme, setThemeS] = useState<Theme>(THEMES.includes(prefs.theme as Theme) ? (prefs.theme as Theme) : 'forest');
  // opens in the mode chosen in Settings > Appearance, like every other screen; the switcher below only tries others
  const [mode, setModeS] = useState<Mode>(kitMode);
  const darkPhone = useDarkPhone();
  const isDark = mode === 'dark' || (mode === 'device' && darkPhone);
  const save = (t: Theme, m: Mode) =>
    setPref(PREFS_KEY, JSON.stringify({ ...lsJson(PREFS_KEY, {}), theme: t, mode: m }));
  const setTheme = (t: Theme) => {
    setThemeS(t);
    save(t, mode);
  };
  const setMode = (m: Mode) => {
    setModeS(m);
    save(theme, m);
  };

  // ----- swatches -----
  // live-ok: the design gallery's own colour tries
  const [over, setOver] = useState<Overrides>(() => lsJson<Overrides>(COLOURS_KEY, {}));
  const [colours, setColours] = useState<Record<string, string>>({});
  const pre = isDark ? 'd' : 'l';
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    Array.from(el.style)
      .filter((k) => /^--[ld]-/.test(k))
      .forEach((k) => el.style.removeProperty(k));
    const o = over[theme] || {};
    Object.keys(o).forEach((k) => el.style.setProperty(k, o[k]));
    const c: Record<string, string> = {};
    ROLES.forEach(([r]) => (c[r] = resolved(el, r)));
    setColours(c);
  }, [theme, mode, darkPhone, over]);
  const changedThemes = Object.keys(over).filter((t) => Object.keys(over[t] || {}).length);
  const changesCss = changedThemes
    .map(
      (t) =>
        '/* ' +
        t +
        ' */\n[data-theme="' +
        t +
        '"] {\n' +
        Object.keys(over[t])
          .map((k) => '  ' + k + ': ' + over[t][k] + ';')
          .join('\n') +
        '\n}',
    )
    .join('\n\n');
  const editColour = (k: string, v: string) => {
    const next = { ...over, [theme]: { ...(over[theme] || {}), [k]: v } };
    setOver(next);
    setPref(COLOURS_KEY, JSON.stringify(next));
  };

  // ----- demos -----
  const [loading, setLoading] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [water, setWater] = useState(1250);
  const [alertsKey, setAlertsKey] = useState(0);
  const [alertsLeft, setAlertsLeft] = useState(4);
  const alertsBox = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState('today');
  const [search, setSearch] = useState('idli');
  const [sheet, setSheet] = useState(false);
  const [badge, setBadge] = useState(3);
  const [enterList, setEnterList] = useState(0);
  const enterBox = useRef<HTMLDivElement>(null);
  const [tab1, setTab1] = useState<KitTab>('home');
  const [tab2, setTab2] = useState<KitTab>('home');
  const [rows, setRows] = useState<Row[]>(SWIPE_ROWS);
  const [todos, setTodos] = useState<Todo[]>(TODOS);
  const [mw, setMw] = useState(1250);

  useEffect(() => {
    if (alertsKey && alertsBox.current) enter(alertsBox.current.querySelectorAll('.ds-alert'));
  }, [alertsKey]);
  useEffect(() => {
    if (enterList && enterBox.current) enter(enterBox.current.children);
  }, [enterList]);

  const goTo = (id: string) => {
    const el = root.current?.querySelector('#g-' + id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const cycleTheme = () => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % 3]);
  const cycleMode = () => setMode(MODES[(MODES.indexOf(mode) + 1) % 3]);
  const modeName = mode === 'device' ? 'Device (' + (isDark ? 'dark' : 'light') + ')' : cap(mode);

  const restore = useCallback((list: Row[] | Todo[], all: (Row | Todo)[], key: string) => {
    const keys = new Set(list.map((x) => x.key).concat(key));
    return all.filter((x) => keys.has(x.key));
  }, []);

  const homeDays = DAYS.map((d) => (d.today ? { ...d, p: mw / 2500 } : d));

  return (
    <div ref={root} className="ds-body g-root" data-theme={theme} data-mode={mode} id="gallery">
      <div className="g-wrap">
        {/* ===== Top bar: theme / mode ===== */}
        <header className="g-top" id="g-top">
          <div className="g-top-row">
            <h1 className="ds-title">Daily Log design kit</h1>
            <IconButton icon="x" label="Close gallery" id="gallery-close" onClick={onClose} />
          </div>
          <p className="ds-text-2">
            Every component, every state. Built only from <code>tokens.css</code>. Change a token and everything
            follows.
          </p>
          <div className="g-switches">
            <div className="g-switch">
              <span id="lbl-theme">Theme</span>
              <SegmentedControl
                id="sw-theme"
                labelledBy="lbl-theme"
                value={theme}
                onChange={setTheme}
                options={THEMES.map((t) => ({ value: t, label: cap(t) }))}
              />
            </div>
            <div className="g-switch">
              <span id="lbl-mode">Mode</span>
              <SegmentedControl
                id="sw-mode"
                labelledBy="lbl-mode"
                value={mode}
                onChange={setMode}
                options={MODES.map((m) => ({ value: m, label: cap(m) }))}
              />
            </div>
          </div>
        </header>

        <nav className="g-nav" aria-label="Sections">
          <IconButton icon="palette" label="Next theme" id="cycle-theme" onClick={cycleTheme} />
          <IconButton icon={isDark ? 'moon' : 'sun'} label="Next mode" id="cycle-mode" onClick={cycleMode} />
          <Chips scroll>
            {NAV.map(([id, label]) => (
              <Chip key={id} onClick={() => goTo(id)}>
                {label}
              </Chip>
            ))}
          </Chips>
        </nav>

        {/* ===== Tokens ===== */}
        <Section
          id="g-tokens"
          title="Tokens"
          text={
            <>
              Colour roles for the current theme and mode. Tap a swatch to try a new colour; the CSS to paste into{' '}
              <code>tokens.css</code> appears below.
            </>
          }
        >
          <div className="g-grid" id="swatches">
            {ROLES.map(([r, name]) => {
              const c = colours[r] || '';
              const k = '--' + pre + '-' + r;
              const changed = !!(over[theme] || {})[k];
              return (
                <label key={r} className={'g-sw' + (changed ? ' is-changed' : '')}>
                  <i style={{ background: 'var(--' + r + ')' }}></i>
                  <span>
                    <b>{name}</b>
                    <code>
                      --{r}
                      <br />
                      {/rgba/.test(c) ? c.replace(/\s/g, '') : toHex(c)}
                    </code>
                  </span>
                  {r !== 'overlay' && (
                    <input
                      type="color"
                      data-k={k}
                      value={toHex(c)}
                      aria-label={'Change ' + name}
                      onChange={(e) => editColour(k, e.target.value)}
                    />
                  )}
                </label>
              );
            })}
          </div>
          {changedThemes.length > 0 && (
            <div id="changes">
              <pre className="g-out" id="changes-css">
                {changesCss}
              </pre>
              <div className="ds-row" style={{ marginTop: 'var(--sp-3)' }}>
                <Button
                  variant="secondary"
                  icon="copy"
                  onClick={() => {
                    try {
                      void navigator.clipboard.writeText(changesCss);
                      showToast('Copied. Paste it into tokens.css', { icon: 'check' });
                    } catch {
                      /* no clipboard */
                    }
                  }}
                >
                  Copy CSS
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setOver({});
                    setPref(COLOURS_KEY, null);
                    showToast('Colours reset');
                  }}
                >
                  Reset colours
                </Button>
              </div>
            </div>
          )}

          <Sub>Font (Plus Jakarta Sans, bundled)</Sub>
          <div className="ds-card g-fonts">
            <div className="g-font">
              <b>1,250 ml</b>
              <span>Plus Jakarta Sans. Good morning, 08:45</span>
            </div>
          </div>

          <Sub>Type scale</Sub>
          <div className="ds-card g-type">
            <div>
              <span
                style={{
                  fontSize: 'var(--fs-hero)',
                  fontWeight: 'var(--fw-heavy)' as CSSProperties['fontWeight'],
                  letterSpacing: 'var(--ls-hero)',
                  lineHeight: 1,
                }}
                className="ds-num"
              >
                1,250
              </span>
              <code>--fs-hero 56</code>
            </div>
            <div>
              <span className="ds-title">Good morning</span>
              <code>--fs-2xl 30</code>
            </div>
            <div>
              <span className="ds-h2">Water today</span>
              <code>--fs-xl 22</code>
            </div>
            <div>
              <span className="ds-h3">Next up</span>
              <code>--fs-lg 18</code>
            </div>
            <div>
              <span className="ds-text">Body text for most things</span>
              <code>--fs-md 16</code>
            </div>
            <div>
              <span className="ds-text-2">Secondary text</span>
              <code>--fs-sm 14</code>
            </div>
            <div style={{ border: 0 }}>
              <span className="ds-caption">Caption and hints</span>
              <code>--fs-xs 12</code>
            </div>
          </div>

          <Sub>Spacing (the only allowed values)</Sub>
          <div className="ds-card g-spc" id="spacing">
            {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
              <div key={n}>
                <code style={{ width: 64 }}>--sp-{n}</code>
                <i style={{ width: 'var(--sp-' + n + ')' }}></i>
                <code>{n * 4}px</code>
              </div>
            ))}
          </div>

          <Sub>Radius</Sub>
          <div className="g-rad">
            {['sm', 'md', 'lg', 'xl', 'pill'].map((r) => (
              <div key={r} style={{ borderRadius: 'var(--r-' + r + ')' }}>
                r-{r}
              </div>
            ))}
          </div>

          <Sub>Shadow</Sub>
          <div className="g-shadow">
            <div style={{ boxShadow: 'var(--sh-1)' }}>sh-1</div>
            <div style={{ boxShadow: 'var(--sh-2)' }}>sh-2</div>
          </div>
        </Section>

        {/* ===== Icons ===== */}
        <Section
          id="g-icons"
          title="Icons"
          text="Phosphor, regular weight by default and fill for active or selected. They follow the text colour."
        >
          <div className="g-icons" id="icon-grid">
            {ICON_NAMES.map((k) => (
              <div key={k}>
                <span>
                  <Icon name={k} />
                  <Icon name={k} fill />
                </span>
                <small>{k}</small>
              </div>
            ))}
          </div>
        </Section>

        {/* ===== Buttons ===== */}
        <Section
          id="g-buttons"
          title="Buttons"
          text="The gallery shows many primaries side by side; a real screen has only one."
        >
          <Sub>Primary</Sub>
          <div className="g-states">
            <State label="Default">
              <Button variant="primary">Save</Button>
            </State>
            <State label="Pressed">
              <Button variant="primary" className="is-pressed">
                Save
              </Button>
            </State>
            <State label="Focus">
              <Button variant="primary" className="is-focus">
                Save
              </Button>
            </State>
            <State label="Disabled">
              <Button variant="primary" disabled>
                Save
              </Button>
            </State>
            <State label="Loading (tap)">
              <Button
                variant="primary"
                id="load-demo"
                loading={loading}
                onClick={() => {
                  setLoading(true);
                  setTimeout(() => {
                    setLoading(false);
                    haptic('success');
                    showToast('Saved', { icon: 'check' });
                  }, 1400);
                }}
              >
                Save
              </Button>
            </State>
            <State label="With icon">
              <Button variant="primary" icon="plus">
                Add water
              </Button>
            </State>
            <State label="Full width" wide>
              <Button variant="primary" block>
                Log 250 ml
              </Button>
            </State>
          </div>

          <Sub>Secondary, outline, ghost, danger</Sub>
          <div className="g-states">
            <State label="Secondary">
              <Button variant="secondary">Cancel</Button>
            </State>
            <State label="Pressed">
              <Button variant="secondary" className="is-pressed">
                Cancel
              </Button>
            </State>
            <State label="Disabled">
              <Button variant="secondary" disabled>
                Cancel
              </Button>
            </State>
            <State label="Outline">
              <Button variant="outline">See all</Button>
            </State>
            <State label="Pressed">
              <Button variant="outline" className="is-pressed">
                See all
              </Button>
            </State>
            <State label="Focus">
              <Button variant="outline" className="is-focus">
                See all
              </Button>
            </State>
            <State label="Ghost">
              <Button variant="ghost">Edit</Button>
            </State>
            <State label="Pressed">
              <Button variant="ghost" className="is-pressed">
                Edit
              </Button>
            </State>
            <State label="Danger">
              <Button variant="danger" icon="trash">
                Delete
              </Button>
            </State>
            <State label="Loading">
              <Button variant="secondary" loading>
                Cancel
              </Button>
            </State>
          </div>

          <Sub>Icon button and FAB</Sub>
          <div className="g-states">
            <State label="Icon">
              <IconButton icon="settings" label="Settings" />
            </State>
            <State label="Pressed">
              <IconButton icon="settings" label="Settings" className="is-pressed" />
            </State>
            <State label="Focus">
              <IconButton icon="settings" label="Settings" className="is-focus" />
            </State>
            <State label="Disabled">
              <IconButton icon="settings" label="Settings" disabled />
            </State>
            <State label="Plain">
              <IconButton icon="more" label="More" variant="plain" />
            </State>
            <State label="Accent">
              <IconButton icon="send" label="Send" variant="accent" iconFill />
            </State>
            <State label="FAB">
              <Fab label="Add" id="fab-demo" expanded={fabOpen} onClick={() => setFabOpen(!fabOpen)} />
            </State>
            <State label="FAB pressed">
              <Fab label="Add" className="is-pressed" />
            </State>
            <State label="FAB open">
              <Fab label="Close" expanded />
            </State>
          </div>
        </Section>

        {/* ===== Cards ===== */}
        <Section
          id="g-cards"
          title="Cards"
          text="One surface level. Inside a card, group with space or a divider, never another card."
        >
          <div className="g-two">
            <Card title="Base card" action={<Button variant="ghost">Edit</Button>}>
              <p className="ds-text-2">A title, some content and at most one quiet action.</p>
              <Divider />
              <p className="ds-text-2">A divider groups the second part.</p>
            </Card>
            <HeroCard
              label="Water today"
              value={fmt(water)}
              unit="ml"
              sub="of 2,500 ml. Half way there."
              ring={{ p: water / 2500, tone: 'water', text: Math.round(water / 25) + '%', className: 'g-hero-art' }}
              actions={[150, 250, 500].map((a) => (
                <Chip
                  key={a}
                  variant="amount"
                  onClick={() => {
                    const n = Math.min(5000, water + a);
                    setWater(n);
                    haptic(n >= 2500 ? 'success' : 'tap');
                  }}
                >
                  +{a}
                </Chip>
              ))}
            />
          </div>

          <Sub>Hero number card, no ring</Sub>
          <HeroCard label="Steps" value="6,420" sub="3,580 to go" />

          <Sub>Alert cards (tap × to dismiss)</Sub>
          <div className="ds-stack" id="alerts" ref={alertsBox} key={alertsKey}>
            <AlertCard
              tone="water"
              icon="drop"
              title="You are behind on water"
              text="About 500 ml under your usual pace for 2 pm."
              actions={<Button variant="secondary">Log 250 ml</Button>}
              onDismiss={() => setAlertsLeft((n) => n - 1)}
            />
            <AlertCard
              tone="good"
              icon="check-circle"
              title="Goal reached"
              text="Three days in a row."
              onDismiss={() => setAlertsLeft((n) => n - 1)}
            />
            <AlertCard
              tone="warn"
              icon="warning"
              title="Backup is 9 days old"
              text="Export a backup so nothing is lost."
              onDismiss={() => setAlertsLeft((n) => n - 1)}
            />
            <AlertCard
              tone="bad"
              icon="warning"
              role="alert"
              title="Could not save"
              text="Check the connection and try again."
              onDismiss={() => setAlertsLeft((n) => n - 1)}
            />
            {alertsLeft <= 0 && (
              <Button
                variant="outline"
                id="alerts-back"
                onClick={() => {
                  setAlertsLeft(4);
                  setAlertsKey((k) => k + 1);
                }}
              >
                Bring the alerts back
              </Button>
            )}
          </div>

          <Sub>List-row cards</Sub>
          <div className="ds-stack">
            <ListRowCard icon="pill" color="var(--cat-meds)" title="Vitamin D" sub="Due at 2:00 pm, after lunch" />
            <ListRowCard
              icon="drop"
              color="var(--cat-water)"
              className="is-pressed"
              title="Pressed state"
              sub="A long subtitle that wraps onto a second line instead of being cut off"
              end="2"
            />
            <ListRowCard icon="note" className="is-focus" title="Focus state" />
            <ListRowCard icon="lock" disabled title="Disabled" sub="Not available yet" end={null} />
          </div>
        </Section>

        {/* ===== Chips ===== */}
        <Section id="g-chips" title="Chips">
          <Sub>Amount</Sub>
          <Chips>
            <Chip variant="amount">+150</Chip>
            <Chip variant="amount">+250</Chip>
            <Chip variant="amount" className="is-pressed">
              +500 pressed
            </Chip>
            <Chip variant="amount" className="is-focus">
              +750 focus
            </Chip>
            <Chip variant="amount" disabled>
              +1000
            </Chip>
          </Chips>
          <Sub>Category</Sub>
          <Chips>
            {(
              [
                ['water', 'Water'],
                ['food', 'Food'],
                ['meds', 'Medicine'],
                ['move', 'Walk'],
                ['sleep', 'Sleep'],
                ['mood', 'Mood'],
                ['body', 'Body'],
              ] as [string, string][]
            ).map(([c, l]) => (
              <Chip key={c} dot={'var(--cat-' + c + ')'}>
                {l}
              </Chip>
            ))}
          </Chips>
          <Sub>Suggestion</Sub>
          <Chips scroll>
            <Chip variant="suggest" icon="sparkle">
              Water 250 at 9 am
            </Chip>
            <Chip variant="suggest" icon="sparkle">
              Idli 3 with sambar
            </Chip>
            <Chip variant="suggest" icon="sparkle" className="is-pressed">
              Pressed
            </Chip>
            <Chip variant="suggest" disabled>
              Disabled
            </Chip>
          </Chips>
          <Sub>Selectable (one at a time, tap to change)</Sub>
          <ChoiceChips
            value={range}
            onChange={setRange}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'week', label: 'Week' },
              { value: 'month', label: 'Month' },
              { value: 'year', label: 'Year', disabled: true },
            ]}
          />
          <Sub>Selectable (many)</Sub>
          <Chips>
            <Chip defaultSelected dot="var(--cat-food)">
              Food
            </Chip>
            <Chip defaultSelected={false} dot="var(--cat-meds)">
              Medicine
            </Chip>
            <Chip defaultSelected={false} className="is-focus">
              Focus
            </Chip>
          </Chips>
        </Section>

        {/* ===== Inputs ===== */}
        <Section id="g-inputs" title="Inputs">
          <div className="ds-stack">
            <TextField label="Name" placeholder="For example, Vitamin D" help="Shown on the reminder." />
            <TextField label="Focus" defaultValue="Morning walk" inputClassName="is-focus" />
            <TextField
              label="Amount"
              defaultValue="25000"
              inputMode="numeric"
              error="That is more than 5,000 ml. Check the number."
            />
            <TextField label="Disabled" defaultValue="Can not change" disabled />
            <div className="ds-field">
              <span className="ds-label">Search</span>
              <SearchField label="Search your log" placeholder="Search your log" value={search} onChange={setSearch} />
            </div>
            <div className="ds-field">
              <span className="ds-label">AI input bar (type to enable send, tap the mic)</span>
              <AIInputBar id="ai-bar" onSend={(t) => showToast('Sent: ' + t, { icon: 'send' })} />
            </div>
            <div className="ds-field">
              <span className="ds-label">AI bar, listening</span>
              <AIInputBar label="Message" defaultValue="Two glasses of water and" defaultListening />
            </div>
          </div>
        </Section>

        {/* ===== Controls ===== */}
        <Section id="g-controls" title="Controls">
          <Sub>Switch</Sub>
          <div className="g-states">
            <State label="Off">
              <Switch label="Off" />
            </State>
            <State label="On">
              <Switch label="On" defaultChecked />
            </State>
            <State label="Focus">
              <Switch label="Focus" defaultChecked className="is-focus" />
            </State>
            <State label="Pressed">
              <Switch label="Pressed" defaultChecked className="is-pressed" />
            </State>
            <State label="Disabled">
              <Switch label="Disabled" disabled />
            </State>
            <State label="Disabled on">
              <Switch label="Disabled on" defaultChecked disabled />
            </State>
          </div>
          <Sub>Stepper</Sub>
          <div className="g-states">
            <State label="Glass size" wide>
              <Stepper defaultValue={250} step={50} min={50} max={1000} unit="ml" />
            </State>
            <State label="At minimum" wide>
              <Stepper defaultValue={1} min={1} max={9} />
            </State>
          </div>
          <Sub>Slider (a tick on each step)</Sub>
          <div className="ds-card ds-stack">
            <Slider
              label="Daily water goal"
              min={1500}
              max={4000}
              step={250}
              defaultValue={2500}
              unit="ml"
              ticks={['1.5 l', '4 l']}
            />
            <Divider />
            <Slider label="Disabled" min={0} max={10} defaultValue={3} disabled />
          </div>
          <Sub>Segmented control (2, 3 and 4 options)</Sub>
          <div className="ds-stack">
            <SegmentedControl
              label="Unit"
              options={[
                { value: 'ml', label: 'ml' },
                { value: 'glasses', label: 'Glasses' },
              ]}
            />
            <SegmentedControl
              label="Range"
              defaultValue="week"
              options={[
                { value: 'day', label: 'Day' },
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
              ]}
            />
            <SegmentedControl
              label="Meal"
              options={[
                { value: 'b', label: 'Breakfast' },
                { value: 'l', label: 'Lunch' },
                { value: 's', label: 'Snack' },
                { value: 'd', label: 'Dinner' },
              ]}
            />
            <SegmentedControl
              label="Focus"
              className="is-focus"
              options={[
                { value: 'f', label: 'Focus' },
                { value: 's', label: 'State' },
              ]}
            />
          </div>
        </Section>

        {/* ===== Tiles ===== */}
        <Section
          id="g-tiles"
          title="Tile grid"
          text="Used in the + sheet and in Settings. Labels wrap; they are never cut off."
        >
          <TileGrid>
            <Tile icon="drop" color="var(--cat-water)" label="Water" />
            <Tile icon="food" color="var(--cat-food)" label="Food" />
            <Tile icon="pill" color="var(--cat-meds)" label="Medicine" />
            <Tile icon="walk" color="var(--cat-move)" label="Walk" />
            <Tile icon="moon" color="var(--cat-sleep)" label="Pressed" className="is-pressed" />
            <Tile icon="mood" color="var(--cat-mood)" label="Focus" className="is-focus" />
            <Tile icon="scale" color="var(--cat-body)" label="Disabled" disabled />
            <Tile icon="note" label="Note" sub="long label wraps" />
          </TileGrid>
        </Section>

        {/* ===== Settings rows ===== */}
        <Section id="g-settings" title="Settings rows">
          <SettingsGroup title="Look and feel">
            <SettingsRow
              icon="palette"
              color="var(--accent)"
              label="Theme"
              value={cap(theme)}
              valueId="set-theme-val"
              onClick={cycleTheme}
            />
            <SettingsRow
              icon="moon"
              color="var(--cat-sleep)"
              label="Dark mode"
              value={modeName}
              valueId="set-mode-val"
              onClick={cycleMode}
            />
            <SettingsRow
              icon="vibrate"
              color="var(--cat-move)"
              label="Vibration"
              sub="A light tap on every action"
              toggle={{ defaultChecked: true, label: 'Vibration' }}
            />
            <SettingsRow
              icon="speaker"
              color="var(--cat-water)"
              label="Water sound"
              toggle={{ label: 'Water sound' }}
            />
          </SettingsGroup>
          <SettingsGroup title="Data">
            <SettingsRow icon="download" color="var(--cat-food)" label="Export backup" value="9 days ago" />
            <SettingsRow icon="cloud" color="var(--cat-meds)" label="Pressed row" className="is-pressed" />
            <SettingsRow icon="lock" color="var(--cat-body)" label="Focus row" className="is-focus" />
            <SettingsRow icon="user" color="var(--text-3)" label="Disabled row" disabled />
            <SettingsRow icon="trash" label="Clear today" danger />
          </SettingsGroup>
        </Section>

        {/* ===== Layout ===== */}
        <Section id="g-layout" title="Layout">
          <Sub>Page header</Sub>
          <PageHeader title="History" sub="Last 30 days" actions={<IconButton icon="search" label="Search" />} />
          <PageHeader title="A longer page title that wraps onto two lines" />

          <Sub>Tab bar, same order as the app (tap the tabs)</Sub>
          <TabBar static current={tab1} onTab={setTab1} onAdd={() => setSheet(true)} badges={{ history: 'dot' }} />

          <Sub>Bottom sheet and toast</Sub>
          <div className="ds-row">
            <Button variant="secondary" id="sheet-demo" onClick={() => setSheet(true)}>
              Open the + sheet
            </Button>
            <Button
              variant="outline"
              id="toast-demo"
              onClick={() => showToast('Water reminder set for 3 pm', { icon: 'bell' })}
            >
              Show a toast
            </Button>
            <Button
              variant="outline"
              id="toast-undo"
              onClick={() =>
                showToast('Breakfast deleted', {
                  action: 'Undo',
                  icon: 'trash',
                  onAction: () => showToast('Breakfast is back', { icon: 'check' }),
                })
              }
            >
              Toast with undo
            </Button>
          </div>
          <p className="ds-caption" style={{ marginTop: 'var(--sp-2)' }}>
            Drag the sheet down by its handle to close it. Toasts sit above the tab bar.
          </p>

          <Sub>Empty state</Sub>
          <Card>
            <EmptyState
              title="Nothing logged yet"
              text="Your first glass of water today will show up here."
              action={
                <Button variant="primary" icon="plus">
                  Log water
                </Button>
              }
            />
          </Card>
        </Section>

        {/* ===== Week strip ===== */}
        <Section
          id="g-week"
          title="Week strip"
          text="Each ring is that day's water goal. Today is marked; tap a day to pick it."
        >
          <Card>
            <WeekStrip days={DAYS} id="week-demo" />
          </Card>
        </Section>

        {/* ===== Swipe row ===== */}
        <Section
          id="g-swipe"
          title="Swipe row"
          text="Swipe right to edit, left to delete. Delete shows an undo toast. With a keyboard: Enter edits, Delete deletes."
        >
          <SwipeList id="swipe-demo">
            {rows.map((r) => (
              <SwipeRow
                key={r.key}
                rowKey={'g-' + r.key}
                deletedText={r.deleted}
                onEdit={() => showToast('Edit ' + r.title, { icon: 'edit' })}
                onDelete={() => setRows((l) => l.filter((x) => x.key !== r.key))}
                onUndo={() => setRows((l) => restore(l, SWIPE_ROWS, r.key) as Row[])}
              >
                <SwipeRowContent icon={r.icon} color={r.color} title={r.title} sub={r.sub} time={r.time} />
              </SwipeRow>
            ))}
          </SwipeList>
          <h3 className="ds-h3" style={{ margin: 'var(--sp-6) 0 var(--sp-2)' }}>
            To-do rows with a tick
          </h3>
          <p className="ds-text-2" style={{ marginBottom: 'var(--sp-3)' }}>
            The tick marks a to-do done (aria-checked). The row still swipes.
          </p>
          <SwipeList id="tick-demo">
            {todos.map((t) => (
              <SwipeRow
                key={t.key}
                rowKey={'g-' + t.key}
                done={t.done}
                deletedText="To-do deleted"
                onEdit={() => showToast('Edit ' + t.title, { icon: 'edit' })}
                onDelete={() => setTodos((l) => l.filter((x) => x.key !== t.key))}
                onUndo={() => setTodos((l) => restore(l, TODOS, t.key) as Todo[])}
              >
                <SwipeRowContent
                  lead={
                    <Tick
                      label={'Done: ' + t.title}
                      checked={t.done}
                      className={t.focus ? 'is-focus' : undefined}
                      onChange={(on) => setTodos((l) => l.map((x) => (x.key === t.key ? { ...x, done: on } : x)))}
                    />
                  }
                  title={t.title}
                  sub={t.sub}
                  time={t.time}
                />
              </SwipeRow>
            ))}
          </SwipeList>
        </Section>

        {/* ===== Count dot ===== */}
        <Section id="g-badge" title="Count dot">
          <div className="ds-row">
            <IconButton icon="bell" label={'Reminders, ' + badge + ' new'} wrap>
              <CountDot count={badge} id="badge-demo" />
            </IconButton>
            <IconButton icon="sparkle" label="Messages, new" wrap>
              <CountDot dot />
            </IconButton>
            <IconButton icon="list" label="Many" wrap>
              <CountDot count={120} />
            </IconButton>
            <Button variant="outline" id="badge-plus" onClick={() => setBadge((b) => b + 1)}>
              Add one
            </Button>
          </div>
        </Section>

        {/* ===== Mood shape (old design/faces/demo.html) ===== */}
        <Section
          id="g-mood"
          title="Mood shape"
          text="One living shape from 1 (heavy) to 5 (bright). Slide to change it; a tick on each step."
        >
          <Card>
            <p className="g-mood-q">How did you sleep?</p>
            <MoodPicker id="mood-picker" defaultValue={3} ariaLabel="How did you sleep" />
            <div className="g-mood-row" id="mood-row">
              {MOOD_LABELS.map((l, i) => (
                <figure key={l}>
                  <div className="g-mood-s">
                    <MoodShape value={i + 1} label={l} />
                  </div>
                  <figcaption>{l}</figcaption>
                </figure>
              ))}
            </div>
          </Card>
        </Section>

        {/* ===== Motion and haptics ===== */}
        <Section
          id="g-motion"
          title="Motion and haptics"
          text="Every action has a short animation and a haptic. With reduced motion on, things fade instead of moving. Vibration works on Android, not on iPhone browsers."
        >
          <div className="ds-row">
            {(['tap', 'tick', 'success', 'warn'] as HapticType[]).map((h) => (
              <Button
                key={h}
                variant="secondary"
                haptic={h}
                onClick={h === 'success' ? (e) => pop(e.currentTarget) : undefined}
                id={h === 'success' ? 'pop-demo' : undefined}
              >
                {h === 'success' ? 'Success pop' : cap(h)}
              </Button>
            ))}
            <Button variant="outline" id="enter-demo" onClick={() => setEnterList((n) => n + 1)}>
              List enter
            </Button>
          </div>
          <div className="ds-stack" id="enter-list" ref={enterBox} style={{ marginTop: 'var(--sp-3)' }} key={enterList}>
            {enterList > 0 &&
              ['Water 250 ml', 'Tea with milk', 'Walk 20 minutes'].map((t) => (
                <ListRowCard key={t} static icon="check" title={t} end={null} />
              ))}
          </div>
        </Section>

        {/* ===== Home mock ===== */}
        <Section
          id="g-home"
          title="Home, built from the kit"
          text="Static data. Only kit components. The + in the tab bar is the one main action. Tap the amount chips."
        >
          <div className="g-phone" id="phone">
            <div className="g-phone-in">
              <PageHeader
                title="Good morning"
                sub="Saturday, 12 December"
                actions={
                  <IconButton icon="bell" label="Reminders, 2 new" wrap>
                    <CountDot count={2} />
                  </IconButton>
                }
              />
              <WeekStrip days={homeDays} id="week-home" />
              <HeroCard
                label="Water today"
                value={fmt(mw)}
                unit="ml"
                sub={mw >= 2500 ? 'Goal reached' : fmt(2500 - mw) + ' ml to go'}
                ring={{ p: mw / 2500, tone: 'water', text: Math.round(mw / 25) + '%', className: 'g-hero-art' }}
                actions={[150, 250, 500].map((a) => (
                  <Chip
                    key={a}
                    variant="amount"
                    onClick={() => {
                      const n = Math.min(5000, mw + a);
                      setMw(n);
                      if (n >= 2500) haptic('success');
                      showToast('Added ' + a + ' ml', {
                        action: 'Undo',
                        icon: 'drop',
                        host: 'phone',
                        onAction: () => setMw((x) => x - a),
                      });
                    }}
                  >
                    +{a}
                  </Chip>
                ))}
              />
              <div>
                <h2 className="ds-h3" style={{ margin: '0 0 var(--sp-2)' }}>
                  Next up
                </h2>
                <div className="ds-stack">
                  <ListRowCard icon="pill" color="var(--cat-meds)" title="Vitamin D" sub="2:00 pm, after lunch" />
                  <ListRowCard icon="walk" color="var(--cat-move)" title="Evening walk" sub="6:30 pm, 20 minutes" />
                </div>
              </div>
              <TabBar static current={tab2} onTab={setTab2} onAdd={() => setSheet(true)} />
            </div>
            <ToastHost host="phone" inline />
          </div>
        </Section>
      </div>

      {/* ===== The + sheet ===== */}
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title="Add to today" id="add-sheet">
        <AIInputBar />
        <Chips scroll style={{ margin: 'var(--sp-3) 0 var(--sp-5)' }}>
          <Chip variant="suggest" icon="sparkle">
            Water 250
          </Chip>
          <Chip variant="suggest" icon="sparkle">
            Tea with milk
          </Chip>
          <Chip variant="suggest" icon="sparkle">
            Walk 20 min
          </Chip>
        </Chips>
        <TileGrid>
          <Tile icon="drop" color="var(--cat-water)" label="Water" haptic="success" onClick={() => setSheet(false)} />
          <Tile icon="food" color="var(--cat-food)" label="Food" />
          <Tile icon="pill" color="var(--cat-meds)" label="Medicine" />
          <Tile icon="walk" color="var(--cat-move)" label="Walk" />
          <Tile icon="moon" color="var(--cat-sleep)" label="Sleep" />
          <Tile icon="mood" color="var(--cat-mood)" label="Mood" />
          <Tile icon="scale" color="var(--cat-body)" label="Weight" />
          <Tile icon="note" label="Note" />
        </TileGrid>
      </BottomSheet>
      <ToastHost />
    </div>
  );
}

/** Saved gallery theme / mode (for tests). */
export function galleryPrefs(): { theme?: string; mode?: string } {
  try {
    return JSON.parse(lsGet(PREFS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
