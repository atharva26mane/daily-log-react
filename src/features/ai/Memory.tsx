// "What the AI remembers" ('memory'): the facts about the user (add, edit, pin, remove), short notes of earlier
// chats, the on/off switch and "Forget everything". The rules and the saving are in lib/ai/memory.ts.
import { useState, type FormEvent } from 'react';
import { Overlay } from '../../components/Overlay';
import { toast } from '../../components/toast';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { Button, IconButton, Switch } from '../../components/kit';
import {
  addFact,
  editFact,
  forgetAll,
  listMemory,
  memoryOn,
  pinFact,
  readMem,
  removeFact,
  setMemoryOn,
  type MemFact,
} from '../../lib/ai/memory';
import { dayLabel } from './days';
import './ai.css';

export const NOT_KEPT =
  'Not saved. Write at least 4 letters, nothing private like health or passwords, and nothing already listed.';

function FactRow({ f, i }: { f: MemFact; i: number }) {
  const [editing, setEditing] = useState(false);
  const done = (v: string) => {
    setEditing(false);
    if (v.trim() !== f.text && !editFact(f.id, v)) toast(NOT_KEPT);
  };
  return (
    <li className="r2-note-row">
      {editing ? (
        <input
          className="ds-input r2-note-tx"
          aria-label="Edit fact"
          defaultValue={f.text}
          maxLength={80}
          autoFocus
          onBlur={(e) => done(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      ) : (
        <button type="button" className="r2-note-tx" title="Tap to edit" onClick={() => setEditing(true)}>
          {f.text}
        </button>
      )}
      <IconButton
        icon="star"
        label={f.pinned ? 'Unpin' : 'Pin'}
        variant="plain"
        className={f.pinned ? 'r2-pin is-on' : 'r2-pin'}
        aria-pressed={!!f.pinned}
        data-mpin={i}
        onClick={() => pinFact(f.id, !f.pinned)}
      />
      <IconButton icon="x" label="Remove" variant="plain" data-mdel={i} onClick={() => removeFact(f.id)} />
    </li>
  );
}

function MemoryBody() {
  const s = useStore().settings;
  const [sure, setSure] = useState(false);
  const [add, setAdd] = useState('');
  const on = memoryOn(s);
  const facts = listMemory(s);
  const chats = readMem(s).chat.slice().reverse();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!add.trim()) return;
    if (addFact(add)) setAdd('');
    else toast(NOT_KEPT);
  };
  return (
    <>
      <div className="r2-mem-head">
        <h2 className="ds-h2 r2-title">What the AI remembers</h2>
        <Button id="mem-close" variant="primary" haptic="tap" onClick={() => ui.close('memory')}>
          Done
        </Button>
      </div>
      <div id="mem-body" className="r2-mem-body">
        <p className="ds-text-2">
          {facts.length
            ? 'These short notes help the AI answer better. They stay with your account. Remove any you do not want.'
            : 'Nothing yet. When you tell the AI something lasting, like when you wake up or your bottle size, it notes it here.'}
        </p>
        <div className="r2-mem-switch">
          <span>
            Remember things
            <small>{on ? 'On' : 'Off: nothing new is noted and nothing here is sent'}</small>
          </span>
          <Switch id="mem-on" label="Remember things" checked={on} onChange={(v) => setMemoryOn(v)} />
        </div>
        <h3 className="r2-mem-h">About you</h3>
        {facts.length ? (
          <ul className="r2-notes">
            {facts.map((f, i) => (
              <FactRow key={f.id} f={f} i={i} />
            ))}
          </ul>
        ) : null}
        <form className="r2-mem-add" onSubmit={submit}>
          <input
            id="mem-add"
            className="ds-input"
            aria-label="Add something about you"
            placeholder="Add something, like I wake at 7"
            maxLength={80}
            value={add}
            disabled={!on}
            onChange={(e) => setAdd(e.target.value)}
          />
          <Button id="mem-add-btn" type="submit" variant="secondary" disabled={!on || !add.trim()}>
            Add
          </Button>
        </form>
        {chats.length ? (
          <>
            <h3 className="r2-mem-h">Earlier chats</h3>
            <ul className="r2-notes r2-mem-chats">
              {chats.map((c) => (
                <li className="r2-chat-note" key={c.day}>
                  <small>{dayLabel(c.day)}</small>
                  {c.text}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {facts.length || chats.length ? (
          <Button
            id="mem-clear"
            variant="danger"
            haptic="warn"
            data-sure={sure ? '1' : undefined}
            onClick={() => {
              if (!sure) {
                setSure(true);
                return;
              }
              setSure(false);
              forgetAll();
            }}
          >
            {sure ? 'Tap again' : 'Forget everything'}
          </Button>
        ) : null}
      </div>
    </>
  );
}

export function MemorySheet() {
  return (
    <Overlay name="memory" id="mem-modal" label="What the AI remembers" sheetClass="r2-sheet r2-mem">
      <MemoryBody />
    </Overlay>
  );
}
