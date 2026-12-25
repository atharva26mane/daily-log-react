// Stands in for Talk to AI while its code is still loading, or when it could not load (no internet before the app
// ever stored it): the line the person typed on Home shows, with what happened, and can be saved in the day.
// In the app's first file on purpose, so it imports nothing of the AI page. The previous design shows nothing, as before.
import { setData } from '../../app/actions';
import { readLook } from '../../app/body';
import { ui, useUi } from '../../app/ui';
import { toast } from '../../components/toast';
import { Button } from '../../components/kit';
import { addEntry, canEdit, makeEntry, VIEW_ONLY_MSG } from '../../lib/entries/entries';
import { store } from '../../lib/storage/store';
import { getCurrentHHMM, getTodayKey } from '../../lib/time/day';
import './gate.css';

export function AiGate({ state }: { state: 'loading' | 'failed' }) {
  useUi();
  const failed = state === 'failed';
  const arg = failed ? (ui.isOpen('ai') ? ui.arg('ai') : undefined) : ui.waitingArg('ai');
  if (!arg || readLook() !== 'worlds') return null;
  const a = arg as { send?: string; text?: string };
  const line = String(a.send || a.text || '').trim();
  const close = () => ui.close('ai');
  const save = () => {
    const now = new Date();
    const day = ui.day || getTodayKey(now);
    if (!canEdit(day)) return toast(VIEW_ONLY_MSG);
    close();
    setData(addEntry(store.data, day, makeEntry(line, 'notes', getCurrentHHMM(now), now.getTime())));
    toast('Saved in your day');
  };
  return (
    <div className="wa-gate" id="ai-gate" data-state={state}>
      <div className="wa-gate-card" role={failed ? 'alertdialog' : 'status'} aria-label="Talk to AI">
        <b>{failed ? 'Talk to AI could not open' : 'Opening Talk to AI'}</b>
        <p>
          {failed
            ? 'Its page is not on this phone yet, and it needs internet once. Close the app, connect, and open it again.'
            : 'One moment.'}
        </p>
        {line && <blockquote>{line}</blockquote>}
        {failed && (
          <div className="wa-gate-b">
            {line && (
              <Button variant="primary" haptic="success" id="ai-gate-save" onClick={save}>
                Save as a note
              </Button>
            )}
            <Button variant="outline" id="ai-gate-close" onClick={close}>
              Close
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
