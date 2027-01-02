// Morning welcome screen (old repo PR #16 "Phase 3 Part B morning welcome screen", index.html at 41c4728:
// <div id="mw"> and <script id="welcome-ui">, ~11675-11867), built from the design kit with the approved mood shape
// (old PR #14, src/components/kit MoodPicker). The rules (when to show, defaults, save, skip, lines) are in
// src/lib/welcome; this is only the screen.
// - Full screen when welcome.shouldShow() (first open after 4 AM, until 12:00, not answered or skipped): checked
//   700 ms after start, 300 ms after the app comes back to the front, and every 60 s.
// - From 12:00 Home shows "Log last night's sleep" (src/features/today HomeNext), which opens this at step 2
//   (ui.open('welcome', 2)), with no Back to the morning message.
// - It never stacks on the check-in cards: it waits while they are open (body.ck-open); while it is open the
//   check-in waits for it (isWelcomeOpen), badge toasts wait (afterWelcome), and when it closes the check-in is
//   asked to open 400 ms later (src/features/checkins).
// - Under browser automation (navigator.webdriver) it does not pop up by itself unless localStorage
//   dl_welcome_test = '1', so other test suites are not covered by it. Opening it by hand always works.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { readLook } from '../../app/body';
import { cloud } from '../../app/cloud';
import { ui, useSheet } from '../../app/ui';
import { Button, haptic, Icon, MoodPicker, pop, TextField } from '../../components/kit';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { setWelcomeOpen, welcome } from '../../lib/welcome';
import { aiClient } from '../ai/world';
import { readDraft, useDraft } from '../states/draft';
import { WorldBand } from '../worlds/band';
import './welcome.css';
import './welcome.worlds.css';

/** The mood picker's words for sleep quality 1..5. */
export const SLEEP_LABELS = ['Very bad', 'Bad', 'Okay', 'Good', 'Great'];
/** Saved: the screen closes this long after the success pop. */
export const DONE_MS = 1100;
/** First check after start, check after coming back to the front, check every. */
export const AUTO_FIRST_MS = 700;
export const AUTO_RESUME_MS = 300;
export const AUTO_EVERY_MS = 60000;

function userName(): string {
  try {
    return String(store.settings.name || '').trim();
  } catch {
    return '';
  }
}
/** "Good morning, <name>" by the hour; "Hi, <name>" (or "Hello") when the line itself already says good morning. */
export function welcomeHeading(msg: string, name: string, now: Date = new Date()): string {
  if (/^good (morning|afternoon|evening)/i.test(msg)) return name ? 'Hi, ' + name : 'Hello';
  const h = now.getHours();
  const g = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return g + (name ? ', ' + name : '');
}

/** The old blocked() (check-in cards, sign-in cover, not set up yet), and also: a sheet is open or a field has the
 * cursor (a widget tap opens Add at once), so the welcome never covers what is being typed. */
function blocked(): boolean {
  if (document.body.classList.contains('ck-open')) return true;
  if (cloud.gate !== 'open') return true;
  if (ui.openNames().length) return true;
  if (document.activeElement?.matches('input, textarea, [contenteditable="true"]')) return true;
  try {
    if (!store.settings.onboarded) return true;
  } catch {
    return true;
  }
  return false;
}

/** Today's unsaved night, so Skip or closing the app loses nothing. */
function savedNight(): { bed?: string; wake?: string; quality?: number } {
  try {
    const d = JSON.parse(readDraft('welcome')) as { day?: string; bed?: string; wake?: string; quality?: number };
    return d && d.day === getTodayKey() ? d : {};
  } catch {
    return {};
  }
}

export function WelcomeLayer() {
  const [, setDraft, clearDraft] = useDraft('welcome');
  const keep = (night: { bed: string; wake: string; quality: number }) =>
    setDraft(JSON.stringify({ day: getTodayKey(), ...night }));
  const sheet = useSheet<unknown>('welcome');
  const [shown, setShown] = useState(false);
  const [step, setStep] = useState(1);
  const [back, setBack] = useState(false);
  const [startStep, setStartStep] = useState(1);
  const [opens, setOpens] = useState(0);
  const [bed, setBed] = useState('22:30');
  const [wake, setWake] = useState('06:30');
  const [quality, setQuality] = useState(3);
  const [hi, setHi] = useState('Good morning');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const shownRef = useRef(false);
  const stepRef = useRef(1);
  const doneRef = useRef(false);
  const opening = useRef(false);
  const closeT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);
  const doneIc = useRef<HTMLSpanElement>(null);

  // the step buttons give their own tap haptic (kit Button), so they call go(n, true)
  const go = (n: number, quiet = false) => {
    setBack(n < stepRef.current);
    stepRef.current = n;
    setStep(n);
    if (!quiet) haptic('tap');
    if (n === 3) setErr('');
  };

  const openNow = (at: number) => {
    const d = { ...welcome.defaults(), ...savedNight() };
    setBed(d.bed || '22:30');
    setWake(d.wake || '06:30');
    setQuality(d.quality || 3);
    const m = welcome.message();
    setHi(welcomeHeading(m, userName()));
    setMsg(m);
    welcome
      .messageAsync(aiClient)
      .then((t) => {
        if (t && stepRef.current === 1 && shownRef.current && !doneRef.current) setMsg(t);
      })
      .catch(() => {});
    setErr('');
    setDone(null);
    doneRef.current = false;
    setStartStep(at);
    setOpens((n) => n + 1);
    shownRef.current = true;
    setShown(true);
    document.body.classList.add('mw-open');
    setWelcomeOpen(true);
    go(at, true);
  };

  const open = (at = 1) => {
    if (shownRef.current || opening.current) return;
    opening.current = true;
    try {
      openNow(at);
    } finally {
      opening.current = false;
    }
  };

  const close = () => {
    if (!shownRef.current) return;
    clearTimeout(closeT.current);
    shownRef.current = false;
    setShown(false);
    document.body.classList.remove('mw-open');
    // runs the badge toasts that waited; the check-in hears it and looks again 400 ms later
    setWelcomeOpen(false);
  };

  const skip = () => {
    if (doneRef.current) return;
    welcome.skip();
    close();
  };

  const save = () => {
    const r = welcome.save({ bed, wake, quality });
    if (!r || !r.ok) {
      setErr((r && !r.ok && r.err) || 'Could not save');
      haptic('warn');
      return;
    }
    doneRef.current = true;
    clearDraft();
    setDone(welcome.summaryLine() || '');
    haptic('success');
    clearTimeout(closeT.current);
    closeT.current = setTimeout(close, DONE_MS);
  };

  // success pop on the tick once Saved shows
  useEffect(() => {
    if (done !== null) pop(doneIc.current);
  }, [done]);

  // focus the screen, so Escape (= Skip) reaches it
  useEffect(() => {
    if (shown) rootRef.current?.focus({ preventScroll: true });
  }, [shown]);

  // opened by hand (Home card): ui.open('welcome', step)
  useEffect(() => {
    if (!sheet.open) return;
    const at = Number(sheet.arg) === 2 ? 2 : 1;
    ui.close('welcome');
    open(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.open]);

  // pops up by itself (old auto)
  useEffect(() => {
    const auto = () => {
      try {
        if (navigator.webdriver && lsGet(KEYS.welcomeTest) !== '1') return;
        if (shownRef.current || blocked()) return;
        if (ui.day && ui.day !== getTodayKey()) return;
        if (welcome.shouldShow()) open(1);
      } catch {
        /* ignore, like the old try */
      }
    };
    const first = setTimeout(auto, AUTO_FIRST_MS);
    let resume: ReturnType<typeof setTimeout> | undefined;
    const vis = () => {
      if (!document.hidden) resume = setTimeout(auto, AUTO_RESUME_MS);
    };
    document.addEventListener('visibilitychange', vis);
    const every = setInterval(auto, AUTO_EVERY_MS);
    return () => {
      clearTimeout(first);
      clearTimeout(resume);
      clearInterval(every);
      clearTimeout(closeT.current);
      document.removeEventListener('visibilitychange', vis);
      if (shownRef.current) {
        shownRef.current = false;
        document.body.classList.remove('mw-open');
        setWelcomeOpen(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') skip();
  };

  const h = welcome.core.hoursBetween(bed, wake);
  // new look: every step stands on the world's own morning, with its heading in the sky and the sun a little higher
  const worlds = readLook() === 'worlds';
  const stepClass = (n: number) => 'mw-step' + (done === null && step === n ? ' on' + (back ? ' back' : '') : '');

  return (
    <div
      id="mw"
      className="mw"
      hidden={!shown}
      role="dialog"
      aria-modal="true"
      aria-labelledby={worlds && shown ? (done !== null ? 'mw-done-t' : 'mw-h' + step) : 'mw-h1'}
      data-at={worlds ? (done !== null ? 4 : step) : undefined}
      tabIndex={-1}
      ref={rootRef}
      onKeyDown={onKey}
    >
      <div className="mw-top">
        <div className="mw-where">
          <div className="mw-dots" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <i key={n} className={step === n ? 'on' : undefined}></i>
            ))}
          </div>
          {done === null && <span className="mw-count">Step {step} of 3</span>}
        </div>
        <Button variant="ghost" id="mw-skip" onClick={skip}>
          Skip
        </Button>
      </div>
      {worlds && shown && (
        <WorldBand
          screen="welcome"
          title={
            done !== null ? null : step === 1 ? (
              <h1 className="mw-hi" id="mw-h1">
                {hi}
              </h1>
            ) : (
              <h2 className="mw-hi" id={'mw-h' + step}>
                {step === 2 ? 'How did you sleep?' : 'Your night'}
              </h2>
            )
          }
        >
          <i className="mw-dawn" aria-hidden="true" />
        </WorldBand>
      )}
      <div className="mw-body">
        <section className={stepClass(1)} data-step="1">
          {!worlds && (
            <>
              <div className="mw-art" id="mw-sun" aria-hidden="true">
                <Icon name="sun" fill />
              </div>
              <h1 className="mw-hi" id="mw-h1">
                {hi}
              </h1>
            </>
          )}
          <p className="mw-msg" id="mw-msg">
            {msg}
          </p>
          <div className="mw-grow"></div>
          <div className="mw-actions">
            <Button variant="primary" block data-mw-go="2" onClick={() => go(2, true)}>
              Continue
            </Button>
          </div>
        </section>
        <section className={stepClass(2)} data-step="2" aria-labelledby="mw-h2">
          {!worlds && (
            <h2 className="mw-q" id="mw-h2">
              How did you sleep?
            </h2>
          )}
          <div id="mw-mood">
            {shown && (
              <MoodPicker
                key={opens}
                value={quality}
                labels={SLEEP_LABELS}
                ariaLabel="How did you sleep"
                onChange={(q) => {
                  setQuality(q);
                  keep({ bed, wake, quality: q });
                }}
              />
            )}
          </div>
          <div className="mw-grow"></div>
          <div className="mw-actions">
            <Button variant="primary" block data-mw-go="3" onClick={() => go(3, true)}>
              Next
            </Button>
            <Button
              variant="ghost"
              block
              data-mw-go="1"
              id="mw-back2"

              hidden={startStep === 2}
              onClick={() => go(1, true)}
            >
              Back
            </Button>
          </div>
        </section>
        <section className={stepClass(3)} data-step="3" aria-labelledby="mw-h3">
          {!worlds && (
            <h2 className="mw-q" id="mw-h3">
              Your night
            </h2>
          )}
          <div className="mw-times">
            <TextField
              label="Bedtime"
              type="time"
              id="mw-bed"
              aria-invalid={(!!err && !err.startsWith('Wake time is')) || undefined}
              aria-describedby="mw-err"
              value={bed}
              onChange={(e) => {
                setBed(e.target.value);
                setErr('');
                keep({ bed: e.target.value, wake, quality });
              }}
            />
            <TextField
              label="Wake time"
              type="time"
              id="mw-wake"
              aria-invalid={(!!err && !err.startsWith('Bedtime is')) || undefined}
              aria-describedby="mw-err"
              value={wake}
              onChange={(e) => {
                setWake(e.target.value);
                setErr('');
                keep({ bed, wake: e.target.value, quality });
              }}
            />
          </div>
          <p className="mw-hours" aria-live="polite">
            <b id="mw-hrs">{h ? welcome.core.fmtHours(h) : '–'}</b>
            <span>of sleep</span>
          </p>
          <p className="mw-err" id="mw-err" role="alert">
            {err}
          </p>
          <div className="mw-grow"></div>
          <div className="mw-actions">
            <Button variant="primary" block id="mw-save" onClick={save}>
              Save
            </Button>
            <Button variant="ghost" block data-mw-go="2" onClick={() => go(2, true)}>
              Back
            </Button>
          </div>
        </section>
        <section className={'mw-done' + (done !== null ? ' on' : '')} aria-live="polite">
          <span className="ds-badge-ic" id="mw-done-ic" ref={doneIc}>
            <Icon name="check" fill />
          </span>
          <h2 className="mw-hi" id="mw-done-t">
            Saved
          </h2>
          <p className="mw-msg" id="mw-done-s">
            {done || ''}
          </p>
        </section>
      </div>
    </div>
  );
}
