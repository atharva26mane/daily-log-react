// Simple, short words. The title is themed to the world; the line under it says plainly what to do.
import type { WorldId } from '../../lib/settings/look';

export type StateKind = 'empty' | 'noResults' | 'error' | 'offline';

const TITLES: Record<WorldId, Record<StateKind, string>> = {
  forest: {
    empty: 'Nothing planted yet',
    noResults: 'No trail found',
    error: 'A branch fell',
    offline: 'Deep in the woods',
  },
  volcano: {
    empty: 'The forge is cold',
    noResults: 'Only ash here',
    error: 'Something cracked',
    offline: 'Deep underground',
  },
  himalaya: {
    empty: 'Fresh snow, no steps',
    noResults: 'Lost in the clouds',
    error: 'The path is blocked',
    offline: 'No signal up here',
  },
  ocean: {
    empty: 'Calm, empty water',
    noResults: 'Nothing in the net',
    error: 'Rough waves',
    offline: 'Far out at sea',
  },
  monsoon: {
    empty: 'No drops yet',
    noResults: 'Washed away',
    error: 'The storm broke it',
    offline: 'The lines are down',
  },
};
const TEXT: Record<StateKind, string> = {
  empty: 'Add your first one.',
  noResults: 'Try another word.',
  error: 'It did not work. Try again.',
  offline: 'No internet. Your logs stay on this phone.',
};

export const stateWords = (w: WorldId, k: StateKind) => ({ title: TITLES[w][k], text: TEXT[k] });
