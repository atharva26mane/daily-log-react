// Bottom tab bar (.ds-tabbar): Home, Water, +, History, Settings, the same on every screen. The current tab
// is accent with a filled icon. `static` keeps it in the page flow (gallery, mock-ups).
// The app's own tab bar (src/components/TabBar.tsx) stays until the new Home switches over to this one.
import type { ReactNode } from 'react';
import { cx } from './cx';
import { Fab } from './Fab';
import { haptic } from './haptic';
import { Icon, type IconName } from './Icon';
import { CountDot } from './CountDot';

export type KitTab = 'home' | 'water' | 'add' | 'history' | 'settings';

export interface KitTabDef {
  tab: KitTab;
  label: string;
  icon: IconName;
}
export const KIT_TABS: KitTabDef[] = [
  { tab: 'home', label: 'Home', icon: 'home' },
  { tab: 'water', label: 'Water', icon: 'drop' },
  { tab: 'add', label: 'Add', icon: 'plus' },
  { tab: 'history', label: 'History', icon: 'history' },
  { tab: 'settings', label: 'Settings', icon: 'settings' },
];

export interface TabBarProps {
  current: KitTab;
  onTab?: (tab: KitTab) => void;
  /** The + (FAB). */
  onAdd?: () => void;
  /** Count dots: a number, or 'dot'. */
  badges?: Partial<Record<KitTab, number | 'dot'>>;
  static?: boolean;
  label?: string;
  className?: string;
  /** Extra content after the bar (rare). */
  children?: ReactNode;
}

export function TabBar({
  current,
  onTab,
  onAdd,
  badges = {},
  static: isStatic,
  label = 'Main',
  className,
  children,
}: TabBarProps) {
  return (
    <nav className={cx('ds-tabbar', isStatic && 'ds-tabbar--static', className)} aria-label={label}>
      <div className="ds-tabbar-in">
        {KIT_TABS.map((t) => {
          if (t.tab === 'add') return <Fab key="add" label="Add" data-tab="add" onClick={() => onAdd?.()} />;
          const on = t.tab === current;
          const b = badges[t.tab];
          return (
            <button
              key={t.tab}
              type="button"
              className="ds-tab"
              data-tab={t.tab}
              aria-current={on ? 'page' : undefined}
              onClick={() => {
                haptic('tap');
                onTab?.(t.tab);
              }}
            >
              <span className="ds-tab-ic">
                <Icon name={t.icon} fill={on} />
                {b === 'dot' ? <CountDot dot /> : b ? <CountDot count={b} /> : null}
              </span>
              {t.label}
            </button>
          );
        })}
      </div>
      {children}
    </nav>
  );
}
