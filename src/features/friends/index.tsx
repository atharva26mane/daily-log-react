// Friends: the leaderboard sheet ('friends') and the group invite sheet ('invite', `?join=` links).
// Also keeps my weekly score uploaded (old leaderboard block: renderMain wrap, 2 min, background, first load).
import { useEffect } from 'react';
import { FriendsSheet } from './FriendsSheet';
import { InviteSheet } from './InviteSheet';
import { startScoreSync } from './lbStore';

export { showInvite, startGo } from './InviteSheet';

/** Always mounted while the app is open. */
export function FriendsLayer() {
  useEffect(() => startScoreSync(), []);
  return (
    <>
      <FriendsSheet />
      <InviteSheet />
    </>
  );
}
