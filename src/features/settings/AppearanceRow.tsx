// Settings > Appearance > Mode: Light, Dark or Phone (follow the phone). Saved in daily_log_ds_v1 next to the other
// kit choices; the page's <html data-mode> is set again straight away, so no reload is needed.
import { haptic, Icon } from '../../components/kit';
import { kitMode, startKitRoot } from '../../app/body';
import { setKitMode } from '../../app/actions';
import { useStore } from '../../app/useStore';

const MODES: ReadonlyArray<{ id: 'light' | 'dark' | 'device'; name: string; sub: string }> = [
  { id: 'light', name: 'Light', sub: 'Bright background' },
  { id: 'dark', name: 'Dark', sub: 'Easy on the eyes at night' },
  { id: 'device', name: 'Phone', sub: 'Follows your phone setting' },
];

export function AppearanceRow() {
  useStore();
  const cur = kitMode();
  const pick = (id: 'light' | 'dark' | 'device') => {
    if (id === cur) return;
    haptic('success');
    setKitMode(id);
    startKitRoot();
  };
  return (
    <div className="r4-block set-appearance" id="set-appearance-row" role="radiogroup" aria-labelledby="set-appearance-label">
      <span className="set-appearance-label" id="set-appearance-label">
        Appearance
      </span>
      <div className="r4-stack">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            className={'r4-theme-opt' + (cur === m.id ? ' on' : '')}
            data-mode-opt={m.id}
            aria-checked={cur === m.id}
            onClick={() => pick(m.id)}
          >
            <span>
              <b>{m.name}</b>
              <small>{m.sub}</small>
            </span>
            <span className="r4-pick">
              <Icon name="check-circle" fill />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
