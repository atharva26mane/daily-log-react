// Small water sheets: Water sizes (#ws-modal), Change this button (#qk-modal), Water bottle (#bt-modal).
// Ports: old index.html Settings > Water sizes (3598-3620), quick button sheet (9950-9975),
// bottle sheet (8177-8240) and their static modals (3036-3041, 2121-2127).
import { useRef, useState } from 'react';
import { ui, useSheet } from '../../app/ui';
import { toast } from '../../components/toast';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { waterUnits } from '../../lib/water/amount';
import {
  BOTTLE_DROP_CONFIRM,
  BOTTLE_DROP_TOAST,
  BOTTLE_FRACS,
  BOTTLE_SIZES,
  bottleFracMl,
  bottleOpenOf,
  bottlePreview,
  bottleSize,
  bottleSizeSavedToast,
  bottleTimesOk,
  hmOfMs,
  timeToMsToday,
  validateBottleSize,
} from '../../lib/water/bottle';
import {
  DEF_Q,
  QK_PRESETS,
  QUICK_RESET_TOAST,
  quickButtons,
  setQuickButton,
  stepQuick,
  validateWaterSizes,
} from '../../lib/water/quick';
import { bottleFinish, bottleStart, patchSettings } from './actions';
import { WaterOverlay } from './WaterOverlay';

// ---------- Settings > Water sizes ----------

export function WaterSizesSheet() {
  return (
    <WaterOverlay name="water-sizes" id="ws-modal" label="Water sizes" sheetClass="settings-sheet">
      <WaterSizesBody />
    </WaterOverlay>
  );
}
function WaterSizesBody() {
  const body = useRef<HTMLDivElement>(null);
  const u = waterUnits(store.settings);
  const close = () => ui.close('water-sizes');
  const save = () => {
    const input: Record<string, string> = {};
    body.current?.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((i) => {
      input[i.dataset.k as string] = i.value;
    });
    const r = validateWaterSizes(input);
    if (!r.ok) {
      toast(r.toast);
      return;
    }
    patchSettings({ waterSizes: r.sizes });
    close();
    toast(r.toast);
  };
  return (
    <div id="ws-body" ref={body}>
      <div className="chat-head">
        <h2 className="sheet-title">Water sizes</h2>
        <div className="chat-head-btns">
          <button type="button" data-ws="close" onClick={close}>
            Cancel
          </button>
        </div>
      </div>
      <p className="set-note">
        One glass, cup or katori, in ml. Used for new entries only. The bottle is set in My water bottle.
      </p>
      {(['glass', 'cup', 'katori'] as const).map((k) => (
        <label key={k} className="set-row">
          <span className="set-name">{k[0].toUpperCase() + k.slice(1)}</span>
          <input
            className="set-input"
            type="number"
            inputMode="numeric"
            min="10"
            max="2000"
            step="10"
            data-k={k}
            defaultValue={u[k]}
          />
        </label>
      ))}
      <button type="button" className="lb-btn" data-ws="save" onClick={save}>
        Save
      </button>
    </div>
  );
}

// ---------- Change this button (long press on a + button) ----------

export function QuickSheet() {
  return (
    <WaterOverlay name="water-quick" id="qk-modal" label="Change quick button" sheetClass="settings-sheet">
      <QuickBody />
    </WaterOverlay>
  );
}
function QuickBody() {
  const { arg } = useSheet<number>('water-quick');
  const idx = typeof arg === 'number' ? arg : 0;
  const [val, setVal] = useState(() => quickButtons(store.settings)[idx]);
  const close = () => ui.close('water-quick');
  return (
    <div id="qk-body">
      <div className="chat-head">
        <h2 className="sheet-title">Change this button</h2>
        <div className="chat-head-btns">
          <button type="button" data-qk="close" onClick={close}>
            Cancel
          </button>
        </div>
      </div>
      <p className="set-note">Set it to your own glass, cup or bottle, so one tap logs the right amount.</p>
      <div className="qk-val">
        <button type="button" data-qk="-" aria-label="Less" onClick={() => setVal(stepQuick(val, '-'))}>
          -
        </button>
        <output>
          {val}
          <small> ml</small>
        </output>
        <button type="button" data-qk="+" aria-label="More" onClick={() => setVal(stepQuick(val, '+'))}>
          +
        </button>
      </div>
      <div className="qk-pre">
        {QK_PRESETS.map((v) => (
          <button key={v} type="button" data-v={v} className={v === val ? 'on' : ''} onClick={() => setVal(v)}>
            {v}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="lb-btn"
        data-qk="save"
        onClick={() => {
          const r = setQuickButton(store.settings, idx, val);
          patchSettings({ quickMl: r.quickMl });
          close();
          toast(r.toast);
        }}
      >
        Save
      </button>
      <button
        type="button"
        className="pl-link qk-reset"
        data-qk="reset"
        onClick={() => {
          patchSettings({ quickMl: DEF_Q.slice() });
          close();
          toast(QUICK_RESET_TOAST);
        }}
      >
        Reset all four to 100, 200, 250, 500
      </button>
    </div>
  );
}

// ---------- My water bottle / Finish bottle ----------

export interface BottleArg {
  mode?: 'size' | 'finish';
  after?: boolean;
}

export function BottleSheet() {
  const { open, arg } = useSheet<BottleArg | 'size' | 'finish' | true>('bottle');
  // { mode, after } from the water view; 'size' / 'finish' from Settings > My water bottle and others
  const a: BottleArg = arg && typeof arg === 'object' ? arg : arg === 'size' || arg === 'finish' ? { mode: arg } : {};
  const [mode, setMode] = useState<{ m: 'size' | 'finish'; after: boolean; arg: unknown }>({
    m: a.mode || 'size',
    after: !!a.after,
    arg,
  });
  // a new open (new argument) starts in the mode asked for
  let cur = mode;
  if (open && mode.arg !== arg) {
    cur = { m: a.mode || 'size', after: !!a.after, arg };
    setMode(cur);
  }
  const close = () => ui.close('bottle');
  return (
    <WaterOverlay name="bottle" id="bt-modal" label="Water bottle" sheetClass="lb-sheet">
      <div className="chat-head">
        <h2 className="sheet-title" id="bt-title">
          {cur.m === 'size' ? 'My water bottle' : 'Finish bottle'}
        </h2>
        <div className="chat-head-btns">
          <button id="bt-close" type="button" onClick={close}>
            Close
          </button>
        </div>
      </div>
      <div id="bt-body" className="lb-body">
        {cur.m === 'size' ? (
          <BottleSize after={cur.after} />
        ) : (
          <BottleFinish toSize={() => setMode({ m: 'size', after: false, arg })} />
        )}
      </div>
    </WaterOverlay>
  );
}

function BottleSize({ after }: { after: boolean }) {
  const s = bottleSize(store.settings);
  const [v, setV] = useState(s ? String(s) : '');
  const [on, setOn] = useState(s);
  return (
    <div className="lb-card">
      <p>How much does your bottle hold? Use the size printed on it.</p>
      <div className="lb-chips">
        {BOTTLE_SIZES.map((n) => (
          <button
            key={n}
            type="button"
            data-sz={n}
            className={n === on ? 'on' : ''}
            onClick={() => {
              setV(String(n));
              setOn(n);
            }}
          >
            {n} ml
          </button>
        ))}
      </div>
      <label className="field-label" htmlFor="bt-ml">
        Or type it
      </label>
      <input
        id="bt-ml"
        className="lb-field"
        type="number"
        inputMode="numeric"
        min="100"
        max="5000"
        placeholder="For example 675"
        value={v}
        onChange={(e) => setV(e.target.value)}
      />
      <button
        className="lb-btn"
        id="bt-save"
        type="button"
        onClick={() => {
          const r = validateBottleSize(v);
          if (!r.ok) {
            toast(r.toast);
            return;
          }
          const o = bottleOpenOf(store.settings);
          patchSettings({ bottle: { size: r.size }, ...(o ? { bottleOpen: { ...o, size: r.size } } : {}) });
          ui.close('bottle');
          if (after && !bottleOpenOf(store.settings)) bottleStart();
          else toast(bottleSizeSavedToast(r.size));
        }}
      >
        {after ? 'Save and start the bottle' : 'Save'}
      </button>
    </div>
  );
}

function BottleFinish({ toSize }: { toSize: () => void }) {
  const o = bottleOpenOf(store.settings);
  const tot = (o && o.size) || bottleSize(store.settings);
  const [from, setFrom] = useState(() => hmOfMs(o ? o.start : Date.now() - 90 * 60000));
  const [to, setTo] = useState(() => hmOfMs(Date.now()));
  const [drank, setDrank] = useState(1);
  const [sure, setSure] = useState(false);
  // the Log button keeps its last text/state when the preview leaves it alone (old preview())
  const [btn, setBtn] = useState<{ text: string; disabled: boolean }>({ text: 'Log', disabled: false });
  const ml = bottleFracMl(tot, drank);
  const now = new Date();
  const pv = bottlePreview(ml, timeToMsToday(from, now), timeToMsToday(to, now), now.getTime(), getTodayKey(now));
  let shown = btn;
  if (pv.button !== null) shown = { text: pv.button, disabled: pv.disabled };
  else if (pv.disabled) shown = { text: btn.text, disabled: true };
  if (shown.text !== btn.text || shown.disabled !== btn.disabled) setBtn(shown);
  return (
    <div className="lb-card">
      <div className="bt-times">
        <label>
          <span>Started</span>
          <input id="bt-from" type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          <span>Finished</span>
          <input id="bt-to" type="time" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <div className="bt-sec">How much did you drink?</div>
      <div className="lb-chips bt-amt" id="bt-amt">
        {BOTTLE_FRACS.map((c) => (
          <button
            key={c[0]}
            type="button"
            data-frac={c[0]}
            className={c[0] === drank ? 'on' : ''}
            onClick={() => setDrank(c[0])}
          >
            {c[1]}
          </button>
        ))}
      </div>
      <p className="bt-prev" id="bt-prev">
        {pv.text}
      </p>
      <button
        className="lb-btn"
        id="bt-drank"
        type="button"
        disabled={shown.disabled}
        onClick={() => {
          const n2 = new Date();
          const a = timeToMsToday(from, n2);
          const z = timeToMsToday(to, n2);
          if (!bottleTimesOk(a, z, n2.getTime())) return;
          ui.close('bottle');
          bottleFinish(ml, a, z);
        }}
      >
        {shown.text}
      </button>
      <div className="bt-links">
        <button type="button" data-bt2="size" onClick={toSize}>
          Change bottle size
        </button>
        {o ? (
          <button
            type="button"
            data-bt2="drop"
            data-sure={sure ? '1' : undefined}
            onClick={() => {
              if (!sure) {
                setSure(true);
                return;
              }
              patchSettings({ bottleOpen: null });
              ui.close('bottle');
              toast(BOTTLE_DROP_TOAST);
            }}
          >
            {sure ? BOTTLE_DROP_CONFIRM : 'Drop this bottle'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
