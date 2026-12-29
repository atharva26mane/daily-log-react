// One look for empty, no-results, error and offline screens, themed to the chosen world.
import { Button, EmptyState } from '../../components/kit';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { worldOf } from '../../lib/settings/look';
import { StateArt } from './art';
import { stateWords, type StateKind } from './words';

export interface StateViewProps {
  kind: StateKind;
  /** Overrides the world's words when the screen needs its own. */
  title?: string;
  text?: string;
  /** The one button (e.g. "Try again", "Clear search"). Left out = no button. */
  action?: { label: string; onClick: () => void };
  className?: string;
}

export function StateView({ kind, title, text, action, className }: StateViewProps) {
  const world = worldOf(lsGet(KEYS.theme));
  const words = stateWords(world, kind);
  return (
    <EmptyState
      className={className}
      art={<StateArt world={world} />}
      title={title ?? words.title}
      text={text ?? words.text}
      action={
        action && (
          <Button variant="primary" onClick={action.onClick}>
            {action.label}
          </Button>
        )
      }
    />
  );
}
