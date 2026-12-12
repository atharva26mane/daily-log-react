// Links the app was opened with (`?join=CODE`, `?go=target`), read as soon as the app starts.
// Old `fromUrl()` ran when the page loaded, before sign-in, so a `?join=` code survives the sign-in trip.
// Kept in this small file (loaded with the app) so the Friends sheets' code can load later, when needed;
// the address is cleaned when the invite sheet mounts (InviteSheet.tsx).
import { readUrlLinks } from '../../lib/home/router';
import { KEYS } from '../../lib/storage/keys';
import { lsSet } from '../../lib/storage/local';

export const START = typeof location !== 'undefined' ? readUrlLinks(location.search) : null;
if (START && START.join) lsSet(KEYS.pendingJoin, START.join);
/** `?go=` the app was opened with (old `goAfter`), read before the address is cleaned. */
export const startGo: string | null = START ? START.go : null;
