// Settings > Reminders sheet ('reminders'): alerts on this phone, test alert, water plan row, the older water
// reminders (Smart / 1h / 2h / 3h) and your own reminders (add, tap to edit, on/off, days, delete twice).
// Ports #rem-modal (old index.html 3068-3098) and its handlers in the reminders block (6636-6840).
// This layer is always mounted (Screens.tsx mounts SettingsPage only while the Settings tab shows), so it also
// hosts the Settings sheets (theme, backup, AI, categories) and the settings background effects.
import { useEffect, useRef, useState } from 'react';
import { cloud } from '../../app/cloud';
import { nativeAlertsOff, nativeAlertsOn, nativeTestAlert, schedSoon, webAlertsOn } from '../../app/native';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Button, Chip, Chips, haptic, Icon, SettingsGroup, SettingsRow, Switch } from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { isNative } from '../../lib/native/platform';
import {
  addReminder,
  b64ToBytes,
  DAY_BUTTONS,
  daysText,
  DELETE_ARM_MS,
  deleteReminder,
  DN3,
  EMPTY_LIST,
  mealFire,
  mealGapText,
  mealLinkOf,
  mealOf,
  mealPlannedHHMM,
  mealReason,
  modeGap,
  nextFire,
  pickedDays,
  PUSH_TOASTS,
  pushChecked,
  remSettings,
  saveReminder,
  schedContext,
  setReminderOn,
  smartNote,
  sortedReminders,
  stripMeal,
  subscribedHere,
  TEST_ALERT,
  VAPID_PUB,
  wpRowText,
  type MealLink,
} from '../../lib/reminders';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { CustomReminder } from '../../lib/storage/types';
import { wpIsOn } from '../../lib/waterPlan/v1/diary';
import { buzz, useSettingsEffects } from '../settings/effects';
import { AttrSeg, DoneHead as SheetHead, Field, FormRow, Note } from '../../components/kit';
import { MealPick } from './MealPick';
import { PhoneSetup } from './PhoneSetup';
import { AlertsSheet, FullScreenAsk } from './Alerts';
import { HealthCards } from './Health';
import { alertsSummary, kindStyle, STYLE_LABEL } from '../../lib/reminders/alerts';
export { MealPick };
import { SettingsSheets } from '../settings/sheets';
import { setSettings, setPref } from '../../app/actions';

function notifPermission(): string | null {
  return typeof Notification !== 'undefined' ? Notification.permission : null;
}

/** Old R() + save(): write the reminders part of the settings. */
function saveRem(water: { on: boolean; mode: string }, custom: CustomReminder[]): void {
  setSettings({ ...store.settings, reminders: { ...(store.settings.reminders || {}), water, custom } });
  schedSoon();
}

// ---------- alerts on this phone ----------
// In the app: local notifications on the phone (src/app/native.ts). On web: a push subscription through the
// service worker (public/sw.js, registered by src/app/pwa.ts), then the next alerts go to the `reminders` table
// (startWebAlerts / webAlertsOn in src/app/native.ts).
async function enablePush(): Promise<boolean> {
  if (isNative()) return nativeAlertsOn();
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || typeof Notification === 'undefined') {
    toast(PUSH_TOASTS.noBrowser);
    return false;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    toast(PUSH_TOASTS.webBlocked);
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub)
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64ToBytes(VAPID_PUB) as BufferSource,
      });
    const j = sub.toJSON();
    const sb = cloud.client();
    const me = cloud.me;
    if (!sb || !me || !j.keys) throw new Error('not signed in');
    const r = await sb.from('push_subscriptions').upsert(
      {
        endpoint: j.endpoint,
        user_id: me.uid,
        p256dh: j.keys.p256dh,
        auth: j.keys.auth,
        ua: navigator.userAgent.slice(0, 120),
      },
      { onConflict: 'endpoint' },
    );
    if (r.error) throw r.error;
    setPref(KEYS.push, '1');
    void webAlertsOn();
    return true;
  } catch {
    toast(PUSH_TOASTS.failed);
    return false;
  }
}

async function disablePush(): Promise<void> {
  if (!isNative() && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const sb = cloud.client();
      if (sub) {
        const ep = sub.endpoint;
        await sub.unsubscribe();
        if (sb) await sb.from('push_subscriptions').delete().eq('endpoint', ep);
      }
      if (sb && cloud.me)
        await sb.from('reminders').delete().eq('user_id', cloud.me.uid).eq('kind', 'sched').eq('sent', false);
    } catch {
      /* ignore, like the old code */
    }
  }
  setPref(KEYS.push, null);
  if (isNative()) await nativeAlertsOff();
}

async function testAlert(): Promise<void> {
  if (isNative()) return nativeTestAlert();
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (notifPermission() !== 'granted') {
      toast(PUSH_TOASTS.turnOnFirst);
      return;
    }
    if (!reg) throw new Error('no service worker');
    await reg.showNotification(TEST_ALERT.title, {
      body: TEST_ALERT.body,
      icon: 'icon-192.png',
      badge: 'badge-96.png',
      tag: 'test',
    });
  } catch {
    toast(PUSH_TOASTS.testFailed);
  }
}

// ---------- rows ----------

function DayButtons({
  id,
  picked,
  onToggle,
  edit,
}: {
  id: string;
  picked: Record<string, boolean>;
  onToggle: (d: number) => void;
  edit?: boolean;
}) {
  return (
    <Chips id={id} className="r4-days">
      {DAY_BUTTONS.map(([d, l]) => {
        const on = !!picked[d];
        const attr = edit ? { 'data-ed': d } : { 'data-d': d };
        return (
          <Chip
            key={d}
            className={on ? 'on' : undefined}
            selected={on}
            aria-label={DN3[d]}
            onClick={() => onToggle(d)}
            {...attr}
          >
            {l}
          </Chip>
        );
      })}
    </Chips>
  );
}

function DeleteButton({ id, onDelete }: { id: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <Button
      variant="danger"
      haptic={sure ? 'warn' : 'tap'}
      data-del={id}
      data-sure={sure ? '1' : ''}
      onClick={() => {
        if (!sure) {
          setSure(true);
          t.current = setTimeout(() => setSure(false), DELETE_ARM_MS);
          return;
        }
        onDelete();
      }}
    >
      {sure ? 'Tap again' : 'Delete'}
    </Button>
  );
}

/** A reminder's own alert style: "Default" follows Settings > Alerts > Reminders. */
export type AlertPickValue = 'default' | 'call' | 'normal';
function AlertPick({
  id,
  value,
  onChange,
}: {
  id: string;
  value: AlertPickValue;
  onChange: (v: AlertPickValue) => void;
}) {
  const def = STYLE_LABEL[kindStyle(store.settings, 'reminder')];
  return (
    <div className="r4-alert">
      <h3 className="r4-h3" id={id + '-h'}>
        Alert
      </h3>
      <AttrSeg
        id={id}
        labelledBy={id + '-h'}
        value={value}
        options={[
          { value: 'default', label: 'Default (' + def + ')', attrs: { 'data-a': 'default' } },
          { value: 'call', label: 'Call-like', attrs: { 'data-a': 'call' } },
          { value: 'normal', label: 'Normal', attrs: { 'data-a': 'normal' } },
        ]}
        onChange={(v) => onChange(v as AlertPickValue)}
      />
    </div>
  );
}
/** Put the picked style on a reminder in the list (default = no own choice). */
export function withAlert(list: CustomReminder[], id: string, a: AlertPickValue): CustomReminder[] {
  return list.map((x) => {
    if (x.id !== id) return x;
    const n: CustomReminder = { ...x };
    if (a === 'default') delete n.alert;
    else n.alert = a;
    return n;
  });
}

function EditRow({ x, onDone }: { x: CustomReminder; onDone: () => void }) {
  const [days, setDays] = useState<Record<string, boolean>>(() => {
    const o: Record<string, boolean> = {};
    (x.days || []).forEach((d) => (o[d] = true));
    return o;
  });
  const labelRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState<MealLink | null>(() => mealOf(x));
  const [alert, setAlert] = useState<AlertPickValue>(() => x.alert || 'default');
  useEffect(() => {
    labelRef.current?.focus();
  }, []);
  const save = () => {
    const r = remSettings(store.settings);
    const res = saveReminder(
      r.custom,
      x.id,
      labelRef.current?.value || '',
      link ? mealPlannedHHMM(link, store.settings) : timeRef.current?.value || '',
      pickedDays(days),
      link,
    );
    if (!res.ok) {
      toast(res.toast);
      return;
    }
    onDone();
    saveRem(r.water, withAlert(res.list, x.id, alert));
    toast(res.toast);
    buzz(10);
  };
  const del = () => {
    const r = remSettings(store.settings);
    const res = deleteReminder(r.custom, x.id);
    onDone();
    saveRem(r.water, res.list);
    toast(res.toast);
  };
  return (
    <div className="r4-edit" data-id={x.id}>
      <Field
        id="re-label"
        label="Reminder name"
        type="text"
        maxLength={40}
        defaultValue={x.label}
        autoComplete="off"
        inputRef={labelRef}
      />
      {link ? (
        <>
          <MealPick id="re-meal" link={link} onChange={setLink} />
          <Button variant="ghost" data-meal-off="1" onClick={() => setLink(null)}>
            Use a clock time instead
          </Button>
        </>
      ) : (
        <Field id="re-time" label="Time" type="time" defaultValue={x.time} inputRef={timeRef} />
      )}
      <DayButtons id="re-days" edit picked={days} onToggle={(d) => setDays({ ...days, [d]: !days[d] })} />
      <Note>Pick the days, or leave all off for every day.</Note>
      <AlertPick id="re-alert" value={alert} onChange={setAlert} />
      <div className="r4-edit-btns">
        <Button variant="outline" data-save={x.id} haptic="success" onClick={save}>
          Save
        </Button>
        <Button variant="ghost" data-cancel="1" onClick={onDone}>
          Cancel
        </Button>
        <DeleteButton id={x.id} onDelete={del} />
      </div>
    </div>
  );
}

function ReminderRow({ x, now, onEdit }: { x: CustomReminder; now: Date; onEdit: () => void }) {
  const on = x.on !== false;
  const ml = mealOf(x);
  const time = ml ? mealPlannedHHMM(ml, store.settings) : x.time;
  const nx = on ? nextFire({ ...x, time }, now) : '';
  // a meal-linked one: today's line moves with the meal ("After lunch · moved to 13:52")
  const f = ml && on ? mealFire(ml, store.data, store.settings, now, 0) : null;
  const why = ml ? (f ? mealReason(ml, f) : mealGapText(ml)) : '';
  return (
    <div
      className={'r4-rem' + (on ? '' : ' off')}
      data-id={x.id}
      role="button"
      tabIndex={0}
      aria-label={'Edit reminder ' + x.label}
      onClick={(e) => {
        if ((e.target as Element).closest('.ds-switch')) return;
        haptic('tap');
        onEdit();
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          onEdit();
        }
      }}
    >
      <b>{time}</b>
      <span className="r4-rem-main">
        {x.label}
        {x.src === 'ai' ? <i className="r4-ai-tag">AI</i> : null}
        <small>
          {why ? (
            <span className="r4-meal-why" data-meal-why={f ? f.state : 'off'}>
              {why.charAt(0).toUpperCase() + why.slice(1) + ' · '}
            </span>
          ) : null}
          {daysText(x)}
          {nx ? ' · next ' + nx : ' · off'}
        </small>
      </span>
      <Switch
        label="Turn on or off"
        checked={on}
        onChange={(v) => {
          const r = remSettings(store.settings);
          saveRem(r.water, setReminderOn(r.custom, x.id, v));
        }}
      />
      <Icon name="caret-right" size="sm" />
    </div>
  );
}

const MODES: readonly (readonly [string, string])[] = [
  ['smart', 'Smart'],
  ['60', '1h'],
  ['120', '2h'],
  ['180', '3h'],
];

/** Sheet body; mounted on each open (old drawRem), so the edit row and the push switch start fresh. */
function RemindersBody() {
  const s = useStore();
  const [editId, setEditId] = useState('');
  const [days, setDays] = useState<Record<string, boolean>>({});
  const [pushOn, setPushOn] = useState(() =>
    pushChecked(subscribedHere(lsGet(KEYS.push)), isNative(), notifPermission()),
  );
  const labelRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  // opened from + (ui.open('reminders', 'add')): go straight to the add form; from More it opens at the top
  const addFirst = ui.arg('reminders') === 'add';
  useEffect(() => {
    if (!addFirst) return;
    const t = setTimeout(() => {
      labelRef.current?.scrollIntoView({ block: 'center' });
      labelRef.current?.focus({ preventScroll: true });
    }, 320);
    return () => clearTimeout(t);
  }, [addFirst]);
  // "vitamin D after lunch": linked to a meal, picked below instead of a clock time
  const [link, setLink] = useState<MealLink | null>(null);
  const [linkFrom, setLinkFrom] = useState('');
  const [alert, setAlert] = useState<AlertPickValue>('default');

  const settings = s.settings;
  const r = remSettings(settings);
  const now = new Date();
  const wpOn = wpIsOn(settings);
  const mode = r.water.mode || 'smart';
  const plan = modeGap(schedContext(settings, s.data, now, s.waterTarget), mode);
  const items = sortedReminders(r.custom);

  const add = () => {
    const cur = remSettings(store.settings);
    const raw = labelRef.current?.value || '';
    const res = link
      ? addReminder(
          cur.custom,
          stripMeal(raw) || raw,
          mealPlannedHHMM(link, store.settings),
          pickedDays(days),
          Date.now(),
          link,
        )
      : addReminder(cur.custom, raw, timeRef.current?.value || '', pickedDays(days));
    if (!res.ok) {
      toast(res.toast);
      return;
    }
    const added = res.list[res.list.length - 1];
    saveRem(cur.water, added ? withAlert(res.list, added.id, alert) : res.list);
    if (labelRef.current) labelRef.current.value = '';
    setDays({});
    setAlert('default');
    setLink(null);
    setLinkFrom('');
    toast(link ? 'Reminder added, ' + mealGapText(link) : res.toast);
  };

  return (
    <>
      <SheetHead title="Reminders" doneId="rem-close" onDone={() => ui.close('reminders')} />
      <HealthCards where="reminders" />
      <SettingsGroup title="This phone">
        <FormRow icon="bell" color="var(--cat-meds)" label="Alerts on this phone" tap>
          <Switch
            as="span"
            id="rem-push"
            label="Alerts on this phone"
            checked={pushOn}
            onChange={async (on) => {
              setPushOn(on);
              if (on) setPushOn(await enablePush());
              else await disablePush();
            }}
          />
        </FormRow>
        <Note id="rem-push-note">Reminders can reach you even when the app is closed.</Note>
        <SettingsRow
          id="rem-test"
          icon="send"
          color="var(--accent)"
          label="Send a test alert"
          value="Now"
          chevron={false}
          onClick={() => void testAlert()}
        />
        <SettingsRow
          id="rem-alerts-row"
          icon="bell"
          color="var(--cat-meds)"
          label="Alerts"
          value={<span id="rem-alerts-val">{alertsSummary(settings)}</span>}
          onClick={() => {
            ui.close('reminders');
            ui.open('alerts');
          }}
        />
      </SettingsGroup>
      {isNative() && <PhoneSetup />}
      <SettingsGroup title="Water">
        <SettingsRow
          id="rem-wp-row"
          icon="drop"
          color="var(--cat-water)"
          label="Water plan"
          value={
            <span id="rem-wp-val">
              {wpRowText(wpOn, settings.waterPlan as { remind?: string; gap?: number } | undefined)}
            </span>
          }
          onClick={() => {
            ui.close('reminders');
            ui.open('water-plan');
          }}
        />
        <div id="rem-water-old" hidden={wpOn}>
          <FormRow icon="bell" color="var(--cat-water)" label="Water reminders" tap>
            <Switch
              as="span"
              id="rem-water"
              label="Water reminders"
              checked={r.water.on !== false}
              onChange={(on) => saveRem({ ...r.water, on }, r.custom)}
            />
          </FormRow>
          <div className="r4-add">
            <h3 className="r4-h3" id="rem-mode-h">
              How often
            </h3>
            <AttrSeg
              id="rem-mode"
              labelledBy="rem-mode-h"
              value={mode}
              options={MODES.map(([m, l]) => ({ value: m, label: l, attrs: { 'data-m': m } }))}
              onChange={(m) => saveRem({ ...r.water, mode: m }, r.custom)}
            />
          </div>
          <Note id="rem-smart-note">{smartNote(mode, plan)}</Note>
        </div>
      </SettingsGroup>
      <SettingsGroup title="Your own reminders">
        <div id="rem-list">
          {items.length ? (
            items.map((x) =>
              x.id === editId ? (
                <EditRow key={x.id} x={x} onDone={() => setEditId('')} />
              ) : (
                <ReminderRow key={x.id} x={x} now={now} onEdit={() => setEditId(x.id)} />
              ),
            )
          ) : (
            <Note>{EMPTY_LIST}</Note>
          )}
        </div>
      </SettingsGroup>
      <SettingsGroup title="Add a reminder">
        <div className="r4-add">
          <Field
            id="rem-label"
            label="What to remind"
            type="text"
            maxLength={40}
            placeholder="For example: take vitamins"
            autoComplete="off"
            inputRef={labelRef}
            onChange={(e) => {
              // meal words ("after lunch") pick the meal; other words later do not undo a pick made by hand
              const l = mealLinkOf(e.currentTarget.value, store.settings, new Date());
              const key = l ? l.meal + l.rel + l.gap : '';
              if (key !== linkFrom) {
                setLink(l);
                setLinkFrom(key);
              }
            }}
          />
          {link ? <MealPick id="rem-meal" link={link} onChange={setLink} /> : null}
          <div className="r4-add-row">
            {link ? null : (
              <input
                id="rem-time"
                className="ds-input"
                type="time"
                defaultValue="09:00"
                aria-label="Time"
                ref={timeRef}
              />
            )}
            <Button variant="primary" id="rem-add" icon="plus" haptic="success" onClick={add}>
              Add
            </Button>
          </div>
          <DayButtons id="rem-days" picked={days} onToggle={(d) => setDays({ ...days, [d]: !days[d] })} />
          <Note>Pick the days, or leave all off for every day.</Note>
          <AlertPick id="rem-alert" value={alert} onChange={setAlert} />
        </div>
      </SettingsGroup>
    </>
  );
}

export function RemindersSheet() {
  return (
    <Overlay name="reminders" id="rem-modal" label="Reminders" sheetClass="r4-sheet">
      <RemindersBody />
    </Overlay>
  );
}

/** Always mounted: the reminders sheet, the Settings sheets and the settings background effects. */
export function RemindersLayer() {
  useSettingsEffects();
  return (
    <>
      <RemindersSheet />
      <AlertsSheet />
      <FullScreenAsk />
      <SettingsSheets />
    </>
  );
}
