// The + sheet's rows for the new features (ask E, Part B): favourite meals (one tap logs the meal, most used first)
// and caffeine (four drink tiles, with a gentle note when a drink is past the cutoff).
import { toast } from '../../components/toast';
import { useStore } from '../../app/useStore';
import { Chip, Chips, Icon, haptic } from '../../components/kit';
import { addEntry, canEdit, makeEntry, VIEW_ONLY_MSG } from '../../lib/entries/entries';
import { store } from '../../lib/storage/store';
import { getCurrentHHMM } from '../../lib/time/day';
import { CAF_DRINKS, cafCutoff, cafEntry, cafNudge, type CafDrink } from '../../lib/track/caffeine';
import { favSorted, favUsed, type FavMeal } from '../../lib/track/favs';
import { activeDay } from '../ai/world';
import './track.css';

/** Log a favourite meal as a food entry now, on the day shown. */
export function logFav(f: FavMeal): boolean {
  const now = new Date();
  const day = activeDay(now);
  if (!canEdit(day)) {
    toast(VIEW_ONLY_MSG);
    return false;
  }
  store.settings = favUsed(store.settings, f.id, now.getTime());
  store.data = addEntry(store.data, day, makeEntry(f.text, 'food', getCurrentHHMM(now), now.getTime()));
  store.saveSettings();
  store.saveData();
  haptic('success');
  toast('Logged: ' + f.text);
  return true;
}

/** Log a drink now, on the day shown, with the gentle note past the cutoff. */
export function logCaf(d: CafDrink): boolean {
  const now = new Date();
  const day = activeDay(now);
  if (!canEdit(day)) {
    toast(VIEW_ONLY_MSG);
    return false;
  }
  const t = getCurrentHHMM(now);
  store.data = addEntry(store.data, day, cafEntry(d, t, now.getTime()));
  store.saveData();
  haptic('success');
  toast(cafNudge(t, cafCutoff(store.settings)) || 'Logged: ' + d.label);
  return true;
}

export function FavRow({ onDone }: { onDone?: () => void }) {
  const s = useStore();
  const favs = favSorted(s.settings);
  if (!favs.length) return null;
  return (
    <>
      <h4 className="r2-h">Favourite meals</h4>
      <Chips scroll id="qa-favs">
        {favs.map((f) => (
          <Chip
            key={f.id}
            className="qa-fav"
            data-fav={f.id}
            onClick={() => {
              if (logFav(f)) onDone?.();
            }}
          >
            {f.text}
          </Chip>
        ))}
      </Chips>
    </>
  );
}

export function CafRow({ onDone }: { onDone?: () => void }) {
  return (
    <>
      <h4 className="r2-h">Caffeine</h4>
      <div className="tk-caf" id="qa-caf">
        {CAF_DRINKS.map((d) => (
          <button
            key={d.id}
            type="button"
            className="tk-caf-btn"
            data-caf={d.id}
            aria-label={'Log ' + d.label}
            onClick={() => {
              if (logCaf(d)) onDone?.();
            }}
          >
            <Icon name={d.id === 'cola' ? 'drop' : 'coffee'} />
            {d.label}
          </button>
        ))}
      </div>
    </>
  );
}
