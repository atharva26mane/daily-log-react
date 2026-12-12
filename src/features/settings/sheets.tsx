// Sheets opened from Settings: Theme ('theme'), Backup and restore ('backup'), AI settings ('ai-settings') and
// Categories ('categories'). Ports the old modals #theme-modal (~2179, JS ~5844-5866), #backup-modal (~2026,
// JS ~5535-5596 and ~5719-5745), #ai-modal (~2041, JS ~5784-5795, ~6364-6384 and the ai-v2 settings ~12256-12290)
// and #cats-modal (~2271, JS ~5976-6035). Always mounted (from the reminders layer), so any feature can open them.
import { useEffect, useRef, useState } from 'react';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { AiClient } from '../../lib/ai/client';
import { AI_TONES, toneOf, type ToneId } from '../../lib/ai/tone';
import {
  BACKUP_TEXTS,
  backupFileName,
  buildBackup,
  importConfirmText,
  mergeBackup,
  readBackup,
  storageStatusText,
} from '../../lib/backup/backup';
import { CUSTOM_COLORS, FALLBACK_CAT_COLOR } from '../../lib/categories/base';
import { categoryState } from '../../lib/categories/categories';
import { addCat, deleteCat, deleteConfirmText, renameCat, setCatHidden } from '../../lib/settings/categoriesEdit';
import {
  aiMoreModel,
  aiStatusText,
  applyAiSwitch,
  diagCallLine,
  diagLines,
  type AiSwitchId,
  type AiSwitchRow,
  type DiagLine,
} from '../../lib/settings/settings';
import { THEME_OPTIONS, storedTheme } from '../../lib/settings/theme';
import { KEYS } from '../../lib/storage/keys';
import { lsGet, lsSet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { getTodayKey } from '../../lib/time/day';
import { reapplyBody } from './effects';

const saveSettings = (next: Settings) => {
  store.settings = next;
  store.saveSettings();
};

// ---------- Theme ----------

export function ThemeSheet() {
  useSheet('theme');
  const cur = storedTheme(lsGet(KEYS.theme));
  return (
    <Overlay name="theme" id="theme-modal" label="Choose theme">
      <h2 className="sheet-title">Theme</h2>
      <div className="theme-opts">
        {THEME_OPTIONS.map((t) => (
          <button
            key={t.id}
            className={'theme-opt' + (cur === t.id ? ' on' : '')}
            data-theme={t.id}
            onClick={() => {
              lsSet(KEYS.theme, t.id);
              reapplyBody();
              ui.close('theme');
              window.scrollTo(0, 0);
              // other screens (shore title, scenes) read the theme on their next draw
              store.emit();
            }}
          >
            <span className={'sw ' + t.id.charAt(0)}></span>
            <span>
              <b>{t.name}</b>
              <small>{t.sub}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="backup-stack">
        <button className="btn-cancel" id="theme-close-btn" onClick={() => ui.close('theme')}>
          Close
        </button>
      </div>
    </Overlay>
  );
}

// ---------- Backup and restore ----------

/** Old exportJson: download `daily-log-backup-<day>.json`. */
export function exportBackup(): void {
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

/** Old importJsonFile. */
export function importBackupText(text: string): void {
  try {
    const imported = readBackup(text);
    if (!confirm(importConfirmText(imported))) return;
    const ids = categoryState(store.settings).categories.map((c) => c.id);
    store.data = mergeBackup({ ...store.data }, imported, ids);
    store.saveData();
    ui.close('backup');
    toast(BACKUP_TEXTS.imported);
  } catch {
    alert(BACKUP_TEXTS.badFile);
  }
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
    <Overlay name="backup" id="backup-modal" label="Backup and restore">
      <h2 className="sheet-title">Backup and restore</h2>
      <p className="backup-note">
        Your logs live only on this phone. Export a file now and then so you never lose them.
      </p>
      <p className="backup-note" id="storage-status">
        {status}
      </p>
      <div className="backup-stack">
        <button className="btn-primary" id="export-btn" onClick={exportBackup}>
          Export backup file
        </button>
        <button
          className="btn-secondary"
          id="import-trigger-btn"
          onClick={() => {
            const i = fileRef.current;
            if (!i) return;
            i.value = '';
            i.click();
          }}
        >
          Import backup file
        </button>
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
            r.readAsText(f);
          }}
        />
        <button className="btn-cancel" id="close-backup-btn" onClick={() => ui.close('backup')}>
          Close
        </button>
      </div>
    </Overlay>
  );
}

// ---------- AI settings ----------

function AiSw({ row, onChange }: { row: AiSwitchRow; onChange: (id: AiSwitchId, on: boolean) => void }) {
  return (
    <label className="ai-sw">
      <span>
        {row.label}
        {row.sub ? <small>{row.sub}</small> : null}
      </span>
      <input type="checkbox" id={row.id} checked={row.on} onChange={(e) => onChange(row.id, e.currentTarget.checked)} />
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
    setDiag({ lines: [], busy: 'Checking…' });
    const me = cloud.me;
    if (!cloud.client() || !me) {
      setDiag({ lines: diagLines(null, false), busy: '' });
      setChecking(false);
      return;
    }
    await cloud.refreshAccess(false);
    const lines = diagLines(me, cloud.aiOn());
    if (cloud.aiOn()) {
      setDiag({ lines, busy: 'Testing a real AI call…' });
      diagClient =
        diagClient || new AiClient({ isOn: () => cloud.aiOn(), server: (b, ms) => cloud.aiServer(b, ms) });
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
    <Overlay name="ai-settings" id="ai-modal" label="AI settings">
      <h2 className="sheet-title">AI settings</h2>
      <p className="backup-note">
        AI sorts what you type and powers the chat. It runs on the server, so there is nothing to paste here. If AI is
        busy or off, normal keyword sorting is used.
      </p>
      <p className="backup-note" id="ai-status" style={{ marginTop: 10 }}>
        {aiStatusText(cloud.aiOn())}
      </p>
      <h3 className="ai-tone-h">Personality</h3>
      <p className="backup-note">Changes only how the AI talks. It never changes what it is allowed to do.</p>
      <div className="ai-tone-row" data-ai-tones="" role="radiogroup" aria-label="Personality">
        {(Object.keys(AI_TONES) as ToneId[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={k === tone}
            data-ai-tone={k}
            onClick={() => saveSettings({ ...store.settings, aiTone: k })}
          >
            {AI_TONES[k].name}
            <small>{AI_TONES[k].desc}</small>
          </button>
        ))}
      </div>
      <div id="ai-more">
        <h3 className="ai-set-h">Look of the AI page</h3>
        <div className="ai-seg" role="radiogroup" aria-label="Look of the AI page">
          {(
            [
              ['dark', 'Dark'],
              ['light', 'Light'],
            ] as const
          ).map((o) => (
            <button
              key={o[0]}
              type="button"
              role="radio"
              data-ai-look={o[0]}
              aria-checked={model.look === o[0]}
              onClick={() => {
                saveSettings({ ...store.settings, aiLook: o[0] });
                document.body.classList.toggle('ai-light', o[0] === 'light');
              }}
            >
              {o[1]}
            </button>
          ))}
        </div>
        <h3 className="ai-set-h">Chat</h3>
        {model.chat.map((r) => (
          <AiSw key={r.id} row={r} onChange={sw} />
        ))}
        <h3 className="ai-set-h">Check-in cards</h3>
        {model.checkins.map((r) => (
          <AiSw key={r.id} row={r} onChange={sw} />
        ))}
      </div>
      <div id="ai-diag" className="ai-diag" hidden={!diag}>
        {diag &&
          diag.lines.map((l, i) => (
            <div key={i} className={'dg' + (l.ok === true ? ' ok' : l.ok === false ? ' bad' : '')}>
              {(l.ok ? '✓ ' : '✗ ') + l.text}
            </div>
          ))}
        {diag && diag.busy ? diag.lines.length ? <div className="dg">{diag.busy}</div> : diag.busy : null}
      </div>
      <button
        className="btn-secondary"
        id="ai-diag-btn"
        type="button"
        style={{ marginBottom: 10 }}
        disabled={checking}
        onClick={runDiag}
      >
        Check my AI access
      </button>
      <div className="backup-stack">
        <button className="btn-cancel" id="ai-close-btn" onClick={() => ui.close('ai-settings')}>
          Close
        </button>
      </div>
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
  const st = categoryState(s.settings);
  return (
    <Overlay name="categories" id="cats-modal" label="Categories" sheetClass="settings-sheet">
      <div className="chat-head">
        <h2 className="sheet-title">Categories</h2>
        <div className="chat-head-btns">
          <button id="cats-close-btn" onClick={() => ui.close('categories')}>
            Done
          </button>
        </div>
      </div>
      <p className="set-note" style={{ marginTop: 0 }}>
        Rename any category, or hide the ones you don&apos;t use. Hidden ones keep their old entries.
      </p>
      <div id="cats-list">
        {st.categories.map((c) => (
          <div key={c.id} className={'cat-row' + (c.hidden ? ' off' : '')} data-id={c.id}>
            <i className="cat-dot" style={{ background: st.colors[c.id] || FALLBACK_CAT_COLOR }}></i>
            <input
              className="cat-name"
              defaultValue={c.name}
              maxLength={24}
              aria-label="Category name"
              onInput={(e) => saveSettings(renameCat(store.settings, c.id, e.currentTarget.value))}
            />
            {c.custom ? (
              <button
                className="cat-del"
                aria-label={'Delete ' + c.name}
                onClick={() => {
                  if (!confirm(deleteConfirmText(c.name))) return;
                  const r = deleteCat(store.data, store.settings, c.id);
                  store.data = r.data;
                  store.saveData();
                  saveSettings(r.settings);
                }}
              >
                ✕
              </button>
            ) : null}
            {c.id === 'water' ? (
              <span className="cat-tag">always on</span>
            ) : (
              <label className="switch" aria-label={'Show ' + c.name}>
                <input
                  type="checkbox"
                  checked={!c.hidden}
                  onChange={(e) => saveSettings(setCatHidden(store.settings, c.id, e.currentTarget.checked))}
                />
                <span></span>
              </label>
            )}
          </div>
        ))}
      </div>
      <div className="set-label" style={{ marginTop: 14 }}>
        Add your own
      </div>
      <div className="cat-add">
        <input
          id="cat-new-name"
          className="text-input"
          type="text"
          maxLength={24}
          autoComplete="off"
          placeholder="Name, e.g. Coffee"
          ref={nameRef}
        />
        <input
          id="cat-new-kw"
          className="text-input"
          type="text"
          autoComplete="off"
          placeholder="Keywords, e.g. coffee, tea, chai"
          ref={kwRef}
        />
        <div className="cat-swatches" id="cat-swatches">
          {CUSTOM_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              data-c={c}
              className={c === pick ? 'on' : ''}
              style={{ background: c }}
              aria-label="Colour"
              onClick={() => setPick(c)}
            ></button>
          ))}
        </div>
        <button
          className="btn-primary"
          id="cat-add-btn"
          onClick={() => {
            const n = nameRef.current;
            const k = kwRef.current;
            if (!n || !k) return;
            const r = addCat(store.settings, n.value, k.value, pick);
            if (!r.ok) {
              toast(r.toast);
              return;
            }
            n.value = '';
            k.value = '';
            saveSettings(r.settings);
            toast(r.toast);
          }}
        >
          Add category
        </button>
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
