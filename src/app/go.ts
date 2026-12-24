// Where a link, widget tap or notification lands: old `window.__go` (old index.html ~8005-8029, ~8454-8466).
// Logic is in src/lib/home/router.ts; this file only turns its answer into ui actions.
import { GO_WAIT_MS, resolveGo, WATER_PULSE_MS } from '../lib/home/router';
import { store } from '../lib/storage/store';
import { toast } from '../components/toast';
import { KEYS } from '../lib/storage/keys';
import { setPref } from './actions';
import { cloud } from './cloud';
import { ui } from './ui';

function closeAll() {
  for (const n of ui.openNames()) ui.close(n);
}

function run(target: string) {
  const wp = (store.settings as { waterPlan?: { on?: boolean } }).waterPlan;
  const r = resolveGo(target, {
    hasWaterPlan: true,
    waterPlanOn: !!(wp && wp.on),
    overlayOpen: ui.openNames().length > 0,
  });
  if (!r) return;
  if (r.closeAll) closeAll();
  switch (r.open) {
    case 'todo':
      return ui.open('todos');
    case 'chat':
      return ui.open('ai');
    case 'reminders':
      return ui.open('reminders');
    case 'settings':
      return ui.setTab('settings');
    case 'plans':
      return ui.open('plans');
    case 'snippets':
      return ui.open('snippets', 'tray');
    case 'waterplan':
      return ui.open('water-plan');
    case 'bottle':
      return ui.open('bottle');
    case 'home':
      ui.setDay(null);
      ui.setTab('home');
      window.scrollTo(0, 0);
      return;
    case 'classic':
      setPref(KEYS.look, 'classic');
      ui.setDay(null);
      ui.setTab('home');
      return toast('Showing the previous design');
    case 'meds':
    case 'habits':
    case 'weight':
      return ui.open(r.open);
    case 'water': {
      // Same as the old router: scroll up and pulse the tank. (It does not switch to the Water tab.)
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const t = document.querySelector('.tank');
      if (t) {
        t.classList.add('pulse-go');
        setTimeout(() => t.classList.remove('pulse-go'), WATER_PULSE_MS);
      }
      return;
    }
    default:
      return;
  }
}

/** Old router waited up to 6 s for the app to be ready (here: the sign-in gate open). */
export function go(target: string) {
  const t0 = Date.now();
  const tick = () => {
    if (cloud.gate === 'open') return run(target);
    if (Date.now() - t0 > GO_WAIT_MS) return;
    setTimeout(tick, 250);
  };
  tick();
}
