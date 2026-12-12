// The Settings "Admin" row badge (#adm-badge): "N waiting" or "People". The old code wrote it from two places:
// `refreshPending` right after an admin signs in and `loadPeople` each time the admin panel opens
// (old index.html ~6237, ~6471, ~6484-6489). Here it is a tiny shared value so the admin panel can set it and the
// Settings page can show it (useSyncExternalStore(adminBadge.subscribe, adminBadge.get)).
import { peopleBadge } from './admin';

type Fn = () => void;
const subs = new Set<Fn>();
let text = peopleBadge(0);

export const adminBadge = {
  get: (): string => text,
  /** Set from a waiting count (0 / null -> "People"). */
  set(waiting: number | null | undefined) {
    const t = peopleBadge(waiting);
    if (t === text) return;
    text = t;
    subs.forEach((f) => f());
  },
  subscribe(f: Fn) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
