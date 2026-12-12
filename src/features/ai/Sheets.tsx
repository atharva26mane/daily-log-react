// What the AI remembers ('memory', old #mem-modal ~2070-2075, drawMem ~8430-8444) and the AI undo bar
// (old #ai-undo ~4250-4273). AI settings ('ai-settings', old #ai-modal) is in the settings feature.
import { useState } from 'react';
import { Overlay } from '../../components/Overlay';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { store } from '../../lib/storage/store';
import { aiUndoNow, useChat } from './chatStore';

function MemoryBody() {
  const s = useStore().settings;
  const [sure, setSure] = useState(false);
  const a = Array.isArray(s.aiNotes) ? s.aiNotes : [];
  const save = (notes: string[]) => {
    store.settings = { ...store.settings, aiNotes: notes };
    store.saveSettings();
  };
  return (
    <>
      <div className="chat-head">
        <h2 className="sheet-title">What the AI remembers</h2>
        <div className="chat-head-btns">
          <button id="mem-close" type="button" onClick={() => ui.close('memory')}>
            Done
          </button>
        </div>
      </div>
      <div id="mem-body" className="lb-body">
        <div className="lb-card">
          <p>
            {a.length
              ? 'These short notes help the AI answer better. They stay with your account. Remove any you do not want.'
              : 'Nothing yet. When you tell the AI something lasting, like when you wake up or your bottle size, it notes it here.'}
          </p>
          {a.length ? (
            <>
              <ul className="pl-steps">
                {a.map((x, i) => (
                  <li className="pl-step" key={i + '|' + x}>
                    <span className="pl-tx" style={{ paddingLeft: '10px' }}>
                      {x}
                    </span>
                    <button
                      type="button"
                      className="pl-mini"
                      data-mdel={i}
                      aria-label="Remove"
                      onClick={() => {
                        setSure(false);
                        save(a.filter((_, j) => j !== i));
                      }}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <button
                className="lb-btn danger"
                id="mem-clear"
                type="button"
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
              </button>
            </>
          ) : null}
        </div>
      </div>
    </>
  );
}

export function MemorySheet() {
  return (
    <Overlay name="memory" id="mem-modal" label="What the AI remembers" sheetClass="lb-sheet">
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
      <button type="button" onClick={aiUndoNow}>
        Undo
      </button>
    </div>
  );
}
