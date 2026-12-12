import { IconDrop, IconHistory, IconHome, IconPlus, IconSettings } from '../design/icons';

export type TabName = 'home' | 'water' | 'add' | 'history' | 'settings';

/** Bottom tab bar, same markup and classes as the old #tabbar. */
export function TabBar({ current, onPick }: { current: TabName; onPick: (t: TabName) => void }) {
  const tab = (name: Exclude<TabName, 'add'>, label: string, Icon: typeof IconHome) => (
    <button
      type="button"
      className={'tab' + (current === name ? ' on' : '')}
      data-tab={name}
      aria-current={current === name ? 'page' : undefined}
      onClick={() => onPick(name)}
    >
      <Icon />
      <span>{label}</span>
    </button>
  );
  return (
    <nav className="tabbar" id="tabbar" aria-label="Main">
      <div className="tabbar-in">
        {tab('home', 'Home', IconHome)}
        {tab('water', 'Water', IconDrop)}
        <button
          type="button"
          className="tab tab-add"
          data-tab="add"
          aria-label="Add entry"
          onClick={() => onPick('add')}
        >
          <IconPlus />
          <span>Add</span>
        </button>
        {tab('history', 'History', IconHistory)}
        {tab('settings', 'Settings', IconSettings)}
      </div>
    </nav>
  );
}
