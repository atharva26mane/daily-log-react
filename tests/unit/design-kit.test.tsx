// Design kit (src/components/kit, src/design/tokens.css): the old repo's tests/design-tests.js ported to
// vitest + jsdom. jsdom draws no CSS, so what the old test measured in a browser (contrast, sizes, which
// rules use which token) is checked on the CSS text here, and the behaviour (haptics, stepper, slider,
// segmented control, tabs, sheet, toast, swipe) by driving the React components.
// The pictures of the Gallery screen are taken by tests/e2e/gallery.spec.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import {
  AIInputBar,
  AlertCard,
  BottomSheet,
  Button,
  Chip,
  ChoiceChips,
  clearToasts,
  CountDot,
  enter,
  haptic,
  HeroCard,
  Icon,
  ICONS,
  iconSvg,
  leave,
  pop,
  SearchField,
  SegmentedControl,
  SettingsRow,
  showToast,
  Slider,
  Stepper,
  SwipeList,
  SwipeRow,
  SwipeRowContent,
  Switch,
  TabBar,
  Tick,
  ToastHost,
  WeekStrip,
} from '../../src/components/kit';
import { SettingsPage, GALLERY_TAPS, VERSION_TAP_MS } from '../../src/features/settings';
import { GalleryLayer } from '../../src/features/gallery';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';
import { UPDATING } from '../../src/lib/settings/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = join(__dirname, '../..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const noComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const KIT_CSS_RAW = read('src/components/kit/kit.css');
// The old test checked design/components.css; kit.css also holds the mood shape CSS after this line.
const COMPONENTS_CSS = noComments(KIT_CSS_RAW.split('/* Mood shape and picker. Tokens only. */')[0]);
const KIT_CSS = noComments(KIT_CSS_RAW);
const TOKENS = read('src/design/tokens.css');
const KIT_TOKENS = TOKENS.slice(TOKENS.indexOf('Part B.'));
const THEMES = ['forest', 'volcano', 'himalaya'];
const ROLES = [
  'bg',
  'surface',
  'surface-2',
  'text',
  'text-2',
  'text-3',
  'accent',
  'on-accent',
  'accent-soft',
  'line',
  'good',
  'warn',
  'bad',
  'water',
  'overlay',
];
const KIT_FILES = [
  'AIInputBar.tsx',
  'AlertCard.tsx',
  'BottomSheet.tsx',
  'Button.tsx',
  'Card.tsx',
  'Chip.tsx',
  'CountDot.tsx',
  'EmptyState.tsx',
  'Fab.tsx',
  'HeroCard.tsx',
  'Icon.tsx',
  'IconButton.tsx',
  'ListRowCard.tsx',
  'MoodPicker.tsx',
  'MoodShape.tsx',
  'PageHeader.tsx',
  'Ring.tsx',
  'SearchField.tsx',
  'SegmentedControl.tsx',
  'SettingsRow.tsx',
  'Slider.tsx',
  'Stepper.tsx',
  'SwipeRow.tsx',
  'Switch.tsx',
  'TabBar.tsx',
  'TextField.tsx',
  'Tick.tsx',
  'TileGrid.tsx',
  'Toast.tsx',
  'WeekStrip.tsx',
];

function themeBlock(t: string): string {
  const key = t === 'forest' ? ':root, [data-theme="forest"] {' : '[data-theme="' + t + '"] {';
  return KIT_TOKENS.split(key)[1].split('}')[0];
}
function hexOf(block: string, name: string): string {
  const m = block.match(new RegExp(name.replace(/[-]/g, '\\-') + ':\\s*(#[0-9a-f]{3,6})', 'i'));
  if (!m) throw new Error('no ' + name);
  return m[1];
}
function lum(hex: string): number {
  const h = hex.length === 4 ? hex.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : hex;
  const c = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a: string, b: string) => {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

let root: Root | null = null;
let host: HTMLDivElement;
let vib: (number | number[])[] = [];
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
async function mount(node: ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
}
async function click(el: Element | null) {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
}
async function tick(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}
async function fire(el: Element, type: string, init: Record<string, unknown> = {}) {
  await act(async () => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
    Object.assign(e, { pointerId: 1 });
    el.dispatchEvent(e);
  });
}
/** Set a React-controlled input's value and send the event React listens to. */
async function setValue(el: HTMLInputElement, v: string | number, type = 'input') {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, String(v));
    el.dispatchEvent(new Event(type, { bubbles: true }));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vib = [];
  Object.defineProperty(navigator, 'vibrate', {
    configurable: true,
    value: (p: number | number[]) => {
      vib.push(p);
      return true;
    },
  });
  clearToasts();
  ui.openNames().forEach((n) => ui.close(n));
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  host?.remove();
  vi.useRealTimers();
});

describe('kit files (static checks, as the old design-tests.js)', () => {
  it('components CSS has no raw hex or rgb colours', () => {
    expect(KIT_CSS.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi)).toBeNull();
  });
  it('components CSS spacing only from the --sp scale', () => {
    const spc = (COMPONENTS_CSS.match(/(?:padding|margin|gap)[a-z-]*:[^;}]*/g) || []).filter(
      (d) => /\d+px/.test(d) && !/var\(/.test(d),
    );
    expect(spc).toEqual([]);
  });
  it('no text-overflow ellipsis and no dashed borders', () => {
    expect(/text-overflow\s*:\s*ellipsis/.test(KIT_CSS)).toBe(false);
    expect(/dashed/.test(KIT_CSS)).toBe(false);
  });
  it('no emoji in the kit files or the gallery', () => {
    const all =
      KIT_CSS_RAW +
      KIT_FILES.map((f) => read('src/components/kit/' + f)).join('') +
      read('src/features/gallery/Gallery.tsx') +
      read('src/features/gallery/gallery.css');
    expect(/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(all)).toBe(false);
  });
  it('kit components use no raw colours either', () => {
    const src = KIT_FILES.map((f) => noComments(read('src/components/kit/' + f))).join('\n');
    expect(src.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![\w-])|rgba?\(\s*\d/gi)).toBeNull();
  });
  it('every theme fills every colour role, light and dark', () => {
    for (const t of THEMES) {
      const blk = themeBlock(t);
      for (const r of ROLES) {
        expect(blk, t + ' ' + r).toContain('--l-' + r + ':');
        expect(blk, t + ' ' + r).toContain('--d-' + r + ':');
      }
    }
  });
  it('motion tokens exist (120 / 220 / 380 ms, ease-out, ease-spring)', () => {
    expect(KIT_TOKENS).toMatch(/--dur-fast:\s*120ms/);
    expect(KIT_TOKENS).toMatch(/--dur-med:\s*220ms/);
    expect(KIT_TOKENS).toMatch(/--dur-slow:\s*380ms/);
    expect(KIT_TOKENS).toMatch(/--ease-out:/);
    expect(KIT_TOKENS).toMatch(/--ease-spring:/);
  });
  it('contrast in every theme and mode: text 7+, secondary 4.5+, hint 3+, on-accent 4.5+, status 3+', () => {
    for (const t of THEMES) {
      const b = themeBlock(t);
      for (const m of ['l', 'd']) {
        const c = (r: string) => hexOf(b, '--' + m + '-' + r);
        const rs = {
          text: ratio(c('text'), c('surface')),
          text2: ratio(c('text-2'), c('surface')),
          text3: ratio(c('text-3'), c('surface')),
          onAccent: ratio(c('on-accent'), c('accent')),
          bad: ratio(c('bad'), c('surface')),
          water: ratio(c('water'), c('surface')),
        };
        const ok =
          rs.text >= 7 && rs.text2 >= 4.5 && rs.text3 >= 3 && rs.onAccent >= 4.5 && rs.bad >= 3 && rs.water >= 3;
        expect(ok, t + ' ' + m + ' ' + JSON.stringify(rs)).toBe(true);
      }
    }
  });
  it('mode and theme change the colours', () => {
    const f = themeBlock('forest');
    expect(hexOf(f, '--l-bg')).not.toBe(hexOf(f, '--d-bg'));
    expect(hexOf(f, '--l-bg')).not.toBe(hexOf(themeBlock('volcano'), '--l-bg'));
  });
  it('device mode follows the phone: the dark mapping repeats under prefers-color-scheme: dark', () => {
    const dark = KIT_TOKENS.split('[data-mode="dark"] {')[1].split('}')[0];
    const device = KIT_TOKENS.split('[data-mode="device"] {')[1].split('}')[0];
    const names = (s: string) => (s.match(/--[\w-]+(?=:)/g) || []).sort();
    expect(KIT_TOKENS).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*\[data-mode="device"\]/);
    expect(names(device)).toEqual(names(dark));
  });
  it('one token (--accent) drives the primary button, the FAB and the switch', () => {
    const rule = (sel: string) => {
      const i = COMPONENTS_CSS.indexOf(sel + ' {');
      return COMPONENTS_CSS.slice(i, COMPONENTS_CSS.indexOf('}', i));
    };
    expect(rule('.ds-btn--primary')).toContain('background: var(--accent)');
    expect(rule('.ds-fab')).toContain('background: var(--accent)');
    expect(rule('.ds-switch input:checked + .ds-switch-track')).toContain('background: var(--accent)');
  });
  it('tap targets: --tap, --ctl-h and the FAB are 44 px or more; chips are --tap high and wide', () => {
    const px = (n: string) => +(KIT_TOKENS.match(new RegExp(n + ':\\s*(\\d+)px'))?.[1] || 0);
    expect(px('--tap')).toBeGreaterThanOrEqual(44);
    expect(px('--ctl-h')).toBeGreaterThanOrEqual(44);
    expect(px('--fab')).toBeGreaterThanOrEqual(44);
    expect(COMPONENTS_CSS).toMatch(/\.ds-chip \{[^}]*min-height: var\(--tap\); min-width: var\(--tap\)/);
    expect(COMPONENTS_CSS).toMatch(/\.ds-icon-btn \{[^}]*width: var\(--tap\); height: var\(--tap\)/);
  });
  it('the toast sits above the tab bar', () => {
    expect(COMPONENTS_CSS).toMatch(/\.ds-toasts \{[^}]*bottom: calc\(var\(--tabbar-h\)/);
  });
  it('reduced motion: --motion is 0 and press does not scale', () => {
    expect(KIT_TOKENS).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*:root \{ --motion: 0; --press-scale: 1;/,
    );
    // the sheet's slide is multiplied by --motion
    expect(COMPONENTS_CSS).toMatch(/\.ds-sheet \{[^}]*translateY\(calc\(100% \* var\(--motion\)\)\)/);
  });
  it('kit and legacy tokens live side by side: no legacy file redefines a kit name', () => {
    const kitNames = new Set((KIT_TOKENS.match(/--[\w-]+(?=\s*:)/g) || []).map((x) => x));
    const legacyPart = TOKENS.slice(0, TOKENS.indexOf('Part B.'));
    const legacyFiles = ['01-main.css', '04-settings-tab-css.css', '14-home-hero-css.css'].map((f) =>
      read('src/design/legacy/' + f),
    );
    for (const src of [legacyPart, ...legacyFiles]) {
      const defs = (noComments(src).match(/--[\w-]+(?=\s*:)/g) || []).filter((n) => kitNames.has(n));
      // --safe-bottom has the same value in both
      expect(defs.filter((n) => n !== '--safe-bottom')).toEqual([]);
    }
  });
  it('the font is bundled locally', () => {
    expect(TOKENS).toMatch(
      /@font-face \{ font-family: "Plus Jakarta Sans"; src: url\("\.\/fonts\/plus-jakarta-sans\.woff2"\)/,
    );
    expect(readFileSync(join(ROOT, 'src/design/fonts/plus-jakarta-sans.woff2')).length).toBeGreaterThan(10000);
  });
});

describe('icons and haptics', () => {
  it('icons are inline SVG using currentColor, regular and fill', async () => {
    expect(Object.keys(ICONS).length).toBeGreaterThan(40);
    await mount(
      <>
        <Icon name="drop" />
        <Icon name="drop" fill size="sm" label="Water" />
      </>,
    );
    const [a, b] = $$('svg.ds-icon');
    expect(a.getAttribute('fill')).toBe('currentColor');
    expect(a.getAttribute('aria-hidden')).toBe('true');
    expect(a.getAttribute('viewBox')).toBe('0 0 256 256');
    expect(b.classList.contains('ds-icon--sm')).toBe(true);
    expect(b.getAttribute('aria-label')).toBe('Water');
    expect(a.innerHTML).not.toBe(b.innerHTML);
    expect(iconSvg('drop')).toContain('data-name="drop"');
  });
  it('haptic patterns: tap 8, tick 4, success and warn; off when Vibration is off', () => {
    haptic('tap');
    haptic('tick');
    haptic('success');
    haptic('warn');
    haptic('nonsense');
    expect(vib).toEqual([8, 4, [12, 40, 18], [30, 60, 30], 8]);
    localStorage.setItem(KEYS.haptics, 'off');
    expect(haptic('tap')).toBe(false);
    expect(vib.length).toBe(5);
  });
  it('a button tap gives a tap haptic; a disabled or loading one does not', async () => {
    await mount(
      <>
        <Button variant="secondary" id="b1">
          Cancel
        </Button>
        <Button variant="primary" id="b2" loading>
          Save
        </Button>
      </>,
    );
    await click($('#b1'));
    expect(vib).toEqual([8]);
    expect($('#b2').className).toBe('ds-btn ds-btn--primary is-loading');
    expect($('#b2').getAttribute('aria-busy')).toBe('true');
    await click($('#b2'));
    expect(vib).toEqual([8]);
  });
});

describe('controls', () => {
  it('stepper steps by 50 and ticks; stops at the ends', async () => {
    const seen: number[] = [];
    await mount(<Stepper defaultValue={250} step={50} min={50} max={300} unit="ml" onChange={(v) => seen.push(v)} />);
    await click($('.ds-stepper button[data-step="1"]'));
    expect($('.ds-stepper').dataset.value).toBe('300');
    expect($('.ds-stepper output').textContent).toBe('300ml');
    expect(vib).toContain(4);
    expect(($('.ds-stepper button[data-step="1"]') as HTMLButtonElement).disabled).toBe(true);
    expect(seen).toEqual([300]);
  });
  it('slider ticks once per step and shows the value', async () => {
    await mount(<Slider label="Daily water goal" min={1500} max={4000} step={250} defaultValue={2500} unit="ml" />);
    const i = $('.ds-slider input') as HTMLInputElement;
    await setValue(i, 3000);
    await setValue(i, 3250);
    expect(vib.filter((x) => x === 4).length).toBe(2);
    expect($('.ds-slider output').textContent).toBe('3,250 ml');
    expect($('.ds-slider').style.getPropertyValue('--p')).toBe(String((3250 - 1500) / 2500));
  });
  it('segmented control moves its thumb, ticks, and follows the arrow keys', async () => {
    const seen: string[] = [];
    await mount(
      <SegmentedControl
        id="seg"
        label="Theme"
        options={['forest', 'volcano', 'himalaya'].map((v) => ({ value: v, label: v }))}
        onChange={(v) => seen.push(v)}
      />,
    );
    expect($('#seg').getAttribute('role')).toBe('radiogroup');
    expect($('#seg').style.getPropertyValue('--n')).toBe('3');
    await click($('#seg button[value="himalaya"]'));
    expect($('#seg').style.getPropertyValue('--i')).toBe('2');
    expect($('#seg button[value="himalaya"]').getAttribute('aria-checked')).toBe('true');
    expect(vib).toEqual([4]);
    await act(async () => {
      $('#seg button[value="himalaya"]').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
      );
    });
    expect($('#seg').style.getPropertyValue('--i')).toBe('1');
    expect(seen).toEqual(['himalaya', 'volcano']);
  });
  it('switch gives a tap haptic on change', async () => {
    const seen: boolean[] = [];
    await mount(<Switch label="Vibration" onChange={(on) => seen.push(on)} />);
    await click($('.ds-switch input'));
    expect(seen).toEqual([true]);
    expect(vib).toEqual([8]);
    expect($('.ds-switch input').getAttribute('role')).toBe('switch');
  });
  it('selectable chips: one at a time in a choice group; toggles on their own', async () => {
    let v = 'today';
    const C = () => (
      <>
        <ChoiceChips
          value={v}
          onChange={(x) => (v = x)}
          options={[
            { value: 'today', label: 'Today' },
            { value: 'week', label: 'Week' },
          ]}
        />
        <Chip id="many" defaultSelected={false}>
          Food
        </Chip>
      </>
    );
    await mount(<C />);
    expect($$('.ds-chip[aria-pressed="true"]').map((c) => c.textContent)).toEqual(['Today']);
    await click($$('.ds-chip')[1]);
    expect(v).toBe('week');
    await click($('#many'));
    expect($('#many').getAttribute('aria-pressed')).toBe('true');
    await click($('#many'));
    expect($('#many').getAttribute('aria-pressed')).toBe('false');
  });
  it('AI bar: send is off until there is text; the mic toggles listening', async () => {
    const sent: string[] = [];
    await mount(<AIInputBar onSend={(t) => sent.push(t)} />);
    const send = $('.ds-ai-send') as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    await setValue($('.ds-ai-bar input') as HTMLInputElement, 'tea');
    expect(send.disabled).toBe(false);
    await click(send);
    expect(sent).toEqual(['tea']);
    expect(vib).toContainEqual([12, 40, 18]);
    await click($('.ds-ai-mic'));
    expect($('.ds-ai-mic').classList.contains('is-listening')).toBe(true);
    expect($('.ds-ai-mic').getAttribute('aria-pressed')).toBe('true');
  });
  it('search clear empties the field', async () => {
    await mount(<SearchField label="Search your log" placeholder="Search your log" defaultValue="idli" />);
    await click($('.ds-search .ds-icon-btn'));
    expect(($('.ds-search input') as HTMLInputElement).value).toBe('');
    expect(vib).toEqual([8]);
  });
  it('tick fills on tap with a success haptic', async () => {
    await mount(<Tick label="Done: Call the bank" />);
    await click($('.ds-tick'));
    expect($('.ds-tick').getAttribute('aria-checked')).toBe('true');
    expect(vib).toEqual([[12, 40, 18]]);
  });
  it('count dot: 99+ above 99, hidden at 0, plain dot', async () => {
    await mount(
      <>
        <CountDot count={120} id="a" />
        <CountDot count={0} id="b" />
        <CountDot dot id="c" />
      </>,
    );
    expect($('#a').textContent).toBe('99+');
    expect($('#b').hidden).toBe(true);
    expect($('#c').className).toBe('ds-badge ds-badge--dot');
  });
  it('settings rows: value with chevron, switch rows are labels', async () => {
    await mount(
      <>
        <SettingsRow icon="palette" label="Theme" value="Forest" id="r1" />
        <SettingsRow icon="vibrate" label="Vibration" toggle={{ defaultChecked: true }} id="r2" />
        <SettingsRow icon="trash" label="Clear today" danger id="r3" />
      </>,
    );
    expect($('#r1').tagName).toBe('BUTTON');
    expect($('#r1 .ds-set-val').textContent).toBe('Forest');
    expect($('#r1 .ds-set-val svg').getAttribute('data-name')).toBe('caret-right');
    expect($('#r2').tagName).toBe('LABEL');
    expect(($('#r2 input') as HTMLInputElement).checked).toBe(true);
    expect($('#r3').className).toBe('ds-set-row ds-set-row--danger');
  });
  it('hero card pops its number when the value changes (motion helpers)', async () => {
    const calls: Keyframe[][] = [];
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = function (f: Keyframe[]) {
      calls.push(f);
      return { onfinish: null, cancel() {} };
    };
    const H = ({ v }: { v: number }) => <HeroCard label="Water today" value={v} unit="ml" />;
    await mount(<H v={1} />);
    expect(calls.length).toBe(0);
    await act(async () => root!.render(<H v={2} />));
    expect(calls.length).toBe(1);
    expect(JSON.stringify(calls[0])).toContain('scale(1.08)');
    delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
  });
});

describe('motion under reduced motion', () => {
  it('pop and enter fade only, leave calls back', () => {
    const mm = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: /reduce/.test(q) })) as unknown as typeof window.matchMedia;
    const calls: Keyframe[][] = [];
    const el = document.createElement('div');
    Object.assign(el, {
      animate: (f: Keyframe[]) => {
        calls.push(f);
        return { onfinish: null };
      },
    });
    pop(el);
    enter([el]);
    expect(calls.length).toBe(2);
    expect(calls.every((f) => f.every((k) => !('transform' in k)))).toBe(true);
    window.matchMedia = mm;
    let done = 0;
    const plain = document.createElement('div');
    leave(plain, () => done++); // no element.animate: calls back at once
    expect(done).toBe(1);
  });
});

describe('tab bar, sheet, toast, swipe', () => {
  it('tab bar: Home, Water, +, History, More; tapping a tab makes it current and fills its icon', async () => {
    let cur: 'home' | 'history' = 'home';
    const draw = () => root!.render(<TabBar current={cur} onTab={(t) => ((cur = t as 'history'), draw())} static />);
    await mount(<TabBar current="home" static />);
    await act(async () => draw());
    expect($$('.ds-tabbar-in > *').map((t) => t.dataset.tab)).toEqual(['home', 'water', 'add', 'history', 'more']);
    await click($('.ds-tab[data-tab="history"]'));
    const t = $('.ds-tab[data-tab="history"]');
    expect(t.getAttribute('aria-current')).toBe('page');
    const norm = (h: string) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.innerHTML = h;
      return g.innerHTML;
    };
    expect(t.querySelector('svg')!.innerHTML).toBe(norm(ICONS.history[1]));
    expect($('.ds-tab[data-tab="home"] svg').innerHTML).toBe(norm(ICONS.home[0]));
    expect($('.ds-tab[data-tab="home"]').getAttribute('aria-current')).toBeNull();
    expect(vib).toEqual([8]);
  });

  it('sheet: opens, Escape asks to close, it hides after the slide; dragging the handle down closes', async () => {
    let open = false;
    let closes = 0;
    const draw = () =>
      root!.render(
        <BottomSheet
          open={open}
          onClose={() => {
            closes++;
            open = false;
            draw();
          }}
          title="Add to today"
          id="add-sheet"
        >
          <button id="inside">x</button>
        </BottomSheet>,
      );
    await mount(null);
    await act(async () => draw());
    expect($('#add-sheet').hidden).toBe(true);
    open = true;
    await act(async () => draw());
    expect($('#add-sheet').hidden).toBe(false);
    expect($('#add-sheet').classList.contains('is-open')).toBe(true);
    expect($('#add-sheet .ds-sheet').getAttribute('role')).toBe('dialog');
    expect(vib).toEqual([8]);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(closes).toBe(1);
    expect($('#add-sheet').classList.contains('is-open')).toBe(false);
    await tick(500);
    expect($('#add-sheet').hidden).toBe(true);
    // drag
    open = true;
    await act(async () => draw());
    const grab = $('#add-sheet .ds-sheet-grab');
    await fire(grab, 'pointerdown', { clientY: 100 });
    await fire(document.body, 'pointermove', { clientY: 250 });
    await fire(document.body, 'pointermove', { clientY: 420 });
    await fire(document.body, 'pointerup', { clientY: 420 });
    expect(closes).toBe(2);
    await tick(500);
    expect($('#add-sheet').hidden).toBe(true);
    // a tap on the dim area closes too
    open = true;
    await act(async () => draw());
    await click($('#add-sheet'));
    expect(closes).toBe(3);
  });

  it('toast: one at a time, icon and action; the action runs and closes it', async () => {
    let undone = 0;
    await mount(<ToastHost />);
    await act(async () => {
      showToast('Water reminder set for 3 pm', { icon: 'bell' });
    });
    expect($$('.ds-toast').length).toBe(1);
    await act(async () => {
      showToast('Breakfast deleted', { action: 'Undo', icon: 'trash', onAction: () => undone++ });
    });
    expect($$('.ds-toast').map((t) => t.textContent)).toEqual(['Breakfast deletedUndo']);
    expect($('.ds-toasts').getAttribute('aria-live')).toBe('polite');
    await click($('.ds-toast-act'));
    expect(undone).toBe(1);
    expect($$('.ds-toast').length).toBe(0);
    await act(async () => {
      showToast('Saved');
    });
    await tick(2700);
    expect($$('.ds-toast').length).toBe(0);
  });

  it('swipe right edits; swipe left deletes with a warn haptic and an undo toast; undo puts it back', async () => {
    const ALL = ['Water 250 ml', 'Idli 3 with sambar', 'Vitamin D'];
    let rows = [...ALL];
    const edits: string[] = [];
    const draw = () =>
      root!.render(
        <>
          <SwipeList id="swipe-demo">
            {rows.map((r) => (
              <SwipeRow
                key={r}
                rowKey={r}
                deletedText={r === 'Idli 3 with sambar' ? 'Breakfast deleted' : 'Deleted'}
                onEdit={() => edits.push(r)}
                onDelete={() => {
                  rows = rows.filter((x) => x !== r);
                  draw();
                }}
                onUndo={() => {
                  rows = ALL.filter((x) => rows.includes(x) || x === r);
                  draw();
                }}
              >
                <SwipeRowContent icon="drop" title={r} time="08:10" />
              </SwipeRow>
            ))}
          </SwipeList>
          <ToastHost />
        </>,
      );
    await mount(null);
    await act(async () => draw());
    const front = (i: number) => $$('#swipe-demo .ds-swipe-front')[i];
    // right
    await fire(front(0), 'pointerdown', { clientX: 100, clientY: 10 });
    await fire(document.body, 'pointermove', { clientX: 160, clientY: 10 });
    await fire(document.body, 'pointermove', { clientX: 270, clientY: 10 });
    expect($$('.ds-swipe')[0].classList.contains('is-armed')).toBe(true);
    await fire(document.body, 'pointerup', { clientX: 270, clientY: 10 });
    expect(edits).toEqual(['Water 250 ml']);
    // left
    vib = [];
    await fire(front(1), 'pointerdown', { clientX: 300, clientY: 10 });
    await fire(document.body, 'pointermove', { clientX: 240, clientY: 10 });
    await fire(document.body, 'pointermove', { clientX: 130, clientY: 10 });
    await fire(document.body, 'pointerup', { clientX: 130, clientY: 10 });
    expect(vib).toContainEqual([30, 60, 30]);
    await tick(900);
    expect($$('#swipe-demo .ds-swipe').length).toBe(2);
    expect($('.ds-toasts').textContent).toContain('Breakfast deleted');
    await click($('.ds-toast-act'));
    expect($$('#swipe-demo .ds-row-title').map((e) => e.textContent)).toEqual(ALL);
    // keyboard: Enter edits
    await act(async () => {
      front(2).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(edits).toEqual(['Water 250 ml', 'Vitamin D']);
    expect(front(2).tabIndex).toBe(0);
  });

  it('alert card: the x hides it and calls onDismiss', async () => {
    let n = 0;
    await mount(<AlertCard tone="warn" icon="warning" title="Backup is 9 days old" onDismiss={() => n++} />);
    expect($('.ds-alert').className).toBe('ds-alert ds-alert--warn');
    await click($('.ds-alert-close'));
    expect(n).toBe(1);
    expect($('.ds-alert').hidden).toBe(true);
  });

  it('week strip: labels, today picked, future off, met days marked; tap picks with a tick', async () => {
    const picks: number[] = [];
    await mount(
      <WeekStrip
        onPick={(i) => picks.push(i)}
        days={[
          { name: 'Mon', date: 7, p: 1 },
          { name: 'Tue', date: 8, p: 0.45, today: true },
          { name: 'Wed', date: 9, p: 0, future: true },
        ]}
      />,
    );
    const d = $$('.ds-day');
    expect(d[0].getAttribute('aria-label')).toBe('Mon 7, 100% of goal');
    expect(d[0].className).toContain('is-met');
    expect(d[1].getAttribute('aria-pressed')).toBe('true');
    expect((d[2] as HTMLButtonElement).disabled).toBe(true);
    await click(d[0]);
    expect(d[0].getAttribute('aria-pressed')).toBe('true');
    expect(picks).toEqual([0]);
    expect(vib).toEqual([4]);
  });
});

describe('Gallery screen', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    store.data = {};
    store.settings = { onboarded: 'done', name: 'Asha Rao', profile: { wake: '06:30', bed: '23:00' } };
    store.emit();
  });

  it('5 quick taps on the version in Settings open the gallery, without updating the app', async () => {
    expect(GALLERY_TAPS).toBe(5);
    await mount(
      <>
        <SettingsPage />
        <GalleryLayer />
      </>,
    );
    const ver = $('#app-build');
    const build = ver.textContent;
    for (let i = 0; i < 4; i++) await click(ver);
    expect(ui.isOpen('gallery')).toBe(false);
    await click(ver);
    expect(ui.isOpen('gallery')).toBe(true);
    await tick(VERSION_TAP_MS + 50);
    expect($('#app-build').textContent).toBe(build);
    // the lazy screen loads
    await act(async () => {
      vi.useRealTimers();
      for (let i = 0; i < 50 && !document.getElementById('gallery'); i++) await new Promise((r) => setTimeout(r, 20));
    });
    expect($('#gallery')).toBeTruthy();
    await click($('#gallery-close'));
    expect(ui.isOpen('gallery')).toBe(false);
  });

  it('one tap on the version still updates the app, after the tap pause', async () => {
    // jsdom cannot navigate; it reports location.replace on the console
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await mount(<SettingsPage />);
    await click($('#app-build'));
    expect($('#app-build').textContent).not.toBe(UPDATING);
    await tick(VERSION_TAP_MS + 10);
    expect($('#app-build').textContent).toBe(UPDATING);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    err.mockRestore();
  });

  it('opens in the mode picked in Settings > Appearance, not an old Gallery choice', async () => {
    localStorage.setItem(KEYS.dsPrefs, JSON.stringify({ mode: 'dark' }));
    localStorage.setItem('ds_gallery_v1', JSON.stringify({ theme: 'volcano', mode: 'light' }));
    const { default: Gallery } = await import('../../src/features/gallery/Gallery');
    await mount(<Gallery onClose={() => {}} />);
    expect($('#gallery').dataset.mode).toBe('dark');
    expect($('#gallery').dataset.theme).toBe('volcano');
  });

  it('shows every component, sentence case, and switches theme and mode on its own root', async () => {
    const { default: Gallery } = await import('../../src/features/gallery/Gallery');
    await mount(<Gallery onClose={() => {}} />);
    const g = $('#gallery');
    expect(g.dataset.theme).toBe('forest');
    // nothing chosen in Settings > Appearance: the app is light, so the Gallery is light too
    expect(g.dataset.mode).toBe('light');
    for (const sel of [
      '.ds-btn--primary',
      '.ds-btn--secondary',
      '.ds-btn--outline',
      '.ds-btn--ghost',
      '.ds-btn--danger',
      '.ds-icon-btn',
      '.ds-fab',
      '.ds-card',
      '.ds-hero',
      '.ds-row-card',
      '.ds-alert',
      '.ds-chip--amount',
      '.ds-chip--suggest',
      '.ds-field',
      '.ds-search',
      '.ds-ai-bar',
      '.ds-switch',
      '.ds-stepper',
      '.ds-slider',
      '.ds-seg',
      '.ds-tiles',
      '.ds-set-row',
      '.ds-tabbar',
      '.ds-header',
      '.ds-scrim',
      '.ds-toasts',
      '.ds-empty',
      '.ds-week',
      '.ds-swipe',
      '.ds-tick',
      '.ds-badge',
      '.ds-ring',
      '.ds-mood',
      '.ds-mood-svg',
    ]) {
      expect(document.querySelector(sel), sel).toBeTruthy();
    }
    const caps = $$('.ds-btn, .ds-h2, .ds-h3, .ds-title, .ds-group-title, .ds-row-title, .ds-tab')
      .map((e) => (e.textContent || '').trim())
      .filter((t) => t && /^[a-z]/.test(t) && !/^ml$|^\+/.test(t));
    expect(caps).toEqual([]);
    expect(
      $$('.ds-tabbar-in').every(
        (b) =>
          Array.from(b.children)
            .map((t) => (t as HTMLElement).dataset.tab)
            .join() === 'home,water,add,history,more',
      ),
    ).toBe(true);
    await click($('#sw-theme button[value="himalaya"]'));
    expect(g.dataset.theme).toBe('himalaya');
    expect($('#sw-theme').style.getPropertyValue('--i')).toBe('2');
    await click($('#sw-mode button[value="dark"]'));
    expect(g.dataset.mode).toBe('dark');
    expect(JSON.parse(localStorage.getItem('ds_gallery_v1') || '{}')).toEqual({ theme: 'himalaya', mode: 'dark' });
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    // the + sheet opens from the tab bar
    await click($('#g-layout .ds-fab'));
    expect($('#add-sheet').classList.contains('is-open')).toBe(true);
  });
});
