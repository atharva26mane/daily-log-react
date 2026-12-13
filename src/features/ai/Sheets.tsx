// What the AI remembers ('memory', old #mem-modal ~2070-2075, drawMem ~8430-8444) and the AI undo bar
// (old #ai-undo ~4250-4273). AI settings ('ai-settings', old #ai-modal) is in the settings feature.
import { useState } from 'react';
import { Overlay } from '../../components/Overlay';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { store } from '../../lib/storage/store';
import { Button, IconButton } from '../../components/kit';
import { aiUndoNow, useChat } from './chatStore';
import './ai.css';
import { setSettings } from '../../app/actions';

function MemoryBody() {
  const s = useStore().settings;
  const [sure, setSure] = useState(false);
  const a = Array.isArray(s.aiNotes) ? s.aiNotes : [];
  const save = (notes: string[]) => {
    setSettings({ ...store.settings, aiNotes: notes });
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
          {a.length
            ? 'These short notes help the AI answer better. They stay with your account. Remove any you do not want.'
            : 'Nothing yet. When you tell the AI something lasting, like when you wake up or your bottle size, it notes it here.'}
        </p>
        {a.length ? (
          <>
            <ul className="r2-notes">
              {a.map((x, i) => (
                <li className="r2-note-row" key={i + '|' + x}>
                  <span className="r2-note-tx">{x}</span>
                  <IconButton
                    icon="x"
                    label="Remove"
                    variant="plain"
                    data-mdel={i}
                    onClick={() => {
                      setSure(false);
                      save(a.filter((_, j) => j !== i));
                    }}
                  />
                </li>
              ))}
            </ul>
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
                save([]);
              }}
            >
              {sure ? 'Tap again' : 'Forget everything'}
            </Button>
          </>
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

/** #ai-undo: "Added X" with Undo for 5 s after the AI changed something. */
export function AiUndoBar() {
  const chat = useChat();
  const u = chat.undo;
  return (
    <div id="ai-undo" className={u.show ? 'show' : undefined}>
      <span>{u.label}</span>
      <Button variant="ghost" onClick={aiUndoNow}>
        Undo
      </Button>
    </div>
  );
}
