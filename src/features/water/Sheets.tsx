// Small water sheets: Water sizes (#ws-modal), Change this button (#qk-modal), Water bottle (#bt-modal).
// Ports: old index.html Settings > Water sizes (3598-3620), quick button sheet (9950-9975),
// bottle sheet (8177-8240) and their static modals (3036-3041, 2121-2127).
import { useRef, useState } from 'react';
import { ui, useSheet } from '../../app/ui';
import { Button, Chip, Chips, Field, FormRow, Icon, SettingsGroup, SheetHead, haptic } from '../../components/kit';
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
import { bottleFinish, bottleStart, bottleStepDrank, patchSettings } from './actions';
import { WaterOverlay } from './WaterOverlay';
import './sheets.css';

// ---------- Settings > Water sizes ----------

export function WaterSizesSheet() {
  return (
    <WaterOverlay name="water-sizes" id="ws-modal" label="Water sizes" sheetClass="r5-sheet">
      <WaterSizesBody />
    </WaterOverlay>
  );
}
function WaterSizesBody() {
  const body = useRef<HTMLDivElement>(null);
  const u = waterUnits(store.settings);
  const [err, setErr] = useState('');
  const close = () => ui.close('water-sizes');
  const save = () => {
    const input: Record<string, string> = {};
    body.current?.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((i) => {
      input[i.dataset.k as string] = i.value;
    });
    const r = validateWaterSizes(input);
    body.current?.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((i) => {
      const n = Math.round(Number(i.value));
      i.setAttribute('aria-invalid', String(!(n >= 10 && n <= 2000)));
    });
    if (!r.ok) {
      setErr(r.toast);
      toast(r.toast);
      return;
    }
    patchSettings({ waterSizes: r.sizes });
    close();
    toast(r.toast);
  };
  return (
    <div id="ws-body" ref={body} className="r5-stack">
      <SheetHead title="Water sizes" closeLabel="Cancel" onClose={close} closeAttrs={{ 'data-ws': 'close' }} />
      <p className="r5-note">
        One glass, cup or katori, in ml. Used for new entries only. The bottle is set in My water bottle.
      </p>
      <SettingsGroup>
        {(
          [
            ['glass', 'drop'],
            ['cup', 'coffee'],
            ['katori', 'bowl'],
          ] as const
        ).map(([k, ic]) => (
          <FormRow key={k} icon={ic} color="var(--water)" label={k[0].toUpperCase() + k.slice(1)} tap>
            <input
              className="ds-input r4-input"
              type="number"
              inputMode="numeric"
              min="10"
              max="2000"
              step="10"
              data-k={k}
              defaultValue={u[k]}
              onChange={(e) => {
                e.target.removeAttribute('aria-invalid');
                setErr('');
              }}
            />
          </FormRow>
        ))}
      </SettingsGroup>
      {err ? (
        <p className="wa-err" role="alert">
          {err}
        </p>
      ) : null}
      <Button variant="primary" block data-ws="save" onClick={save}>
        Save
      </Button>
    </div>
  );
}

// ---------- Change this button (long press on a + button) ----------

export function QuickSheet() {
  return (
    <WaterOverlay name="water-quick" id="qk-modal" label="Change quick button" sheetClass="r5-sheet">
      <QuickBody />
    </WaterOverlay>
  );
}
function QuickBody() {
  const { arg } = useSheet<number>('water-quick');
  const idx = typeof arg === 'number' ? arg : 0;
  // live-ok: the value being edited in this sheet
  const [val, setVal] = useState(() => quickButtons(store.settings)[idx]);
  const close = () => ui.close('water-quick');
  return (
    <div id="qk-body" className="r5-stack">
      <SheetHead title="Change this button" closeLabel="Cancel" onClose={close} closeAttrs={{ 'data-qk': 'close' }} />
      <p className="r5-note">Set it to your own glass, cup or bottle, so one tap logs the right amount.</p>
      <div className="ds-stepper ws-stepper">
        <button type="button" data-qk="-" aria-label="Less" onClick={() => setVal(stepQuick(val, '-'))}>
          <Icon name="minus" />
        </button>
        <output>
          {val}
          <small> ml</small>
        </output>
        <button type="button" data-qk="+" aria-label="More" onClick={() => setVal(stepQuick(val, '+'))}>
          <Icon name="plus" />
        </button>
      </div>
      <Chips>
        {QK_PRESETS.map((v) => (
          <Chip
            key={v}
            variant="amount"
            data-v={v}
            className={v === val ? 'on' : ''}
            selected={v === val}
            onClick={() => setVal(v)}
          >
            {v}
          </Chip>
        ))}
      </Chips>
      <Button
        variant="primary"
        block
        data-qk="save"
        onClick={() => {
          const r = setQuickButton(store.settings, idx, val);
          patchSettings({ quickMl: r.quickMl });
          close();
          toast(r.toast);
        }}
      >
        Save
      </Button>
      <Button
        variant="ghost"
        block
        data-qk="reset"
        onClick={() => {
          patchSettings({ quickMl: DEF_Q.slice() });
          close();
          toast(QUICK_RESET_TOAST);
        }}
      >
        Reset all four to 100, 200, 250, 500
      </Button>
    </div>
  );
}

// ---------- My water bottle / Finish bottle ----------

export interface BottleArg {
  mode?: 'size' | 'finish' | 'step';
  after?: boolean;
  /** The step's planned amount ('step' mode). */
  ml?: number;
}

export function BottleSheet() {
  const { open, arg } = useSheet<BottleArg | 'size' | 'finish' | true>('bottle');
  // { mode, after } from the water view; 'size' / 'finish' from Settings > My water bottle and others
  const a: BottleArg = arg && typeof arg === 'object' ? arg : arg === 'size' || arg === 'finish' ? { mode: arg } : {};
  const [mode, setMode] = useState<{ m: 'size' | 'finish' | 'step'; after: boolean; arg: unknown }>({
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
    <WaterOverlay name="bottle" id="bt-modal" label="Water bottle" sheetClass="r5-sheet">
      <div id="bt-body" className="r5-stack">
        <SheetHead
          title={cur.m === 'size' ? 'My water bottle' : cur.m === 'step' ? 'How much did you drink?' : 'Finish bottle'}
          titleId="bt-title"
          closeId="bt-close"
          onClose={close}
        />
        {cur.m === 'size' ? (
          <BottleSize after={cur.after} />
        ) : cur.m === 'step' ? (
          <BottleStepAmount ml={a.ml || 100} />
        ) : (
          <BottleFinish toSize={() => setMode({ m: 'size', after: false, arg })} />
        )}
      </div>
    </WaterOverlay>
  );
}

function BottleStepAmount({ ml }: { ml: number }) {
  const [v, setV] = useState(String(ml));
  const opts = Array.from(new Set([Math.max(5, Math.round(ml / 2 / 5) * 5), ml, Math.round((ml * 1.5) / 5) * 5]));
  const n = Math.round(+v);
  return (
    <>
      <p className="r5-note">The plan said {ml} ml. Pick what you really drank.</p>
      <Chips>
        {opts.map((o) => (
          <Chip
            key={o}
            variant="amount"
            className={+v === o ? 'on' : ''}
            selected={+v === o}
            onClick={() => setV(String(o))}
          >
            {o} ml
          </Chip>
        ))}
      </Chips>
      <Field
        label="Or type it"
        id="bs-ml"
        type="number"
        inputMode="numeric"
        min="5"
        max="1500"
        value={v}
        onChange={(e) => setV(e.target.value)}
      />
      {n >= 5 && n <= 1500 ? null : (
        <p className="wa-err" id="bs-why" role="status">
          Type 5 to 1500 ml to log.
        </p>
      )}
      <Button
        variant="primary"
        block
        id="bs-log"
        disabled={!(n >= 5 && n <= 1500)}
        onClick={() => {
          ui.close('bottle');
          bottleStepDrank(n);
        }}
      >
        Log {n >= 5 ? n : ''} ml
      </Button>
    </>
  );
}

function BottleSize({ after }: { after: boolean }) {
  const s = bottleSize(store.settings);
  const [v, setV] = useState(s ? String(s) : '');
  const [on, setOn] = useState(s);
  const [err, setErr] = useState('');
  return (
    <>
      <p className="r5-note">How much does your bottle hold? Use the size printed on it.</p>
      <Chips>
        {BOTTLE_SIZES.map((n) => (
          <Chip
            key={n}
            variant="amount"
            data-sz={n}
            className={n === on ? 'on' : ''}
            selected={n === on}
            onClick={() => {
              setV(String(n));
              setOn(n);
              setErr('');
            }}
          >
            {n} ml
          </Chip>
        ))}
      </Chips>
      <Field
        label="Or type it"
        id="bt-ml"
        type="number"
        inputMode="numeric"
        min="100"
        max="5000"
        placeholder="For example 675"
        value={v}
        aria-invalid={!!err}
        onChange={(e) => {
          setV(e.target.value);
          setErr('');
        }}
      />
      {err ? (
        <p className="wa-err" role="alert">
          {err}
        </p>
      ) : null}
      <Button
        variant="primary"
        block
        id="bt-save"
        onClick={() => {
          const r = validateBottleSize(v);
          if (!r.ok) {
            setErr(r.toast);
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
      </Button>
    </>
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
    <>
      <div className="ws-two">
        <Field label="Started" id="bt-from" type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field label="Finished" id="bt-to" type="time" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      <h3 className="ds-group-title ws-sec">How much did you drink?</h3>
      <Chips id="bt-amt">
        {BOTTLE_FRACS.map((c) => (
          <Chip
            key={c[0]}
            variant="amount"
            data-frac={c[0]}
            className={c[0] === drank ? 'on' : ''}
            selected={c[0] === drank}
            onClick={() => setDrank(c[0])}
          >
            {c[1]}
          </Chip>
        ))}
      </Chips>
      <p className="r5-note" id="bt-prev">
        {pv.text}
      </p>
      <Button
        variant="primary"
        block
        id="bt-drank"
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
      </Button>
      <div className="r5-row ws-links">
        <Button variant="ghost" data-bt2="size" onClick={toSize}>
          Change bottle size
        </Button>
        {o ? (
          <Button
            variant="ghost"
            data-bt2="drop"
            data-sure={sure ? '1' : undefined}
            onClick={() => {
              if (!sure) {
                haptic('warn');
                setSure(true);
                return;
              }
              patchSettings({ bottleOpen: null });
              ui.close('bottle');
              toast(BOTTLE_DROP_TOAST);
            }}
          >
            {sure ? BOTTLE_DROP_CONFIRM : 'Drop this bottle'}
          </Button>
        ) : null}
      </div>
    </>
  );
}
