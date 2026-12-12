// Card accent per category, as theme tokens (so cards follow Forest / Volcano / Himalaya and light / dark).
const MAP: Record<string, string> = {
  water: 'var(--cat-water)',
  food: 'var(--cat-food)',
  fibre: 'var(--cat-move)',
  gudlax: 'var(--cat-meds)',
  medicines: 'var(--cat-meds)',
  stool: 'var(--cat-body)',
  symptoms: 'var(--bad)',
  sleep: 'var(--cat-sleep)',
  weight: 'var(--cat-body)',
  todo: 'var(--cat-move)',
  reminder: 'var(--cat-food)',
  plan: 'var(--warn)',
  action: 'var(--accent)',
  notes: 'var(--accent)',
};
export const catColor = (cat: string): string => MAP[cat] || MAP.notes;
