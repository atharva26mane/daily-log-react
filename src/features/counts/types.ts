// The contract between the Counters screen and the two looks (slate/, tune/).
import type { Counter } from '../../lib/track/counters';
import type { WorldId } from '../../lib/settings/look';

export interface BoardProps {
  counter: Counter;
  /** null = the previous ("classic") design. */
  world: WorldId | null;
  /** Today's marks, oldest first. `mark` is an index into counter.marks. */
  taps: { id: string; mark: number; time: number }[];
  /** Today's total for each mark, same order as counter.marks. */
  counts: number[];
  /** Saves one mark. */
  onTap: (markIndex: number) => void;
  /** Takes back the newest mark. */
  onUndo: () => void;
}
