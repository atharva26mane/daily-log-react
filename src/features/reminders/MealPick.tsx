// The meal picker of a reminder linked to a meal: which meal, before or after, and the gap.
// Used in Settings > Reminders and on the AI reminder card.
import { Chip, Chips } from '../../components/kit';
import { MEAL_GAPS, MEALS, mealGapText, type MealLink } from '../../lib/reminders/meal';
import { Note } from '../../components/kit';

const MEAL_LABEL: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };

/** Meal, before or after, and the gap, for a reminder linked to a meal ("20 min after lunch"). */
export function MealPick({ id, link, onChange }: { id: string; link: MealLink; onChange: (l: MealLink) => void }) {
  return (
    <div className="r4-meal" id={id} role="group" aria-label={'Linked to a meal: ' + mealGapText(link)}>
      <Chips className="r4-meal-row">
        {MEALS.map((m) => (
          <Chip
            key={m}
            data-meal={m}
            className={link.meal === m ? 'on' : undefined}
            selected={link.meal === m}
            onClick={() => onChange({ ...link, meal: m })}
          >
            {MEAL_LABEL[m]}
          </Chip>
        ))}
      </Chips>
      <Chips className="r4-meal-row">
        {(['before', 'after'] as const).map((r) => (
          <Chip
            key={r}
            data-rel={r}
            className={link.rel === r ? 'on' : undefined}
            selected={link.rel === r}
            onClick={() => onChange(r === link.rel ? link : { ...link, rel: r, gap: r === 'after' ? 20 : 30 })}
          >
            {r === 'before' ? 'Before' : 'After'}
          </Chip>
        ))}
        {MEAL_GAPS[link.rel].map((g) => (
          <Chip
            key={g}
            data-gap={g}
            className={link.gap === g ? 'on' : undefined}
            selected={link.gap === g}
            onClick={() => onChange({ ...link, gap: g })}
          >
            {g} min
          </Chip>
        ))}
      </Chips>
      <Note>
        {mealGapText(link).replace(/^./, (c) => c.toUpperCase())}. It moves when you log {link.meal} earlier or later.
      </Note>
    </div>
  );
}
