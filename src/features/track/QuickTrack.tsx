// The + sheet's rows for the new features (ask E, Part B): favourite meals (one tap logs the meal, most used first)
// and caffeine (four drink tiles, with a gentle note when a drink is past the cutoff).
import { useRef } from 'react';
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
import { setData, setDataAndSettings } from '../../app/actions';

/** Log a favourite meal as a food entry now, on the day shown. */
export function logFav(f: FavMeal): boolean {
  const now = new Date();
  const day = activeDay(now);
  if (!canEdit(day)) {
    toast(VIEW_ONLY_MSG);
    return false;
  }
  setDataAndSettings(
    addEntry(store.data, day, makeEntry(f.text, 'food', getCurrentHHMM(now), now.getTime())),
    favUsed(store.settings, f.id, now.getTime()),
  );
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
  setData(addEntry(store.data, day, cafEntry(d, t, now.getTime())));
  haptic('success');
  toast(cafNudge(t, cafCutoff(store.settings)) || 'Logged: ' + d.label);
  return true;
}

/** A double tap on a one-tap log button counts once. */
function useOnce() {
  const last = useRef({ id: '', at: 0 });
  return (id: string) => {
    const at = Date.now();
    if (last.current.id === id && at - last.current.at < 600) return false;
    last.current = { id, at };
    return true;
  };
}

export function FavRow({ onDone }: { onDone?: () => void }) {
  const s = useStore();
  const favs = favSorted(s.settings);
  const once = useOnce();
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
              if (once(f.id) && logFav(f)) onDone?.();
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
  const once = useOnce();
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
              if (once(d.id) && logCaf(d)) onDone?.();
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
