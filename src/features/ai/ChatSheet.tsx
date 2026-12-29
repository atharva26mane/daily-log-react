// The AI page (sheet 'ai', old #chat-modal). Old markup ~2156-2175, v3 header / menu / greeting (~12501-12560),
// tone row (aiToneDraw ~4445), mascot + status (aiPageSync ~4475), suggested replies (aiChipsDraw ~4532) with
// their v3 icons (~12693), starters (~12228-12247), send button state and voice (~7395-7455), plan mode (~8377).
// Argument: { send?: text to send at once, text?: text to put in the box, plan?: turn plan mode on, mic?: start voice }.
import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { isNative } from '../../lib/native/platform';
import { createNativeVoice, nativeSpeechPlugin } from '../../lib/native/speech';
import { ui, useSheet } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { hello, START, START_PREFILL, statusLine } from '../../lib/ai/page';
import { aiSuggest, type Chip as AiChip } from '../../lib/ai/suggest';
import { AI_TONES, toneOf, type ToneId } from '../../lib/ai/tone';
import { store } from '../../lib/storage/store';
import { planToday } from '../../lib/waterPlan/v2/ui';
import { Chip, Chips, Icon, IconButton, haptic, type IconName } from '../../components/kit';
import { AiMark, chipIcon } from './assets.svg';
import { ChatLog } from './ChatLog';
import {
  chatClosed,
  chatOpened,
  clearChat,
  maybeAuto,
  renderChat,
  sendChat,
  sendOrWait,
  setPlanMode,
  skipAll,
  useChat,
} from './chatStore';
import { activeDay } from './world';
import { readWorld, useWorldLook } from '../add/world/look';
import { WorldScene } from '../add/world/Scene';
import './ai.css';
import './worlds.css';
import { useDraft } from '../states/draft';
import { setSettings } from '../../app/actions';

export interface AiArg {
  send?: string;
  text?: string;
  plan?: boolean;
  mic?: boolean;
}

/** Where an "Open ..." button in the chat goes (old window.__go). */
export function goTo(target: string): void {
  const t = String(target || '').toLowerCase();
  const closeAll = () => ui.openNames().forEach((n) => ui.close(n));
  const simple: Record<string, string> = {
    todo: 'todos',
    leaderboard: 'friends',
    reminders: 'reminders',
    plans: 'plans',
    snippets: 'snippets',
    bottle: 'bottle',
  };
  if (simple[t]) {
    closeAll();
    ui.open(simple[t]);
  } else if (t === 'chat') {
    ui.open('ai');
  } else if (t === 'settings') {
    closeAll();
    ui.setTab('settings');
  } else if (t === 'water') {
    closeAll();
    ui.setTab('water');
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      /* ignore */
    }
  } else if (t === 'waterplan') {
    ui.open('water-plan');
  }
}

/** Web speech input, as the old page did in a browser (the app uses the phone's own voice, src/lib/native/speech.ts). */
type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  start(): void;
  stop(): void;
};
function speechCtor(): (new () => Rec) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function useVoice(getText: () => string, setText: (v: string) => void, focus: () => void) {
  const [live, setLive] = useState(false);
  const rec = useRef<Rec | null>(null);
  const SR = speechCtor();
  // In the Android app the phone's own speech recognition is used first, like the old page (NSR before SR).
  const [nat] = useState(() =>
    isNative() ? createNativeVoice(nativeSpeechPlugin, { getText, setText, setLive, focus, toast }) : null,
  );
  const toggle = () => {
    if (nat) return void nat.toggle();
    if (!SR) {
      if (readWorld()) {
        toast('Voice is not available here. Type instead');
        focus();
      }
      return;
    }
    if (live && rec.current) {
      rec.current.stop();
      return;
    }
    try {
      const r = new SR();
      rec.current = r;
      r.lang = 'en-IN';
      r.interimResults = true;
      r.continuous = false;
      const cur = getText();
      const base = cur ? cur.trim() + ' ' : '';
      r.onresult = (ev) => {
        let t = '';
        for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
        setText(base + t);
      };
      r.onstart = () => setLive(true);
      r.onend = () => {
        setLive(false);
        focus();
      };
      r.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed')
          toast('Allow the microphone to use voice');
        else if (ev.error !== 'aborted' && ev.error !== 'no-speech') toast('Voice did not work, try typing');
      };
      r.start();
    } catch {
      toast('Voice is not available here');
    }
  };
  useEffect(
    () => () => {
      nat?.stop();
      try {
        rec.current?.stop();
      } catch {
        /* ignore */
      }
    },
    [nat],
  );
  return { has: !!nat || !!SR, live, toggle };
}

function ToneRow({ id }: { id: string }) {
  const s = useStore();
  const cur = toneOf(s.settings);
  const keys = Object.keys(AI_TONES) as ToneId[];
  return (
    <div className="r2-tone">
      <div
        id={id}
        className="ds-seg"
        style={{ ['--n' as string]: keys.length, ['--i' as string]: Math.max(0, keys.indexOf(cur)) }}
        data-ai-tones=""
        role="radiogroup"
        aria-label="Personality"
      >
        <span className="ds-seg-thumb" aria-hidden="true"></span>
        {keys.map((k) => (
          <button
            type="button"
            role="radio"
            key={k}
            aria-checked={k === cur}
            data-ai-tone={k}
            onClick={() => {
              if (k !== cur) haptic('tick');
              setSettings({ ...store.settings, aiTone: k });
              renderChat();
            }}
          >
            {AI_TONES[k].name}
          </button>
        ))}
      </div>
      <p className="ds-caption">{AI_TONES[cur].desc}</p>
    </div>
  );
}

/** The old chip icons (by name in assets.svg) as kit icons. */
const CHIP_ICON: Record<string, IconName> = {
  drop: 'drop',
  sun: 'sun',
  bell: 'bell',
  check: 'check',
  list: 'list',
  chart: 'chart',
};

function suggestions(history: Parameters<typeof aiSuggest>[0], planMode: boolean): AiChip[] {
  const now = new Date();
  try {
    return aiSuggest(history, {
      now,
      planMode,
      data: store.data,
      settings: store.settings,
      dayKey: activeDay(now),
      wp2Plan: () => {
        try {
          return planToday({ data: store.data, settings: store.settings, now });
        } catch {
          return null;
        }
      },
    });
  } catch {
    return [];
  }
}

function ChatBody({
  text,
  setText,
  setTyping,
}: {
  text: string;
  setText: (v: string) => void;
  setTyping: (on: boolean) => void;
}) {
  const chat = useChat();
  const s = useStore();
  const { arg } = useSheet<AiArg | true>('ai');
  const world = useWorldLook();
  const [menu, setMenu] = useState(false);
  const inp = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const textRef = useRef(text);
  textRef.current = text;
  const menuBtn = useRef<HTMLSpanElement>(null);
  const voice = useVoice(
    () => textRef.current,
    setText,
    () => inp.current?.focus(),
  );

  const send = (t?: string) => {
    const v = (t ?? textRef.current).trim();
    if (!v || chat.busy) return;
    // a second Enter before the box redraws must not send the same text again
    if (t === undefined) textRef.current = '';
    else if (world) {
      // a suggestion does not wipe what the person was typing
      void sendChat(v);
      return;
    }
    // the old chips, starters and openers put the text in the box with an 'input' event before sending (v3-typing on)
    if (t !== undefined) setTyping(true);
    setText('');
    void sendChat(v);
  };
  // starters: send the text, or put "I had " in the box (old send())
  const start = (i: number) => {
    const st = START[i];
    if (!st) return;
    if (st[3]) send(st[3]);
    else {
      // old send(''): an 'input' event on the empty box (v3-typing off), then "I had " without one
      setTyping(false);
      setText(START_PREFILL);
      setTimeout(() => {
        const n = inp.current;
        if (!n) return;
        n.focus();
        try {
          n.setSelectionRange(START_PREFILL.length, START_PREFILL.length);
        } catch {
          /* ignore */
        }
      }, 0);
    }
  };

  // open / close
  useEffect(() => {
    chatOpened();
    document.body.classList.add('ai-open');
    return () => {
      document.body.classList.remove('ai-open');
      chatClosed();
    };
  }, []);

  // what the sheet was opened with (once per open)
  const usedArg = useRef<unknown>(null);
  useEffect(() => {
    if (!arg || arg === true || usedArg.current === arg) return;
    usedArg.current = arg;
    const a = arg;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (a.plan) setPlanMode(true);
    if (a.text) {
      setText(a.text);
      timers.push(setTimeout(() => inp.current?.focus(), 0));
    }
    if (a.send && world) {
      // at once, or after the answer that is still coming; words already in the box stay there
      sendOrWait(a.send);
    } else if (a.send) {
      const t = a.send;
      timers.push(setTimeout(() => send(t), 160));
    }
    if (a.mic) timers.push(setTimeout(() => voice.toggle(), 250));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arg]);

  // save water right away (runs after each draw, like the old MutationObserver)
  useEffect(() => {
    maybeAuto();
  });

  // ... menu closes on any outside tap or Escape
  useEffect(() => {
    if (!menu) return;
    const click = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || !t.closest || !t.closest('#ai-menu')) setMenu(false);
    };
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMenu(false);
        menuBtn.current?.querySelector('button')?.focus();
      }
    };
    const id = setTimeout(() => document.addEventListener('click', click), 0);
    document.addEventListener('keydown', key, true);
    return () => {
      clearTimeout(id);
      document.removeEventListener('click', click);
      document.removeEventListener('keydown', key, true);
    };
  }, [menu]);

  const close = () => {
    setMenu(false);
    ui.close('ai');
  };
  const plan = chat.planMode;
  const H = chat.history;
  const greet = hello(new Date(), (s.settings.name || '').trim(), plan);
  const chips = chat.busy ? [] : suggestions(H, plan);
  const status = statusLine(chat.busy, chat.happy, H);

  const box = {
    id: 'chat-input',
    autoComplete: 'off',
    enterKeyHint: 'send',
    'aria-label': 'Message for the AI',
    ref: inp,
    value: text,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setText(e.target.value);
      setTyping(!!e.target.value.trim());
    },
    onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !(world && (e.shiftKey || e.nativeEvent.isComposing))) {
        e.preventDefault();
        send();
      }
    },
  } as const;

  return (
    <>
      {world && <WorldScene world={world} kind="full" />}
      <header className="r2-head">
        <IconButton id="ai-back" icon="caret-left" label="Back" variant="plain" onClick={close} />
        <h2 className="ds-h2 r2-title" id="ai-title">
          AI
        </h2>
        <Chip
          id="chat-plan-btn"
          icon="list"
          selected={plan}
          aria-label="Plan mode"
          onSelectedChange={(on) => setPlanMode(on)}
        >
          Plan
        </Chip>
        <span ref={menuBtn} className="r2-menu-btn">
          <IconButton
            id="ai-menu-btn"
            icon="more"
            label="More"
            variant="plain"
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={(e) => {
              e.stopPropagation();
              setMenu(!menu);
            }}
          />
        </span>
      </header>
      <div className="r2-top">
        <div id="ai-mascot-wrap" key={chat.moodSeq} className={'r2-mascot m-' + chat.mood}>
          <AiMark />
        </div>
        <p id="ai-status-line" className="ds-sr" role="status">
          {status}
        </p>
        <div className="r2-hello">
          <h2 id="ai-hello-h" className="ds-h2">
            {greet.h}
          </h2>
          <p id="ai-hello-p" className="ds-text-2">
            {greet.p}
          </p>
        </div>
      </div>
      <ToneRow id="ai-tone-row" />
      <ChatLog onGo={goTo} onStart={start} />
      <Chips scroll id="ai-chips" className="r2-chips">
        {chips.map((c, i) => {
          const k = chipIcon(c.label);
          return (
            <Chip
              key={i}
              variant="suggest"
              icon={k ? (CHIP_ICON[k[0]] ?? undefined) : undefined}
              data-ai-chip={i}
              data-ai-skip={c.skip ? '1' : undefined}
              data-text={c.text}
              onClick={() => {
                if (chat.busy) return;
                if (c.skip) skipAll();
                else send(c.text);
              }}
            >
              {c.label}
            </Chip>
          );
        })}
      </Chips>
      {world && voice.live && (
        <div className="wa-listen" role="status">
          <button type="button" className="wa-listen-b" aria-label="Stop listening" onClick={() => voice.toggle()}>
            <i></i>
            <i></i>
            <Icon name="mic" fill />
          </button>
          <b>Listening</b>
          <p>{text.trim() || 'Say what happened'}</p>
          <small>Tap to stop</small>
        </div>
      )}
      <div className="ds-ai-bar r2-bar">
        {world ? (
          <textarea {...box} rows={1} placeholder={plan ? 'Tell me a goal to plan' : 'Tell me what you did'} />
        ) : (
          <input {...box} type="text" placeholder={plan ? 'Tell me a goal to plan...' : 'Tell me what you did...'} />
        )}
        <button
          id="chat-mic-btn"
          className={'ds-icon-btn ds-ai-mic r2-mic' + (voice.live ? ' live is-listening' : '')}
          type="button"
          aria-label={voice.live ? 'Stop' : 'Speak'}
          aria-pressed={voice.live}
          hidden={!voice.has}
          onClick={() => {
            haptic('tap');
            voice.toggle();
          }}
        >
          <Icon name="mic" fill={voice.live} />
        </button>
        <button
          id="chat-send-btn"
          className={'ds-icon-btn ds-ai-send r2-send' + (text.trim() ? '' : ' empty')}
          type="button"
          aria-label="Send"
          aria-disabled={chat.busy || undefined}
          onClick={() => {
            if (text.trim()) haptic('success');
            send();
          }}
        >
          <Icon name="send" fill />
        </button>
      </div>
      <div id="ai-menu" role="menu" className={menu ? 'open' : undefined}>
        <button
          type="button"
          role="menuitem"
          data-v3="plan"
          onClick={() => {
            haptic('tap');
            setMenu(false);
            setPlanMode(!plan);
          }}
        >
          <Icon name="list" />
          Plan mode<em id="ai-menu-plan">{plan ? 'On' : 'Off'}</em>
        </button>
        <button
          type="button"
          role="menuitem"
          data-v3="clear"
          onClick={() => {
            haptic('warn');
            setMenu(false);
            clearChat();
          }}
        >
          <Icon name="trash" />
          Clear chat
        </button>
      </div>
    </>
  );
}

export function ChatSheet() {
  const chat = useChat();
  const s = useStore();
  const { open } = useSheet('ai');
  // the typing box keeps its text when the page closes or the app restarts; sending empties it
  const [text, setText] = useDraft('ai-chat');
  // v3-typing follows the box's 'input' events (old ~12735) and goes off when the page closes (~12736).
  // OLD-BUG: sending empties the box without an 'input' event, so v3-typing stays on after every send and the
  // suggested replies stay hidden until the box is typed in and emptied again, or the page is closed.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!open) setTyping(false);
  }, [open]);
  const empty = !chat.history.length && !chat.busy;
  const cls = [
    empty ? 'v3-empty' : '',
    s.settings.aiStarters === false ? 'v3-nosugg' : '',
    open && typing ? 'v3-typing' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <Overlay name="ai" id="chat-modal" label="Talk to AI" sheetClass="chat-sheet r2-page" overlayClass={cls} sticky>
      <ChatBody text={text} setText={setText} setTyping={setTyping} />
    </Overlay>
  );
}
