// "Track signal" sheet (#ts-modal): urine colour, body, mood and cravings, then tips.
// Port of old index.html block `track-signal` (12954-13116: rowHtml, form, result, bar, paint, build,
// save, askAi, open, close). The "+ sheet" card that opens it belongs to the add sheet (ui.open('signal')).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { schedSoon } from '../../app/native';
import { Button, Icon, IconButton, MoodShape } from '../../components/kit';
import { readLook } from '../../app/body';
import { useDraft } from '../states/draft';
import { ui } from '../../app/ui';
import { store } from '../../lib/storage/store';
import {
  askAiMessage,
  BODY,
  MIND,
  MOODS,
  NOTE_MAX,
  NOTE_PLACEHOLDER,
  planLine,
  resultTitle,
  saveButton,
  saveSignals,
  segClass,
  SIGNAL_LEAD,
  tips,
  toggleAnswer,
  URINE,
  urineNote,
  words,
  type SigRowDef,
  type SignalAnswers,
} from '../../lib/waterPlan/signal';
import { AiMark } from '../ai/assets.svg';
import { addEntries, saveSettingsWith } from './actions';
import { buzz, glimmer } from './fx';
import { v2Plan } from './model';
import { DropSvg, SIC, TS_CARD, TS_GLIM } from './signal.svg';
import { UrineQuick } from './UrineQuick';
import { WaterOverlay } from './WaterOverlay';

/** Living worlds: the form is one short part at a time (the previous design shows all parts under each other). */
const PARTS = ['Urine', 'Body', 'Mood', 'Note'] as const;
type Part = (typeof PARTS)[number];

export function SignalSheet() {
  return (
    <WaterOverlay name="signal" id="ts-modal" labelledBy="ts-title" sheetClass="ts-page" backdrop={false}>
      <SignalBody />
    </WaterOverlay>
  );
}

function SignalBody() {
  const [note, setNote, clearNote] = useDraft('water-signal-note');
  const [A, setA] = useState<SignalAnswers>(() => (note.trim() ? { note: note.trim() } : {}));
  const [view, setView] = useState<'form' | 'done'>('form');
  const [last, setLast] = useState<{ words: string[]; note: string } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const parts = readLook() === 'worlds';
  const [part, setPart] = useState<Part>('Urine');
  const off = (p: Part) => parts && part !== p;
  /** Something is picked in this part. */
  const has = (p: Part) => {
    const on = (k: string) => A[k as keyof SignalAnswers] !== undefined && A[k as keyof SignalAnswers] !== null;
    if (p === 'Urine') return on('urine');
    if (p === 'Body') return BODY.some((r) => on(r[0]));
    if (p === 'Mood') return on('mood') || MIND.some((r) => on(r[0]));
    return !!A.note;
  };
  const close = () => ui.close('signal');
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, []);
  useEffect(() => {
    if (view !== 'done') return;
    if (body.current) body.current.scrollTop = 0;
    const big = body.current?.querySelector('.ts-big');
    if (big) {
      const r = big.getBoundingClientRect();
      glimmer(r.left + r.width / 2, r.top + r.height / 2, { n: 16, colors: TS_GLIM });
    }
  }, [view]);

  const pick = (k: string, v: number) => {
    setA(toggleAnswer(A, k, v));
    buzz(6);
  };
  const row = (r: SigRowDef) => (
    <div key={r[0]} className="ts-row">
      <span id={'ts-l-' + r[0]}>{r[1]}</span>
      <div className="ts-seg" role="radiogroup" aria-labelledby={'ts-l-' + r[0]}>
        {r[2].map((c, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={A[r[0]] === i}
            data-ts={r[0]}
            data-v={i}
            className={segClass(A, r[0], i)}
            onClick={() => pick(r[0], i)}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );

  const save = () => {
    const r = saveSignals(store.settings, A, new Date());
    if (!r) return;
    saveSettingsWith(r.settings);
    addEntries(r.key, [r.entry]);
    clearNote();
    setLast({ words: r.words, note: typeof A.note === 'string' ? A.note : '' });
    setView('done');
    schedSoon();
  };
  const askAi = () => {
    const L = last || { words: words(A), note: typeof A.note === 'string' ? A.note : '' };
    const msg = askAiMessage(L.words, L.note);
    close();
    setTimeout(() => ui.open('ai', { send: msg }), 160);
  };

  const u = typeof A.urine === 'number' ? A.urine : null;
  const un = urineNote(A);
  const sb = saveButton(A);
  const pl = view === 'done' ? planLine(v2Plan(new Date()), Date.now()) : null;
  return (
    <>
      <div className="ts-head">
        <h2 id="ts-title">Track signal</h2>
        <IconButton icon="x" label="Close" data-tsa="close" onClick={close} />
      </div>
      <div className="ts-body" id="ts-body" ref={body}>
        {view === 'done' ? (
          <>
            <div className="ts-done">
              <div className="ts-big">
                <Icon name="check" size="lg" />
              </div>
              <h3>Saved</h3>
              <p>{resultTitle(words(A))}</p>
            </div>
            <section className="ds-card ts-card" style={TS_CARD.tips}>
              <h3>
                <i>{SIC.bulb}</i>What helps now
              </h3>
              <ul className="ts-tips">
                {tips(A).map((x, i) => (
                  <li key={i} style={{ '--dot': x[0] } as CSSProperties}>
                    <i></i>
                    <span>{x[1]}</span>
                  </li>
                ))}
              </ul>
            </section>
            {pl ? (
              <section className="ds-card ts-card" style={TS_CARD.water}>
                <h3>
                  <i>{SIC.drop}</i>Water plan
                </h3>
                <div className="ts-plan">
                  <div>
                    <b>{pl.title}</b>
                    <small>{pl.sub}</small>
                  </div>
                </div>
              </section>
            ) : null}
          </>
        ) : (
          <>
            <p className="ts-lead">{SIGNAL_LEAD}</p>
            {parts && (
              <div className="ts-parts" role="tablist" aria-label="Parts of the signal">
                {PARTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    data-part-tab={p}
                    aria-selected={part === p}
                    onClick={() => {
                      buzz(6);
                      setPart(p);
                    }}
                  >
                    {p}
                    {has(p) && <i aria-label="answered" />}
                  </button>
                ))}
              </div>
            )}
            <section className="ds-card ts-card" style={TS_CARD.water} id="ts-quick" hidden={off('Urine')}>
              <h3>
                <i>{SIC.drop}</i>Quick log
              </h3>
              <UrineQuick />
            </section>
            <section className="ds-card ts-card" style={TS_CARD.water} hidden={off('Urine')}>
              <h3>
                <i>{SIC.drop}</i>Urine colour
              </h3>
              <div className="ts-sw" role="radiogroup" aria-label="Urine colour">
                {URINE.map((x, i) => (
                  <button
                    key={i}
                    type="button"
                    className={'ts-drop' + (u === i ? ' on' : '')}
                    role="radio"
                    aria-checked={u === i}
                    aria-label={x[1]}
                    data-ts="urine"
                    data-v={i}
                    onClick={() => pick('urine', i)}
                  >
                    <DropSvg c={x[0]} />
                  </button>
                ))}
              </div>
              <div className="ts-scale">
                <span>Clear</span>
                <span>Dark</span>
              </div>
              <p className="ts-note" aria-live="polite">
                {'bold' in un ? <b>{un.bold}</b> : un.text}
              </p>
            </section>
            <section className="ds-card ts-card" style={TS_CARD.body} hidden={off('Body')}>
              <h3>
                <i>{SIC.body}</i>Body
              </h3>
              {BODY.map(row)}
            </section>
            <section className="ds-card ts-card" style={TS_CARD.mind} hidden={off('Mood')}>
              <h3>
                <i>{SIC.mind}</i>Mood and cravings
              </h3>
              <div className="ts-faces" role="radiogroup" aria-label="Mood">
                {MOODS.map((m, i) => {
                  const on = A.mood === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      className={'ts-face' + (on ? ' on' : '')}
                      role="radio"
                      aria-checked={on}
                      data-ts="mood"
                      data-v={i}
                      onClick={() => pick('mood', i)}
                    >
                      <span className="ts-face-shape" aria-hidden="true">
                        <MoodShape value={i + 1} label="" />
                      </span>
                      {m[1]}
                    </button>
                  );
                })}
              </div>
              {MIND.map(row)}
            </section>
            <section className="ds-card ts-card" hidden={off('Note')}>
              <h3>
                <i>{SIC.note}</i>Anything else
              </h3>
              <textarea
                className="ts-text"
                id="ts-note"
                rows={2}
                maxLength={NOTE_MAX}
                placeholder={NOTE_PLACEHOLDER}
                aria-label="Anything else"
                defaultValue={note}
                onInput={(e) => {
                  setNote(e.currentTarget.value);
                  setA({ ...A, note: e.currentTarget.value.trim() });
                }}
              ></textarea>
            </section>
          </>
        )}
      </div>
      <div className="ts-bar" id="ts-bar">
        {view === 'done' ? (
          <>
            <Button variant="secondary" className="ts-ai" data-tsa="ai" onClick={askAi}>
              <AiMark />
              Ask AI
            </Button>
            <Button variant="primary" className="ts-save" data-tsa="close" onClick={close}>
              Done
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            className="ts-save"
            data-tsa="save"
            disabled={sb.disabled}
            haptic="success"
            onClick={save}
          >
            {sb.label}
          </Button>
        )}
      </div>
    </>
  );
}
