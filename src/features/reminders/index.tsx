// Settings > Reminders sheet ('reminders'): alerts on this phone, test alert, water plan row, the older water
// reminders (Smart / 1h / 2h / 3h) and your own reminders (add, tap to edit, on/off, days, delete twice).
// Ports #rem-modal (old index.html 3068-3098) and its handlers in the reminders block (6636-6840).
// This layer is always mounted (Screens.tsx mounts SettingsPage only while the Settings tab shows), so it also
// hosts the Settings sheets (theme, backup, AI, categories) and the settings background effects.
import { useEffect, useRef, useState } from 'react';
import { cloud } from '../../app/cloud';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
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
  subscribedHere,
  TEST_ALERT,
  VAPID_PUB,
  wpRowText,
} from '../../lib/reminders';
import { KEYS } from '../../lib/storage/keys';
import { lsDel, lsGet, lsSet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { CustomReminder } from '../../lib/storage/types';
import { wpIsOn } from '../../lib/waterPlan/v1/diary';
import { buzz, useSettingsEffects } from '../settings/effects';
import { SettingsSheets } from '../settings/sheets';

function notifPermission(): string | null {
  return typeof Notification !== 'undefined' ? Notification.permission : null;
}

/** Old R() + save(): write the reminders part of the settings. */
function saveRem(water: { on: boolean; mode: string }, custom: CustomReminder[]): void {
  store.settings = { ...store.settings, reminders: { ...(store.settings.reminders || {}), water, custom } };
  store.saveSettings();
  // TODO(Phase 5): old schedSoon() pushed the next 30 h of alerts (buildSchedule) 4 s after each change.
}

// ---------- alerts on this phone ----------
// TODO(Phase 5): native LocalNotifications (permissions, exact alarms, channels, scheduling) and the web
// schedule push to the `reminders` table. The service worker (sw.js) is not ported yet, so on web the switch
// can only subscribe through an already registered worker; otherwise it says it could not turn alerts on.
async function enablePush(): Promise<boolean> {
  if (isNative()) {
    // TODO(Phase 5): LocalNotifications.requestPermissions (PUSH_TOASTS.nativeBlocked when denied), then schedule.
    toast(PUSH_TOASTS.failed);
    return false;
  }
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
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) throw new Error('no service worker');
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
    lsSet(KEYS.push, '1');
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
  lsDel(KEYS.push);
}

async function testAlert(): Promise<void> {
  if (isNative()) {
    // TODO(Phase 5): LocalNotifications.schedule id 9999 in 2 s, then toast(PUSH_TOASTS.testSoon).
    toast(PUSH_TOASTS.testFailed);
    return;
  }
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
    <div className="rem-days" id={id}>
      {DAY_BUTTONS.map(([d, l]) =>
        edit ? (
          <button
            key={d}
            type="button"
            data-ed={d}
            className={picked[d] ? 'on' : ''}
            aria-label={DN3[d]}
            onClick={() => onToggle(d)}
          >
            {l}
          </button>
        ) : (
          <button key={d} type="button" data-d={d} className={picked[d] ? 'on' : undefined} onClick={() => onToggle(d)}>
            {l}
          </button>
        ),
      )}
    </div>
  );
}

function DeleteButton({ id, onDelete }: { id: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <button
      type="button"
      className="del"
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
    </button>
  );
}

function EditRow({ x, onDone }: { x: CustomReminder; onDone: () => void }) {
  const [days, setDays] = useState<Record<string, boolean>>(() => {
    const o: Record<string, boolean> = {};
    (x.days || []).forEach((d) => (o[d] = true));
    return o;
  });
  const labelRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    labelRef.current?.focus();
  }, []);
  const save = () => {
    const r = remSettings(store.settings);
    const res = saveReminder(r.custom, x.id, labelRef.current?.value || '', timeRef.current?.value || '', pickedDays(days));
    if (!res.ok) {
      toast(res.toast);
      return;
    }
    onDone();
    saveRem(r.water, res.list);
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
    <div className="rem-item editing" data-id={x.id}>
      <div className="rem-edit">
        <input
          id="re-label"
          className="set-input"
          type="text"
          maxLength={40}
          defaultValue={x.label}
          autoComplete="off"
          aria-label="Reminder name"
          ref={labelRef}
        />
        <input id="re-time" className="set-input" type="time" defaultValue={x.time} aria-label="Time" ref={timeRef} />
        <DayButtons id="re-days" edit picked={days} onToggle={(d) => setDays({ ...days, [d]: !days[d] })} />
        <p className="set-note" style={{ margin: 0 }}>
          Pick the days, or leave all off for every day.
        </p>
        <div className="rem-edit-btns">
          <button type="button" className="save" data-save={x.id} onClick={save}>
            Save
          </button>
          <button type="button" data-cancel="1" onClick={onDone}>
            Cancel
          </button>
          <DeleteButton id={x.id} onDelete={del} />
        </div>
      </div>
    </div>
  );
}

function ReminderRow({ x, now, onEdit }: { x: CustomReminder; now: Date; onEdit: () => void }) {
  const on = x.on !== false;
  const nx = on ? nextFire(x, now) : '';
  return (
    <div
      className={'rem-item tap' + (on ? '' : ' off')}
      data-id={x.id}
      role="button"
      tabIndex={0}
      aria-label={'Edit reminder ' + x.label}
      onClick={(e) => {
        if ((e.target as Element).closest('.switch')) return;
        onEdit();
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          onEdit();
        }
      }}
    >
      <b>{x.time}</b>
      <span>
        {x.label}
        {x.src === 'ai' ? <i className="rem-tag">AI</i> : null}
        <small>
          {daysText(x)}
          {nx ? (
            <>
              {' · '}
              <span className="rem-next" style={{ display: 'inline' }}>
                next {nx}
              </span>
            </>
          ) : (
            ' · off'
          )}
        </small>
      </span>
      <label className="switch">
        <input
          type="checkbox"
          data-t={x.id}
          checked={on}
          aria-label="Turn on or off"
          onChange={(e) => {
            const r = remSettings(store.settings);
            saveRem(r.water, setReminderOn(r.custom, x.id, e.currentTarget.checked));
          }}
        />
        <span></span>
      </label>
      <svg className="rem-chev" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m9 18 6-6-6-6" />
      </svg>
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

  const settings = s.settings;
  const r = remSettings(settings);
  const now = new Date();
  const wpOn = wpIsOn(settings);
  const mode = r.water.mode || 'smart';
  const plan = modeGap(schedContext(settings, s.data, now, s.waterTarget), mode);
  const items = sortedReminders(r.custom);

  const add = () => {
    const cur = remSettings(store.settings);
    const res = addReminder(cur.custom, labelRef.current?.value || '', timeRef.current?.value || '', pickedDays(days));
    if (!res.ok) {
      toast(res.toast);
      return;
    }
    saveRem(cur.water, res.list);
    if (labelRef.current) labelRef.current.value = '';
    setDays({});
    toast(res.toast);
  };

  return (
    <>
      <div className="chat-head">
        <h2 className="sheet-title">Reminders</h2>
        <div className="chat-head-btns">
          <button id="rem-close" onClick={() => ui.close('reminders')}>
            Done
          </button>
        </div>
      </div>
      <div className="set-group">
        <div className="set-label">This phone</div>
        <div className="set-row">
          <span className="set-name">Alerts on this phone</span>
          <label className="switch">
            <input
              type="checkbox"
              id="rem-push"
              checked={pushOn}
              onChange={async (e) => {
                const on = e.currentTarget.checked;
                setPushOn(on);
                if (on) setPushOn(await enablePush());
                else await disablePush();
              }}
            />
            <span></span>
          </label>
        </div>
        <p className="set-note" id="rem-push-note">
          Reminders can reach you even when the app is closed.
        </p>
        <button className="set-row set-link" id="rem-test" type="button" onClick={() => void testAlert()}>
          <span className="set-name">Send a test alert</span>
          <span className="set-val">Now</span>
        </button>
      </div>
      <div className="set-group">
        <div className="set-label">Water</div>
        <button
          className="set-row set-link"
          id="rem-wp-row"
          type="button"
          onClick={() => {
            ui.close('reminders');
            ui.open('water-plan');
          }}
        >
          <span className="set-name">Water plan</span>
          <span className="set-val" id="rem-wp-val">
            {wpRowText(wpOn, settings.waterPlan as { remind?: string; gap?: number } | undefined)}
          </span>
        </button>
        <div id="rem-water-old" hidden={wpOn}>
          <div className="set-row">
            <span className="set-name">Water reminders</span>
            <label className="switch">
              <input
                type="checkbox"
                id="rem-water"
                checked={r.water.on !== false}
                onChange={(e) => saveRem({ ...r.water, on: e.currentTarget.checked }, r.custom)}
              />
              <span></span>
            </label>
          </div>
          <div className="set-name" style={{ margin: '8px 4px 6px' }}>
            How often
          </div>
          <div className="seg" id="rem-mode">
            {MODES.map(([m, l]) => (
              <button
                key={m}
                type="button"
                data-m={m}
                className={m === mode ? 'on' : undefined}
                onClick={() => saveRem({ ...r.water, mode: m }, r.custom)}
              >
                {l}
              </button>
            ))}
          </div>
          <p className="set-note" id="rem-smart-note">
            {smartNote(mode, plan)}
          </p>
        </div>
      </div>
      <div className="set-group">
        <div className="set-label">Your own reminders</div>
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
            <p className="set-note">{EMPTY_LIST}</p>
          )}
        </div>
        <div className="rem-add">
          <input
            id="rem-label"
            className="set-input"
            type="text"
            maxLength={40}
            placeholder="What to remind (for example: take vitamins)"
            autoComplete="off"
            ref={labelRef}
          />
          <div className="rem-add-row">
            <input id="rem-time" className="set-input" type="time" defaultValue="09:00" ref={timeRef} />
            <button className="adm-btn main" id="rem-add" type="button" onClick={add}>
              Add
            </button>
          </div>
          <DayButtons id="rem-days" picked={days} onToggle={(d) => setDays({ ...days, [d]: !days[d] })} />
          <p className="set-note">Pick the days, or leave all off for every day.</p>
        </div>
      </div>
    </>
  );
}

export function RemindersSheet() {
  return (
    <Overlay name="reminders" id="rem-modal" label="Reminders" sheetClass="settings-sheet">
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
      <SettingsSheets />
    </>
  );
}
