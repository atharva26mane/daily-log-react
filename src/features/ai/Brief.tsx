// The first thing on the AI page: the morning brief (before noon) and one-tap follow-ups. All of it is worked
// out on the phone (lib/ai/brief.ts); nothing is sent until a chip is tapped.
import { followUps, morningBrief, usualNow, type FollowUp } from '../../lib/ai/brief';
import { useStore } from '../../app/useStore';
import { Chip } from '../../components/kit';

export function Brief({ onSend }: { onSend: (text: string) => void }) {
  const s = useStore();
  const now = new Date();
  // a new user with nothing saved gets no "no water yesterday"
  const used = Object.keys(s.data).length > 0 || !!s.settings.todos?.length || !!s.settings.reminders?.custom?.length;
  if (!used) return null;
  const h = now.getHours();
  const b = h >= 4 && h < 12 ? morningBrief(now, s) : null;
  const chips: FollowUp[] =
    s.settings.aiStarters === false
      ? []
      : [
          ...followUps(now, s),
          ...usualNow(now, s).map((u) => ({ label: 'Usual: ' + u.text, text: 'I had ' + u.text })),
        ];
  if (!b && !chips.length) return null;
  return (
    <div className="r2-brief">
      {b ? (
        <section className="r2-brief-card" aria-label="Morning brief">
          <h3>Your morning</h3>
          <p>{b.water.line}</p>
          {b.sleep ? <p>{b.sleep.line}</p> : null}
          {b.todos.length ? (
            <>
              <h4>To do today</h4>
              <ul>
                {b.todos.slice(0, 4).map((t) => (
                  <li key={t.id}>
                    <span>{t.text}</span>
                    <small>{t.time}</small>
                  </li>
                ))}
              </ul>
              {b.todos.length > 4 ? <small>and {b.todos.length - 4} more</small> : null}
            </>
          ) : null}
          {b.reminders.length ? (
            <>
              <h4>Reminders</h4>
              <ul>
                {b.reminders.slice(0, 4).map((r) => (
                  <li key={r.id}>
                    <span>{r.label}</span>
                    <small>{r.time}</small>
                  </li>
                ))}
              </ul>
              {b.reminders.length > 4 ? <small>and {b.reminders.length - 4} more</small> : null}
            </>
          ) : null}
        </section>
      ) : null}
      {chips.length ? (
        <div className="r2-brief-chips">
          {chips.map((c) => (
            <Chip key={c.text} variant="suggest" data-follow="" onClick={() => onSend(c.text)}>
              {c.label}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
}
