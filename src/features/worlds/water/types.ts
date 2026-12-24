// What a world's water scene gets: live numbers only, no copies.
import type { WorldModel } from '../types';

export interface SceneProps {
  m: WorldModel;
  /** Share of the goal the scene shows, 0..1: today's water, plus what is being poured right now. */
  f: number;
  reached: boolean;
}
