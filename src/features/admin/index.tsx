// Admin panel (old #admin-modal, static markup ~3011-3024; JS in the auth block ~6457-6516 and the feedback block
// ~6850-6864). Only for the admin (cloud.me.admin): the people list (waiting, then approved, then blocked), the
// Approve / Approve with AI / Block buttons, the AI access switch, and all feedback. Opened from Settings > Admin with
// ui.open('admin'); each open reloads people and feedback, like the old row click did.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import {
  ACTION_LABELS,
  actionPatch,
  aiToggleToast,
  AI_SWITCH_LABEL,
  loadPeople,
  patchPerson,
  PEOPLE_EMPTY,
  PEOPLE_LOAD_FAILED,
  pendingCount,
  personCard,
  saveToast,
  type Person,
} from '../../lib/admin/admin';
import { adminBadge } from '../../lib/admin/badge';
import { supabaseDb, type DbError } from '../../lib/admin/db';
import { getSupabase } from '../../lib/supabase/client';
import { Button, SegmentedControl, haptic } from '../../components/kit';
import { SheetHead } from '../../components/kit';
import { AdminFeedback, useAdminFeedback } from '../feedback';
import './admin.css';
import { useWorldId } from '../more/look';
import { SheetScene } from '../more/SheetScene';
import './admin.worlds.css';

const db = () => supabaseDb(getSupabase());

type People = 'loading' | 'error' | Person[];

async function patch(id: string, values: Record<string, unknown>): Promise<DbError | null> {
  try {
    return await patchPerson(db(), id, values);
  } catch (e) {
    return { message: String(e) };
  }
}

function PersonCardView({ p, myId, onAction }: { p: Person; myId: string; onAction: (id: string, a: string) => void }) {
  const c = personCard(p, myId, Date.now());
  // The switch flips at once; a failed save flips it back (old `i.checked = !i.checked`).
  const [aiOn, setAiOn] = useState(c.aiOn);
  const [saving, setSaving] = useState(false);
  const toggleAi = async (on: boolean) => {
    setSaving(true);
    setAiOn(on);
    const err = await patch(p.id, { ai_access: on });
    if (err) setAiOn(!on);
    setSaving(false);
    toast(aiToggleToast(err, on));
  };
  return (
    <div className="adm-card" role="group" aria-label={c.title}>
      <div className="adm-top">
        <div>
          <b>{c.title}</b>
          <span className="adm-mail">{c.mail}</span>
        </div>
        <span className={'adm-chip st-' + p.status}>{c.chip}</span>
      </div>
      <div className="adm-meta">{c.meta}</div>
      {c.actions.length > 0 && (
        <div className="adm-actions">
          {c.actions.map((a) =>
            a === 'ai' ? (
              <label className="adm-ai" key={a}>
                {AI_SWITCH_LABEL}
                <span className="ds-switch">
                  <input
                    type="checkbox"
                    role="switch"
                    data-a="ai"
                    data-id={p.id}
                    checked={aiOn}
                    disabled={saving}
                    onChange={(e) => {
                      haptic('tap');
                      void toggleAi(e.target.checked);
                    }}
                  />
                  <span className="ds-switch-track"></span>
                </span>
              </label>
            ) : (
              <Button
                key={a}
                variant={a === 'block' ? 'danger' : 'secondary'}
                className={'adm-btn' + (a === 'block' ? '' : ' main')}
                data-a={a}
                data-id={p.id}
                onClick={() => onAction(p.id, a)}
              >
                {ACTION_LABELS[a]}
              </Button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export function AdminLayer() {
  const isAdmin = useSyncExternalStore(cloud.subscribe, () => !!(cloud.me && cloud.me.admin));
  const world = useWorldId();
  const { open } = useSheet('admin');
  const [people, setPeople] = useState<People>('loading');
  // Bumped on each load so the cards (and their switch state) are drawn fresh, like the old innerHTML.
  const [gen, setGen] = useState(0);
  const fb = useAdminFeedback(open && isAdmin);
  const [section, setSection] = useState<'people' | 'feedback'>('people');
  const waiting = Array.isArray(people) ? people.filter((p) => p.status === 'pending').length : 0;

  const reload = useCallback(async () => {
    // Try again: back to Loading, so the button cannot be tapped twice.
    setPeople((p) => (p === 'error' ? 'loading' : p));
    let r: Awaited<ReturnType<typeof loadPeople>> = null;
    try {
      r = await loadPeople(db());
    } catch {
      r = null;
    }
    if (!r) return setPeople('error');
    adminBadge.set(r.waiting);
    setPeople(r.rows);
    setGen((g) => g + 1);
  }, []);

  // Right after the admin signs in: the "N waiting" badge on the Settings row (old refreshPending).
  useEffect(() => {
    if (!isAdmin) return;
    let live = true;
    pendingCount(db()).then((n) => {
      if (live && n !== null) adminBadge.set(n);
    });
    return () => {
      live = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (open && isAdmin) void reload();
  }, [open, isAdmin, reload]);

  // One save per person at a time (a second tap would save twice).
  const saving = useRef(new Set<string>());
  const onAction = async (id: string, a: string) => {
    const values = actionPatch(a);
    if (!values || saving.current.has(id)) return;
    saving.current.add(id);
    toast(saveToast(await patch(id, values)));
    await reload();
    saving.current.delete(id);
  };

  if (!isAdmin) return null;
  const myId = (cloud.me && cloud.me.uid) || '';
  return (
    <Overlay name="admin" id="admin-modal" label="Admin" sheetClass="settings-sheet r5-sheet">
      <SheetScene place="insights" />
      <SheetHead title="Admin" closeLabel="Done" closeId="adm-close" onClose={() => ui.close('admin')} />
      <SegmentedControl
        label="Admin sections"
        value={section}
        onChange={setSection}
        options={[
          { value: 'people', label: 'People' + (waiting ? ' (' + waiting + ')' : '') },
          { value: 'feedback', label: 'Feedback' },
        ]}
      />
      <div className="adm-section" hidden={section !== 'people'}>
        <div id="adm-list">
          {people === 'loading' ? (
            <p className="r5-note" role="status">
              Loading
            </p>
          ) : people === 'error' ? (
            <div className="adm-state">
              <p className="r5-note" role="alert">
                {PEOPLE_LOAD_FAILED}
              </p>
              {world && (
                <Button variant="secondary" id="adm-retry" onClick={() => void reload()}>
                  Try again
                </Button>
              )}
            </div>
          ) : people.length ? (
            people.map((p) => <PersonCardView key={gen + ':' + p.id} p={p} myId={myId} onAction={onAction} />)
          ) : (
            <p className="r5-note">{PEOPLE_EMPTY}</p>
          )}
        </div>
        <p className="r5-note">You see name, email and last active. Never anyone&apos;s logs.</p>
      </div>
      <div className="adm-section" hidden={section !== 'feedback'}>
        <AdminFeedback list={fb.list} onDelete={fb.remove} />
      </div>
    </Overlay>
  );
}
