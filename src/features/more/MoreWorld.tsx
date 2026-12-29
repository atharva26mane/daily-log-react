// More in the living worlds: a path through the world. Every place is a thing standing beside it with a live line
// on its plate, and a signpost at the end points to Share today, Invite a friend and Settings.
import { useSyncExternalStore, type CSSProperties } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { haptic, Icon, type IconName } from '../../components/kit';
import type { WorldId } from '../../lib/settings/look';
import { lbSubscribe, lbVersion, S as LB } from '../friends/lbStore';
import { invite, sharePicture } from '../settings/shareActions';
import { useHomeBus, useNow } from '../today/homeBus';
import { DRIFT, VIEW, type PlaceId } from './art';
import { placeLines } from './lines';
import { useApproved } from './look';
import { MORE_PLACES } from './places';
import { PlaceThing, Sprite } from './Thing';
import '../../design/worlds/more.css';
import './more.worlds.css';

const PATH = 'M50 0 C50 6 38 8 36 14 S64 26 64 34 S36 46 36 54 S64 66 64 74 S42 86 44 92 S50 98 50 100';

function Sign({
  id,
  icon,
  label,
  sub,
  onClick,
}: {
  id: string;
  icon: IconName;
  label: string;
  sub: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      id={id}
      className="mrw-sign"
      onClick={() => {
        haptic('tap');
        onClick();
      }}
    >
      <span className="mrw-plank">
        <Icon name={icon} />
        <span>
          <b>{label}</b>
          <small>{sub}</small>
        </span>
      </span>
    </button>
  );
}

export function MoreWorld({ world }: { world: WorldId }) {
  const s = useStore();
  const bus = useHomeBus();
  const now = useNow(30000);
  const approved = useApproved();
  useSyncExternalStore(lbSubscribe, lbVersion);
  const line = placeLines({
    data: s.data,
    settings: s.settings,
    goal: s.waterTarget,
    now,
    member: LB.me.member,
    snippets: { ...bus.snippets, ready: bus.snippets.ready || approved },
  });
  const [dSrc, dW, dH, dN, falls] = DRIFT[world];
  return (
    <div className="mrw" data-w={world}>
      <div className="mrw-trail">
        <svg className="mrw-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={PATH} />
          <path d={PATH} className="mrw-path-in" />
        </svg>
        <div className={'mrw-drift' + (falls ? ' mrw-fall' : '')} aria-hidden="true">
          {[0, 1].map((i) => (
            <span key={i}>
              <Sprite src={dSrc} w={dW} h={dH} n={dN} />
            </span>
          ))}
        </div>
        {MORE_PLACES.map(([id, label, icon, , sheet, arg], i) => {
          const un = id === 'snippets' ? bus.snippets.unseen : 0;
          return (
            <button
              key={id}
              type="button"
              id={'more-' + id}
              className="mrw-stop"
              style={{ '--i': i } as CSSProperties}
              onClick={() => {
                haptic('tap');
                ui.open(sheet, arg);
              }}
            >
              <span className="mrw-thing" aria-hidden="true">
                <PlaceThing world={world} id={id as PlaceId} />
              </span>
              {un > 0 && (
                <span className="mrw-n" aria-hidden="true">
                  {un > 9 ? '9+' : un}
                </span>
              )}
              <span className="mrw-plate">
                <b>
                  <Icon name={icon} />
                  {label}
                </b>
                {un > 0 && <span className="ds-sr">, {un} new</span>}
                <small>{line[id as PlaceId]}</small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mrw-end">
        <div className="mrw-view" aria-hidden="true" style={{ backgroundImage: 'url("' + VIEW[world] + '")' }} />
        <div className="mrw-post">
          <Sign
            id="more-share"
            icon="share"
            label="Share today"
            sub="Your day as a picture"
            onClick={() => void sharePicture()}
          />
          <Sign
            id="more-invite"
            icon="heart"
            label="Invite a friend"
            sub="Send the app link"
            onClick={() => void invite()}
          />
          <Sign
            id="more-settings"
            icon="settings"
            label="Settings"
            sub="Account, world, backup"
            onClick={() => ui.setTab('settings')}
          />
        </div>
      </div>
    </div>
  );
}
