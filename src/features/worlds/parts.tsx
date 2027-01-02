// Pieces every world uses the same way: the cards that only show when needed, the "What happened next?" line.
import { AiMark } from '../ai/assets.svg';
import type { ReactNode } from 'react';
import { LoadBoundary } from '../../app/LoadBoundary';
import { ui } from '../../app/ui';
import { Icon, IconButton, ListRowCard } from '../../components/kit';
import { welcome } from '../../lib/welcome';
import { HealthCards } from '../reminders/Health';
import { CheckinCard, MorningLine, WelcomeCardSlot } from '../today/HomeNext';
import { FriendsCard } from '../today/HomeCards';
import { CountsHome } from '../counts/Home';
import { CustomiseHome } from '../today/HomeLayout';
import { TrackHome } from '../track/HomeTrack';
import type { WorldModel, WorldProps } from './types';
import { useDraft } from '../states/draft';

/**
 * Cards that only show when there is something in them: reminder health, last night's sleep, check-in, habits,
 * medicines, the weekly review, friends. In normal page flow: the scenery behind must stretch with them.
 * A card that breaks is left out; the world stays.
 */
export function Extras({ m, children }: { m: WorldModel; children?: ReactNode }) {
  let want = false;
  try {
    want = welcome.cardShouldShow();
  } catch {
    want = false;
  }
  return (
    <div className="wd-extras" id="wd-extras">
      <LoadBoundary>
        <HealthCards />
      </LoadBoundary>
      {m.show('sleep') && (
        <LoadBoundary>
          <MorningLine />
          {want && (
            <WelcomeCardSlot>
              <ListRowCard
                icon="moon"
                color="var(--cat-sleep)"
                title="Log last night's sleep"
                sub="Two quick taps. It keeps your water plan right."
                data-wl="card"
                onClick={() => ui.open('welcome', 2)}
              />
            </WelcomeCardSlot>
          )}
        </LoadBoundary>
      )}
      {m.show('checkin') && (
        <LoadBoundary>
          <CheckinCard />
        </LoadBoundary>
      )}
      <LoadBoundary>
        <TrackHome past={false} />
      </LoadBoundary>
      <LoadBoundary>
        <CountsHome />
      </LoadBoundary>
      {m.show('friends') && (
        <LoadBoundary>
          <FriendsCard />
        </LoadBoundary>
      )}
      {children}
    </div>
  );
}

/** "Customise Home" (which cards show) at the end of the scene. */
export function WorldFoot() {
  return (
    <div className="wd-foot">
      <CustomiseHome />
    </div>
  );
}

/** "What happened next?": a typed line goes to Talk to AI, the mic listens. */
export function SayLine({ a, className }: { a: WorldProps['a']; className?: string }) {
  // kept as a draft: leaving Home, a reload, an update or the app being closed mid-line used to lose what was typed
  const [t, setT, clearT] = useDraft('world-say');
  return (
    <form
      className={'wd-say' + (className ? ' ' + className : '')}
      onSubmit={(e) => {
        e.preventDefault();
        a.say(t);
        clearT();
      }}
    >
      <button type="button" className="wd-say-ai" aria-label="Open AI" onClick={() => a.say('')}>
        <AiMark cls="mini" />
      </button>
      <input
        id="wd-say"
        aria-label="What happened next?"
        placeholder="What happened next?"
        autoComplete="off"
        enterKeyHint="send"
        value={t}
        onChange={(e) => setT(e.target.value)}
      />
      {t.trim() ? (
        <button type="submit" className="wd-say-btn" aria-label="Send">
          <Icon name="arrow-up" />
        </button>
      ) : (
        <button type="button" className="wd-say-btn" aria-label="Speak" onClick={() => a.speak()}>
          <Icon name="mic" />
        </button>
      )}
    </form>
  );
}

/** Updates bell, top right of every world. */
export function Bell({ m, a }: WorldProps) {
  return (
    <span className="wd-bell">
      <IconButton
        icon="bell"
        variant="plain"
        id="hx-bell"
        label={m.bell ? 'Updates, ' + m.bell + ' new' : 'Updates'}
        onClick={() => a.openUpdates()}
      />
      {m.bell > 0 && <i aria-hidden="true">{m.bell > 9 ? '9+' : m.bell}</i>}
    </span>
  );
}
