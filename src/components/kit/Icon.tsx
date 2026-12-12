// Phosphor icon as inline SVG (the old kit's DS.icon). Regular weight by default, fill for active / selected.
import { ICONS, type IconName } from './icons-data';
import { cx } from './cx';

export type { IconName };
export type IconSize = 'sm' | 'lg';

export interface IconProps {
  name: IconName;
  fill?: boolean;
  size?: IconSize;
  className?: string;
  /** Accessible name; without it the icon is hidden from screen readers. */
  label?: string;
}

export function Icon({ name, fill, size, className, label }: IconProps) {
  const g = ICONS[name];
  if (!g) return null;
  const a11y = label
    ? { role: 'img', 'aria-label': label }
    : { 'aria-hidden': true as const, focusable: 'false' as const };
  return (
    <svg
      className={cx('ds-icon', size && 'ds-icon--' + size, className)}
      data-name={name}
      viewBox="0 0 256 256"
      fill="currentColor"
      {...a11y}
      dangerouslySetInnerHTML={{ __html: g[fill ? 1 : 0] }}
    />
  );
}

/** The icon as an SVG string (old DS.icon), for places that build markup. */
export function iconSvg(name: IconName, o: { fill?: boolean; size?: IconSize; cls?: string } = {}): string {
  const g = ICONS[name];
  if (!g) return '';
  const cls = 'ds-icon' + (o.size ? ' ds-icon--' + o.size : '') + (o.cls ? ' ' + o.cls : '');
  return (
    '<svg class="' +
    cls +
    '" data-name="' +
    name +
    '" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">' +
    g[o.fill ? 1 : 0] +
    '</svg>'
  );
}

export const ICON_NAMES = Object.keys(ICONS) as IconName[];
