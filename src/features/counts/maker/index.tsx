// "Ask AI" for counters: the person says their problem, gets a proposal with a preview, and nothing is saved
// until they tap Create. When a counter cannot do it, a feature request they can send (only on tap).
import { useEffect, useRef, useState } from 'react';
import { setSettings } from '../../../app/actions';
import { cloud } from '../../../app/cloud';
import { useStore } from '../../../app/useStore';
import { Button } from '../../../components/kit';
import { supabaseDb } from '../../../lib/admin/db';
import { featureRequestText, sendFeedback } from '../../../lib/admin/feedback';
import { AiClient } from '../../../lib/ai/client';
import { CRISIS_MSG, isCrisis } from '../../../lib/ai/crisis';
import {
  MISSING,
  TEXT_MAX,
  askAi,
  controlDraft,
  editTooLong,
  isUrge,
  localEdit,
  localMake,
  namedDraft,
  pickMarks,
  type MakerAnswer,
  type Missing,
} from '../../../lib/ai/counterMaker';
import { getSupabase } from '../../../lib/supabase/client';
import { getTodayKey } from '../../../lib/time/day';
import {
  COUNTER_MAX,
  COUNT_LOOKS,
  MARK_MAX,
  counterCheck,
  counterSave,
  counters,
  type CounterDraft,
} from '../../../lib/track/counters';
import './maker.css';

const ai = new AiClient({ isOn: () => cloud.aiOn(), server: (b, ms) => cloud.aiServer(b, ms) });

const EXAMPLES = [
  'I say too many bad words',
  'How much chai do I drink?',
  'I keep looking at my phone',
  'Count my steps',
];
const HOW_EDIT = 'Try: add Almost, remove Almost, call it Gym, or change the look.';

interface Msg {
  me: boolean;
  t: string;
}

export function CounterMaker({
  counterId,
  start,
  onDone,
}: {
  counterId?: string;
  /** Words said in the AI chat: the counter offered there is ready to create. */
  start?: string;
  onDone: (savedId?: string) => void;
}) {
  const store = useStore();
  const list = counters(store.settings);
  const editing = list.find((c) => c.id === counterId);
  const fromSaved = (): CounterDraft | null =>
    editing ? { name: editing.name, look: editing.look, marks: editing.marks.map((m) => m.label) } : null;

  const [offered] = useState(() => (start ? controlDraft(start) : null));
  const [msgs, setMsgs] = useState<Msg[]>(() =>
    offered && start
      ? [
          { me: true, t: start },
          { me: false, t: 'Like this? You can change the name. Tap Create to keep it.' },
        ]
      : [],
  );
  const [draft, setDraft] = useState<CounterDraft | null>(() => offered || fromSaved());
  const [ask, setAsk] = useState<{ words: string; draft: CounterDraft | null } | null>(null);
  const [cant, setCant] = useState<{
    words: string;
    missing: Missing;
    state: '' | 'sending' | 'failed' | 'sent';
  } | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // a slow answer must not land after "Start over" or after leaving
  const turn = useRef(0);
  const asked = useRef(false);
  const sending = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(
    () => () => {
      turn.current++;
    },
    [],
  );
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [msgs, draft, cant, busy]);

  const full = !editing && list.length >= COUNTER_MAX;
  const problem = draft ? counterCheck(draft, list, editing?.id) : '';
  const say = (t: string, me = false) => setMsgs((m) => m.concat({ me, t }));

  const propose = (d: CounterDraft, line?: string) => {
    setDraft(d);
    setAsk(null);
    setCant(null);
    say(line || (editing ? 'Like this? Save to keep it.' : 'Like this? Tap Create to keep it.'));
  };

  const answer = (a: MakerAnswer, words: string) => {
    // the AI's answer was refused: say why, and do not quietly use the phone rules instead
    if (a.kind === 'rejected') {
      setAsk(null);
      setCant(null);
      return say('The AI suggested a counter I cannot use: ' + a.reason + ' Try saying it in other words.');
    }
    if ((a.kind === 'counter' || a.kind === 'ask') && a.notes?.length) say(a.notes.join(' '));
    if (a.kind === 'counter' && isUrge(words))
      return propose(
        a.draft,
        'Good that you want to work on this. I kept the name neutral, and you can change it. Tap Create to keep it.',
      );
    if (a.kind === 'counter' || (a.kind === 'ask' && asked.current)) return propose(a.draft);
    if (a.kind === 'ask') {
      asked.current = true;
      setAsk({ words, draft: a.draft });
      return say('I can count that. Which moments do you want to catch?');
    }
    if (a.kind === 'unsure' && !asked.current) {
      asked.current = true;
      setAsk({ words, draft: null });
      return say('What should one tap mean? Say the thing in a few words.');
    }
    setAsk(null);
    setCant({ words, missing: a.kind === 'cant' ? a.missing : 'other', state: '' });
    say('I can’t make this one yet. I build things you tap. You can send it as a feature request.');
  };

  const submit = async (raw: string) => {
    const t = raw.trim().slice(0, TEXT_MAX);
    if (!t || busy) return;
    setText('');
    say(t, true);
    if (isCrisis(t)) return say(CRISIS_MSG);

    if (draft) {
      const long = editTooLong(t);
      if (long) return say(long);
      const simple = localEdit(t, draft);
      if (simple) {
        const bad = counterCheck(simple, list, editing?.id);
        return bad ? say(bad) : propose(simple, 'Changed. Your old taps stay.');
      }
    }
    if (ask?.draft) {
      const picked = pickMarks(t, ask.draft);
      if (picked) return propose(picked);
    }

    const words = ask ? (ask.words + '. ' + t).slice(0, TEXT_MAX) : t;
    const mine = ++turn.current;
    setBusy(true);
    const found = await askAi(
      { text: words, asked: asked.current, current: draft },
      {
        online: navigator.onLine,
        aiOn: cloud.aiOn(),
        generate: (b, ms) => ai.generate(b, ms),
        server: (b, ms) => cloud.aiServer(b, ms),
      },
    );
    if (mine !== turn.current) return;
    setBusy(false);
    if (found) return answer(found, words);

    // rules on the phone
    if (draft) {
      const other = localMake(t);
      // while changing a saved counter, do not swap it for another one
      if (editing || other.kind === 'unsure' || (isUrge(t) && draft.name === 'Urge control')) return say(HOW_EDIT);
      return answer(other, t);
    }
    let a = localMake(t);
    if (ask && a.kind === 'unsure') {
      const d = namedDraft(t);
      a = d ? { kind: 'counter', draft: d } : a;
    }
    answer(a, ask ? words : t);
  };

  const reset = () => {
    turn.current++;
    asked.current = false;
    setBusy(false);
    setMsgs([]);
    setDraft(fromSaved());
    setAsk(null);
    setCant(null);
    setText('');
  };

  const create = () => {
    if (!draft) return;
    const s = store.settings;
    if (counterCheck(draft, counters(s), editing?.id)) return;
    const next = counterSave(s, draft, getTodayKey(), editing?.id);
    const id = editing?.id || counters(next).find((c) => !list.some((o) => o.id === c.id))?.id;
    setSettings(next);
    onDone(id);
  };

  const send = async () => {
    if (!cant || sending.current) return;
    const me = cloud.me;
    if (!me || !navigator.onLine) return setCant({ ...cant, state: 'failed' });
    sending.current = true;
    const mine = turn.current;
    setCant({ ...cant, state: 'sending' });
    let ok = false;
    try {
      const msg = featureRequestText(cant.words, MISSING[cant.missing]);
      ok = (await sendFeedback(supabaseDb(getSupabase()), me, msg)).ok;
    } catch {
      ok = false;
    }
    sending.current = false;
    if (mine === turn.current) setCant({ ...cant, state: ok ? 'sent' : 'failed' });
  };

  const tapInstead = () => {
    if (!cant) return;
    const d: CounterDraft =
      cant.missing === 'steps'
        ? { name: 'Walks', look: 'tune', marks: ['Short walk', 'Long walk'] }
        : { name: 'My counter', look: 'slate', marks: ['Done'] };
    propose(d, 'Here is one you tap yourself.');
  };

  const chips: { t: string; go: () => void }[] = [];
  if (ask?.draft) {
    const d = ask.draft;
    chips.push({ t: d.marks.length === 2 ? 'Both' : 'All of them', go: () => propose(d) });
    d.marks.forEach((m) => chips.push({ t: 'Only “' + m + '”', go: () => propose({ ...d, marks: [m] }) }));
  } else if (draft) {
    if (draft.marks.length < MARK_MAX && !draft.marks.some((m) => m.toLowerCase() === 'almost'))
      chips.push({
        t: 'Add “Almost”',
        go: () => propose({ ...draft, marks: draft.marks.concat('Almost') }, 'Added. Your old taps stay.'),
      });
    chips.push({
      t: 'Change the look',
      go: () =>
        propose(
          { ...draft, look: COUNT_LOOKS[(COUNT_LOOKS.indexOf(draft.look) + 1) % COUNT_LOOKS.length] },
          'How about this one?',
        ),
    });
  }

  return (
    <section className="cm" aria-label="Ask AI for a counter">
      <header className="cm-head">
        <h2>{editing ? 'Change it' : 'Ask AI'}</h2>
        <Button variant="ghost" onClick={reset}>
          Start over
        </Button>
        <Button variant="secondary" onClick={() => onDone()}>
          Close
        </Button>
      </header>

      <div className="cm-chat" aria-live="polite">
        {!msgs.length && !editing && !full && (
          <>
            <p className="cm-hero">Tell me what you want to work on.</p>
            <p>Say it in your own words. I make the counter, you tap it.</p>
            {EXAMPLES.map((e) => (
              <button type="button" className="cm-example" key={e} onClick={() => void submit(e)}>
                {e}
              </button>
            ))}
          </>
        )}
        {full && <p>You have {COUNTER_MAX} counters, the most there can be. Remove one to add another.</p>}
        {!msgs.length && editing && <p>Say what to change. {HOW_EDIT}</p>}
        {msgs.map((m, i) => (
          <p key={i} className={m.me ? 'cm-me' : 'cm-ai'}>
            {m.t}
          </p>
        ))}
        {busy && <p className="cm-ai">Thinking...</p>}

        {draft && !cant && !busy && (
          <div className={'cm-card cm-' + draft.look} data-testid="cm-preview">
            <div className="cm-title">
              <b>{draft.name}</b>
              <span>{draft.look === 'slate' ? 'Slate' : 'Tune'}</span>
            </div>
            <ul>
              {draft.marks.map((m, i) => (
                <li key={i}>
                  <span>{m}</span>
                  <i aria-hidden="true" className={'cm-sign cm-t' + i} />
                </li>
              ))}
            </ul>
            {problem && <p role="alert">{problem}</p>}
            <Button variant="primary" block haptic="success" disabled={!!problem} onClick={create}>
              {editing ? 'Save changes' : 'Create'}
            </Button>
          </div>
        )}

        {cant && (
          <div className="cm-ticket">
            <b>Feature request</b>
            <p>
              <strong>You said:</strong> {cant.words}
            </p>
            <p>
              <strong>Missing:</strong> {MISSING[cant.missing]}
            </p>
            {cant.state === 'sent' ? (
              <p role="status">Sent. Your name and email go with it, so the admin knows who asked.</p>
            ) : (
              <>
                <p>It is sent only if you tap Send, with your name and email.</p>
                {cant.state === 'failed' && (
                  <p role="alert">Not sent. Check your internet or sign-in, then try again.</p>
                )}
                <Button variant="primary" block disabled={cant.state === 'sending'} onClick={() => void send()}>
                  {cant.state === 'sending' ? 'Sending...' : 'Send the request'}
                </Button>
                <Button variant="ghost" block onClick={reset}>
                  No thanks
                </Button>
              </>
            )}
            {!full && (
              <Button variant="secondary" block onClick={tapInstead}>
                Make a tap button instead
              </Button>
            )}
          </div>
        )}

        {!busy && !cant && chips.length > 0 && (
          <div className="cm-chips">
            {chips.map((c) => (
              <Button
                key={c.t}
                variant="secondary"
                onClick={() => {
                  say(c.t, true);
                  c.go();
                }}
              >
                {c.t}
              </Button>
            ))}
          </div>
        )}
      </div>

      <form
        className="cm-say"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(text);
        }}
      >
        <input
          aria-label="Your problem"
          placeholder={draft ? 'Say what to change' : 'Type your problem'}
          maxLength={TEXT_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button variant="primary" type="submit" disabled={busy || full || !text.trim()}>
          Send
        </Button>
      </form>
      <div ref={end} />
    </section>
  );
}
