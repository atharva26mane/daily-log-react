// More tab (ask "Simpler screens and More tab", part 4): one clean page with every place that is not logging,
// then Share today, Invite a friend and, at the bottom, Settings (which opens the Settings page as before).
import { ui } from '../../app/ui';
import { PageHeader, SettingsGroup, SettingsRow, Tile, TileGrid } from '../../components/kit';
import { invite, sharePicture } from '../settings/shareActions';
import { WorldBand } from '../worlds/band';
import { useWorldId } from './look';
import { MoreWorld } from './MoreWorld';
import { MORE_PLACES } from './places';
import './more.css';

export function MorePage() {
  const world = useWorldId();
  if (world)
    return (
      <div id="more-page" className="mo-page ds-body">
        <main className="mo-scroll" aria-label="More">
          <WorldBand screen="more" title={<PageHeader title="More" className="mo-title" />} />
          <MoreWorld world={world} />
        </main>
      </div>
    );
  return (
    <div id="more-page" className="mo-page ds-body">
      <main className="mo-scroll" aria-label="More">
        <PageHeader title="More" className="mo-title" />
        <TileGrid cols={3} className="mo-tiles">
          {MORE_PLACES.map(([id, label, icon, color, sheet, arg]) => (
            <Tile
              key={id}
              id={'more-' + id}
              className="mo-tile"
              icon={icon}
              color={color}
              label={label}
              onClick={() => ui.open(sheet, arg)}
            />
          ))}
        </TileGrid>
        <SettingsGroup className="mo-group">
          <SettingsRow
            id="more-share"
            icon="share"
            color="var(--cat-move)"
            label="Share today"
            sub="Your day as a picture"
            chevron={false}
            onClick={() => void sharePicture()}
          />
          <SettingsRow
            id="more-invite"
            icon="heart"
            color="var(--cat-mood)"
            label="Invite a friend"
            sub="Send the app link"
            chevron={false}
            onClick={() => void invite()}
          />
        </SettingsGroup>
        <SettingsGroup className="mo-group">
          <SettingsRow
            id="more-settings"
            icon="settings"
            color="var(--cat-sleep)"
            label="Settings"
            sub="Account, water, reminders, theme, backup"
            onClick={() => ui.setTab('settings')}
          />
        </SettingsGroup>
      </main>
    </div>
  );
}
