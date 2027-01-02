// Sheets opened from Settings: Theme ('theme'), Backup and restore ('backup'), AI settings ('ai-settings') and
// Categories ('categories'). Ports the old modals #theme-modal (~2179, JS ~5844-5866), #backup-modal (~2026,
// JS ~5535-5596 and ~5719-5745), #ai-modal (~2041, JS ~5784-5795, ~6364-6384 and the ai-v2 settings ~12256-12290)
// and #cats-modal (~2271, JS ~5976-6035). Always mounted (from the reminders layer), so any feature can open them.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { readLook } from '../../app/body';
import { LoadBoundary } from '../../app/LoadBoundary';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Button, haptic, Icon, SettingsGroup, showToast, Switch } from '../../components/kit';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { startActivity } from '../../lib/activity';
import { AiClient } from '../../lib/ai/client';
import { AI_TONES, toneOf, type ToneId } from '../../lib/ai/tone';
import {
  BACKUP_TEXTS,
  backupFileName,
  buildBackup,
  importConfirmText,
  mergeBackup,
  readBackup,
  restoreCategories,
  storageStatusText,
} from '../../lib/backup/backup';
import { CUSTOM_COLORS, FALLBACK_CAT_COLOR } from '../../lib/categories/base';
import { categoryState } from '../../lib/categories/categories';
import {
  addCat,
  deleteCat,
  deleteConfirmText,
  nameTaken,
  renameCat,
  setCatHidden,
} from '../../lib/settings/categoriesEdit';
import {
  aiMoreModel,
  aiStatusText,
  EXPORT_SAVED,
  applyAiSwitch,
  diagCallLine,
  diagLines,
  type AiSwitchId,
  type AiSwitchRow,
  type DiagLine,
} from '../../lib/settings/settings';
import { WORLD_OPTIONS, worldOf, type WorldId } from '../../lib/settings/look';
import { effectiveTheme, keptWorld, storedTheme, THEME_OPTIONS } from '../../lib/settings/theme';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { isNative } from '../../lib/native/platform';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { getTodayKey } from '../../lib/time/day';
import { switchWorld } from '../worlds/picker/switch';
import { backupNow, backupPlugin, readBackupFile, refreshBackups, useBackups } from '../../app/backup';
import { backupLabel, backupSize, WEEKLY_TEXTS } from '../../lib/backup/weekly';
import { DoneHead as SheetHead, Field } from '../../components/kit';
import { setData, setDataAndSettings, setSettings } from '../../app/actions';

const saveSettings = (next: Settings) => {
  setSettings(next);
};

// ---------- Theme ----------

/** The five moving bands (new look). Its pictures and code come only when the sheet opens. */
const WorldPicker = lazy(() => import('../worlds/picker'));

/** One row per theme (previous design), or per world when the picker itself could not load. */
function ThemeRows({
  options,
  cur,
  onPick,
}: {
  options: ReadonlyArray<{ id: WorldId; name: string; sub: string }>;
  cur: WorldId;
  onPick: (id: WorldId) => void;
}) {
  return (
    <div className="r4-stack">
      {options.map((t) => (
        <button
          key={t.id}
          type="button"
          className={'r4-theme-opt' + (cur === t.id ? ' on' : '')}
          data-theme={t.id}
          aria-pressed={cur === t.id}
          onClick={() => onPick(t.id)}
        >
          <span className="r4-dot" data-theme={t.id}></span>
          <span>
            <b>{t.name}</b>
            <small>{t.sub}</small>
          </span>
          <span className="r4-pick">
            <Icon name="check-circle" fill />
          </span>
        </button>
      ))}
    </div>
  );
}

export function ThemeSheet() {
  useSheet('theme');
  useStore();
  const saved = storedTheme(lsGet(KEYS.theme));
  const worlds = readLook() === 'worlds';
  const cur = worlds ? worldOf(saved) : effectiveTheme(saved);
  const kept = worlds ? '' : keptWorld(saved);
  const close = () => ui.close('theme');
  const pick = (id: WorldId) => {
    haptic('success');
    close();
    // in the previous design a tap on the theme already showing never drops a kept Ocean or Monsoon
    if (id !== cur) switchWorld(id);
    window.scrollTo(0, 0);
  };
  const head = <SheetHead title="Theme" doneId="theme-close-btn" doneLabel="Close" onDone={close} />;
  return (
    <Overlay
      name="theme"
      id="theme-modal"
      label="Choose theme"
      sheetClass={worlds ? 'r4-sheet wpk-sheet' : 'r4-sheet'}
      overlayClass={worlds ? 'wpk-overlay' : ''}
    >
      {worlds ? (
        <LoadBoundary
          fallback={
            <div className="wpk-plain">
              {head}
              <ThemeRows options={WORLD_OPTIONS} cur={cur} onPick={pick} />
            </div>
          }
        >
          <Suspense fallback={<div className="wpk-wait" />}>
            <WorldPicker cur={cur} onPick={pick} onClose={close} />
          </Suspense>
        </LoadBoundary>
      ) : (
        <>
          {head}
          <ThemeRows options={THEME_OPTIONS} cur={cur} onPick={pick} />
          {kept && (
            <p className="r4-text" id="theme-kept">
              Your world {kept} is saved. It shows when you use the new worlds.
            </p>
          )}
        </>
      )}
    </Overlay>
  );
}

// ---------- Backup and restore ----------

/** Old exportJson: download `daily-log-backup-<day>.json`. */
export function exportBackup(): void {
  // The phone app cannot download a blob: save into Downloads/Daily Log Next with the backup plugin instead.
  if (isNative()) {
    void backupNow().then((ok) => toast(ok ? EXPORT_SAVED : WEEKLY_TEXTS.failed));
    return;
  }
  const payload = buildBackup(store.data);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName(getTodayKey());
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast(BACKUP_TEXTS.downloaded);
}

/** Parts of a backup that the merge leaves out: a bad day, or an entry with no text. */
function skippedCount(imported: Record<string, unknown>): number {
  let n = 0;
  for (const [key, items] of Object.entries(imported)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(items)) n++;
    else n += items.filter((i) => !i || typeof (i as { text?: unknown }).text !== 'string').length;
  }
  return n;
}

/** Old importJsonFile. */
export function importBackupText(text: string): void {
  try {
    const imported = readBackup(text);
    if (!confirm(importConfirmText(imported))) return;
    // the backup's own categories come back first, so their entries keep them
    const settings = restoreCategories(store.settings, imported);
    const ids = categoryState(settings).categories.map((c) => c.id);
    const skipped = skippedCount(imported);
    setDataAndSettings(mergeBackup({ ...store.data }, imported, ids), settings);
    ui.close('backup');
    if (skipped) showToast('Restored, but ' + skipped + ' could not be read', { duration: 8000 });
    else toast(BACKUP_TEXTS.imported);
  } catch {
    alert(BACKUP_TEXTS.badFile);
  }
}

/** Weekly backups saved on the phone (ask E #9): the newest 4, each with Restore, and Back up now. Phone app only. */
function WeeklyBackups({ open }: { open: boolean }) {
  const list = useBackups();
  const [busy, setBusy] = useState(false);
  const has = !!backupPlugin();
  useEffect(() => {
    if (open && has) void refreshBackups();
  }, [open, has]);
  if (!has) return null;
  return (
    <section className="r4-block wkb" id="wb">
      <h3 className="r4-h3 wb-h">{WEEKLY_TEXTS.title}</h3>
      <p className="r4-text">{WEEKLY_TEXTS.about}</p>
      {list && list.length ? (
        <ul className="wb-list" id="wb-list">
          {list.map((b) => (
            <li className="wb-row" key={b.name} data-name={b.name}>
              <span className="wb-main">
                {backupLabel(b)}
                {b.size ? <small>{backupSize(b.size)}</small> : null}
              </span>
              <Button
                variant="ghost"
                className="wb-restore"
                aria-label={'Restore the backup of ' + backupLabel(b)}
                onClick={async () => {
                  const t = await readBackupFile(b.name);
                  if (t === null) toast(WEEKLY_TEXTS.restoreFailed);
                  else importBackupText(t);
                }}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="r4-text" id="wb-none">
          {WEEKLY_TEXTS.none}
        </p>
      )}
      <p className="r4-text" id="wb-reinstall">
        Reinstalled? Older backups are in Downloads/Daily Log Next. Choose the newest with Import backup file.
      </p>
      <Button
        variant="outline"
        block
        id="wb-now"
        icon="download"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          const act = startActivity('backup', 'Saving a backup');
          const ok = await backupNow().finally(() => {
            act.end();
            setBusy(false);
          });
          toast(ok ? WEEKLY_TEXTS.saved : WEEKLY_TEXTS.failed);
        }}
      >
        {WEEKLY_TEXTS.now}
      </Button>
    </section>
  );
}

export function BackupSheet() {
  const { open } = useSheet('backup');
  const [status, setStatus] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    (async () => {
      let kept = false;
      try {
        kept = !!(navigator.storage && navigator.storage.persisted && (await navigator.storage.persisted()));
      } catch {
        /* ignore */
      }
      if (live) setStatus(storageStatusText(kept));
    })();
    return () => {
      live = false;
    };
  }, [open]);
  return (
    <Overlay name="backup" id="backup-modal" label="Backup and restore" sheetClass="r4-sheet">
      <SheetHead
        title="Backup and restore"
        doneId="close-backup-btn"
        doneLabel="Close"
        onDone={() => ui.close('backup')}
      />
      <p className="r4-text">Your logs live only on this phone. Export a file now and then so you never lose them.</p>
      <p className="r4-text" id="storage-status">
        {status}
      </p>
      <div className="r4-stack">
        <Button variant="primary" block id="export-btn" icon="download" haptic="success" onClick={exportBackup}>
          Export backup file
        </Button>
        <Button
          variant="outline"
          block
          id="import-trigger-btn"
          icon="undo"
          onClick={() => {
            const i = fileRef.current;
            if (!i) return;
            i.value = '';
            i.click();
          }}
        >
          Import backup file
        </Button>
        <input
          type="file"
          id="import-file-input"
          accept=".json,application/json"
          style={{ display: 'none' }}
          ref={fileRef}
          onChange={(e) => {
            const f = e.currentTarget.files && e.currentTarget.files[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => importBackupText(String(r.result));
            r.onerror = () => showToast('Could not open that file');
            r.readAsText(f);
          }}
        />
      </div>
      <WeeklyBackups open={open} />
    </Overlay>
  );
}

// ---------- AI settings ----------

function AiSw({ row, onChange }: { row: AiSwitchRow; onChange: (id: AiSwitchId, on: boolean) => void }) {
  return (
    <label className="ds-set-row r4-row">
      <span className="ds-set-label">
        {row.label}
        {row.sub ? <small>{row.sub}</small> : null}
      </span>
      <Switch as="span" id={row.id} label={row.label} checked={row.on} onChange={(on) => onChange(row.id, on)} />
    </label>
  );
}

let diagClient: AiClient | null = null;

export function AiSettingsSheet() {
  const s = useStore();
  const { open } = useSheet('ai-settings');
  const [diag, setDiag] = useState<{ lines: DiagLine[]; busy: string } | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (!open) setDiag(null);
  }, [open]);
  const model = aiMoreModel(s.settings);
  const tone = toneOf(s.settings);
  const sw = (id: AiSwitchId, on: boolean) => {
    saveSettings(applyAiSwitch(store.settings, id, on));
    toast('Saved');
  };
  const runDiag = async () => {
    setChecking(true);
    setDiag({ lines: [], busy: 'Checking...' });
    const me = cloud.me;
    if (!cloud.client() || !me) {
      setDiag({ lines: diagLines(null, false), busy: '' });
      setChecking(false);
      return;
    }
    await cloud.refreshAccess(false);
    const lines = diagLines(me, cloud.aiOn());
    if (cloud.aiOn()) {
      setDiag({ lines, busy: 'Testing a real AI call...' });
      diagClient = diagClient || new AiClient({ isOn: () => cloud.aiOn(), server: (b, ms) => cloud.aiServer(b, ms) });
      const t0 = Date.now();
      let raw: string | null = null;
      try {
        raw = await diagClient.generate({ contents: [{ parts: [{ text: 'Reply with the single word ok.' }] }] }, 12000);
      } catch {
        raw = null;
      }
      lines.push(diagCallLine(!!raw, diagClient.routeInfo(), (Date.now() - t0) / 1000, diagClient.lastError));
    }
    setDiag({ lines, busy: '' });
    setChecking(false);
  };
  return (
    <Overlay name="ai-settings" id="ai-modal" label="AI settings" sheetClass="r4-sheet">
      <SheetHead title="AI settings" doneId="ai-close-btn" doneLabel="Close" onDone={() => ui.close('ai-settings')} />
      <p className="r4-text">
        AI sorts what you type and powers the chat. It runs on the server, so there is nothing to paste here. If AI is
        busy or off, normal keyword sorting is used.
      </p>
      <p className="r4-text" id="ai-status">
        {aiStatusText(cloud.aiOn())}
      </p>
      <div className="r4-block">
        <h3 className="r4-h3">Personality</h3>
        <p className="r4-text">Changes only how the AI talks. It never changes what it is allowed to do.</p>
        <SettingsGroup>
          <div data-ai-tones="" role="radiogroup" aria-label="Personality">
            {(Object.keys(AI_TONES) as ToneId[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                className="r4-tone"
                aria-checked={k === tone}
                data-ai-tone={k}
                onClick={() => {
                  haptic('tick');
                  saveSettings({ ...store.settings, aiTone: k });
                }}
              >
                <span>
                  {AI_TONES[k].name}
                  <small>{AI_TONES[k].desc}</small>
                </span>
                <Icon name="check-circle" fill />
              </button>
            ))}
          </div>
        </SettingsGroup>
      </div>
      <div id="ai-more" className="r4-block">
        <SettingsGroup title="Chat">
          {model.chat
            .filter((r) => r.id !== 'ai-set-speak' || !!window.speechSynthesis)
            .map((r) => (
              <AiSw key={r.id} row={r} onChange={sw} />
            ))}
        </SettingsGroup>
        <SettingsGroup title="Check-in cards">
          {model.checkins.map((r) => (
            <AiSw key={r.id} row={r} onChange={sw} />
          ))}
        </SettingsGroup>
      </div>
      <div id="ai-diag" className="r4-diag" hidden={!diag}>
        {diag &&
          diag.lines.map((l, i) => (
            <div key={i} className={'r4-dg' + (l.ok === true ? ' ok' : l.ok === false ? ' bad' : '')}>
              {(l.ok ? 'OK: ' : 'Problem: ') + l.text}
            </div>
          ))}
        {diag && diag.busy ? diag.lines.length ? <div className="dg">{diag.busy}</div> : diag.busy : null}
      </div>
      <Button variant="outline" block id="ai-diag-btn" icon="info" disabled={checking} onClick={runDiag}>
        Check my AI access
      </Button>
    </Overlay>
  );
}

// ---------- Categories ----------

export function CategoriesSheet() {
  const s = useStore();
  useSheet('categories');
  const [pick, setPick] = useState<string>(CUSTOM_COLORS[0]);
  const nameRef = useRef<HTMLInputElement>(null);
  const kwRef = useRef<HTMLInputElement>(null);
  const [nameError, setNameError] = useState('');
  const [blank, setBlank] = useState('');
  const [taken, setTaken] = useState('');
  const st = categoryState(s.settings);
  return (
    <Overlay name="categories" id="cats-modal" label="Categories" sheetClass="r4-sheet">
      <SheetHead title="Categories" doneId="cats-close-btn" onDone={() => ui.close('categories')} />
      <p className="r4-text">
        Rename any category, or hide the ones you don&apos;t use. Hidden ones keep their old entries.
      </p>
      <SettingsGroup>
        <div id="cats-list">
          {st.categories.map((c) => (
            <div key={c.id} className={'r4-cat' + (c.hidden ? ' off' : '')} data-id={c.id}>
              <i className="r4-cat-dot" style={{ background: st.colors[c.id] || FALLBACK_CAT_COLOR }}></i>
              <input
                className="r4-cat-name ds-input"
                defaultValue={c.name}
                maxLength={24}
                aria-label={'Name of ' + c.name}
                aria-describedby={blank === c.id ? 'cat-blank' : undefined}
                onFocus={(e) => {
                  e.currentTarget.dataset.was = store.settings.catNames?.[c.id] || '';
                }}
                onInput={(e) => {
                  const v = e.currentTarget.value;
                  const clash = nameTaken(store.settings, c.id, v);
                  setBlank(v.trim() ? '' : c.id);
                  setTaken(clash ? c.id : '');
                  // a taken name: put the old one back, so a half-typed name is not left saved
                  saveSettings(renameCat(store.settings, c.id, clash ? e.currentTarget.dataset.was || '' : v));
                }}
                onBlur={(e) => {
                  const v = e.currentTarget.value;
                  if (!v.trim() || nameTaken(store.settings, c.id, v)) e.currentTarget.value = c.name;
                  setBlank('');
                  setTaken('');
                }}
              />
              {c.custom ? (
                <button
                  type="button"
                  className="ds-icon-btn"
                  aria-label={'Delete ' + c.name}
                  onClick={() => {
                    haptic('warn');
                    if (!confirm(deleteConfirmText(c.name))) return;
                    const r = deleteCat(store.data, store.settings, c.id);
                    setData(r.data);
                    saveSettings(r.settings);
                    showToast('Deleted ' + c.name);
                  }}
                >
                  <Icon name="trash" />
                </button>
              ) : null}
              {c.id === 'water' ? (
                <span className="r4-tag">Always on</span>
              ) : (
                <Switch
                  as="span"
                  label={'Show ' + c.name}
                  checked={!c.hidden}
                  onChange={(on) => saveSettings(setCatHidden(store.settings, c.id, on))}
                />
              )}
            </div>
          ))}
        </div>
      </SettingsGroup>
      {blank && (
        <p className="r4-text" id="cat-blank" role="alert">
          Name is empty. The first name comes back.
        </p>
      )}
      {taken && (
        <p className="r4-text" id="cat-taken" role="alert">
          That name already exists. The old name stays.
        </p>
      )}
      <div className="r4-block">
        <h3 className="r4-h3">Add your own</h3>
        <Field
          id="cat-new-name"
          label="Name"
          type="text"
          maxLength={24}
          autoComplete="off"
          placeholder="For example: Coffee"
          inputRef={nameRef}
          aria-invalid={!!nameError}
          aria-describedby={nameError ? 'cat-new-err' : undefined}
          onInput={() => setNameError('')}
        />
        {nameError && (
          <p className="r4-text" id="cat-new-err" role="alert">
            {nameError}
          </p>
        )}
        <Field
          id="cat-new-kw"
          label="Keywords"
          type="text"
          autoComplete="off"
          placeholder="For example: coffee, tea, chai"
          inputRef={kwRef}
        />
        <div className="r4-swatches" id="cat-swatches" role="radiogroup" aria-label="Colour">
          {CUSTOM_COLORS.map((c, i) => (
            <button
              key={c}
              type="button"
              data-c={c}
              role="radio"
              aria-checked={c === pick}
              className={c === pick ? 'on' : ''}
              style={{ background: c }}
              aria-label={'Colour ' + (i + 1)}
              onClick={() => {
                haptic('tick');
                setPick(c);
              }}
            ></button>
          ))}
        </div>
        <Button
          variant="primary"
          block
          id="cat-add-btn"
          icon="plus"
          onClick={() => {
            const n = nameRef.current;
            const k = kwRef.current;
            if (!n || !k) return;
            const r = addCat(store.settings, n.value, k.value, pick);
            if (!r.ok) {
              setNameError(r.toast);
              n.focus();
              return;
            }
            setNameError('');
            n.value = '';
            k.value = '';
            saveSettings(r.settings);
            toast(r.toast);
          }}
        >
          Add category
        </Button>
      </div>
    </Overlay>
  );
}

/** Every sheet that Settings owns. */
export function SettingsSheets() {
  return (
    <>
      <ThemeSheet />
      <BackupSheet />
      <AiSettingsSheet />
      <CategoriesSheet />
    </>
  );
}
