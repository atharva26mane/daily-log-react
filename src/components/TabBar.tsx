// The app's bottom tab bar: the kit's TabBar (.ds-tabbar) on every tab, since the Home restyle (old repo PR #15,
// index.html at 87fa6e1). It keeps the old id (#tabbar) and the old class names (.tabbar, .tab, .on, .tab-add)
// next to the kit's, and the + keeps its name "Add entry".
import { TabBar as KitTabBar } from './kit';

export type { TabName } from '../lib/home/tabs';
import type { TabName } from '../lib/home/tabs';

export function TabBar({ current, onPick }: { current: TabName; onPick: (t: TabName) => void }) {
  return (
    <KitTabBar
      id="tabbar"
      className="tabbar"
      appClasses
      addLabel="Add entry"
      current={current === 'settings' ? 'more' : current}
      onTab={onPick}
      onAdd={() => onPick('add')}
    />
  );
}
