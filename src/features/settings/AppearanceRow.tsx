// Settings > Appearance > Mode: Light, Dark or Phone (follow the phone). Saved in daily_log_ds_v1 next to the other
// kit choices; the page's <html data-mode> is set again straight away, so no reload is needed.
// One short row, the three-part switch beside the word (three stacked cards made Settings too tall).
import type { CSSProperties } from 'react';
import { haptic, Icon } from '../../components/kit';
import { kitMode, startKitRoot } from '../../app/body';
import { setKitMode } from '../../app/actions';
import { useStore } from '../../app/useStore';

export const MODES: ReadonlyArray<{ id: 'light' | 'dark' | 'device'; name: string; sub: string }> = [
  { id: 'light', name: 'Light', sub: 'Bright background' },
  { id: 'dark', name: 'Dark', sub: 'Easy on the eyes at night' },
  { id: 'device', name: 'Phone', sub: 'Follows your phone setting' },
];

export function AppearanceRow() {
  useStore();
  const cur = kitMode();
  const i = Math.max(
    0,
    MODES.findIndex((m) => m.id === cur),
  );
  const pick = (id: 'light' | 'dark' | 'device') => {
    if (id === cur) return;
    haptic('success');
    setKitMode(id);
    startKitRoot();
  };
  return (
    <div
      className="ds-set-row r4-row set-appearance"
      id="set-appearance-row"
      style={{ '--row-c': 'var(--accent)' } as CSSProperties}
    >
      <span className="ds-set-ic">
        <Icon name={cur === 'dark' ? 'moon' : 'sun'} />
      </span>
      {/* the group above is already called Appearance; the note for the picked choice is read out, not shown */}
      <span className="ds-set-label">
        <span id="set-appearance-label">Mode</span>
        <small id="set-appearance-note" className="set-appearance-note">
          {MODES[i].sub}
        </small>
      </span>
      <div
        className="ds-seg"
        role="radiogroup"
        aria-labelledby="set-appearance-label"
        aria-describedby="set-appearance-note"
        style={{ '--n': MODES.length, '--i': i } as CSSProperties}
      >
        <span className="ds-seg-thumb" aria-hidden="true"></span>
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            data-mode-opt={m.id}
            aria-checked={cur === m.id}
            className={cur === m.id ? 'on' : undefined}
            onClick={() => pick(m.id)}
          >
            {m.name}
          </button>
        ))}
      </div>
    </div>
  );
}
