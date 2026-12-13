// The design kit (ported from the old repo's design/ folder). Import from here:
//   import { Button, Card, haptic } from '../components/kit';
// Importing the kit loads its CSS (kit.css) and starts the shared press state (.is-pressed).
// Tokens are in src/design/tokens.css, rules in src/design/RULES.md.
import './kit.css';
import { initPress } from './press';

if (typeof document !== 'undefined') initPress(document);

export { cx } from './cx';
export { haptic, HAPTIC_PATTERN, type HapticType } from './haptic';
export { anim, clearAnims, cssMs, enter, leave, pop, reducedMotion } from './motion';
export { PRESSABLE } from './press';
export { Icon, iconSvg, ICON_NAMES, type IconName, type IconProps, type IconSize } from './Icon';
export { ICONS } from './icons-data';

export { Button, type ButtonProps, type ButtonVariant } from './Button';
export { IconButton, type IconButtonProps } from './IconButton';
export { Fab, type FabProps } from './Fab';
export { Card, Divider, type CardProps } from './Card';
export { HeroCard, type HeroCardProps } from './HeroCard';
export { ListRowCard, type ListRowCardProps } from './ListRowCard';
export { AlertCard, type AlertCardProps, type AlertTone } from './AlertCard';
export { Chip, Chips, ChoiceChips, type ChipProps, type ChipsProps } from './Chip';
export { TextField, type TextFieldProps } from './TextField';
export { SearchField, type SearchFieldProps } from './SearchField';
export { AIInputBar, type AIInputBarProps } from './AIInputBar';
export { Switch, type SwitchProps } from './Switch';
export { Stepper, stepperValue, type StepperProps } from './Stepper';
export { Slider, type SliderProps } from './Slider';
export { SegmentedControl, type SegmentedControlProps, type SegOption } from './SegmentedControl';
export { Tile, TileGrid, type TileGridProps, type TileProps } from './TileGrid';
export { SettingsGroup, SettingsRow, type SettingsRowProps } from './SettingsRow';
export { TabBar, KIT_TABS, type KitTab, type TabBarProps } from './TabBar';
export { PageHeader, type PageHeaderProps } from './PageHeader';
export { BottomSheet, type BottomSheetProps } from './BottomSheet';
export { clearToasts, showToast, ToastHost, type ToastHostProps, type ToastOptions } from './Toast';
export { EmptyState, WaterGlassArt, type EmptyStateProps } from './EmptyState';
export { dayLabel, WeekStrip, type WeekDay, type WeekStripProps } from './WeekStrip';
export { SwipeList, SwipeRow, SwipeRowContent, type SwipeRowProps } from './SwipeRow';
export { Tick, type TickProps } from './Tick';
export { CountDot, countText, type CountDotProps } from './CountDot';
export { Ring, type RingProps } from './Ring';
export { MoodShape, type MoodShapeProps } from './MoodShape';
export { MoodPicker, type MoodPickerProps } from './MoodPicker';
export { MOOD_LABELS } from './mood';
export { SheetHead } from './SheetHead';
export { AttrSeg, DoneHead, Field, FormRow, GoalStepper, Note, type FormRowProps } from './FormRows';
