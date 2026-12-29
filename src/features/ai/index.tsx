// Talk to AI: the AI page ('ai'), what the AI remembers ('memory') and the AI undo bar.
// Always mounted while the app is open.
import { useEffect } from 'react';
import { useStore } from '../../app/useStore';
import { toneOnLoad } from '../../lib/ai/tone';
import { store } from '../../lib/storage/store';
import { ChatSheet } from './ChatSheet';
import { MemorySheet } from './Memory';
import { AiUndoBar } from './Sheets';
import { setSettings } from '../../app/actions';

export { AiMark } from './assets.svg';
export type { AiArg } from './ChatSheet';

let toneDone = false;

export function AiLayer() {
  const s = useStore().settings;
  const light = s.aiLook === 'light';
  // old look(): body.ai-light follows the AI page look
  useEffect(() => {
    document.body.classList.toggle('ai-light', light);
  }, [light]);
  // old v3 boot: the tone goes back to Calm on every load (see toneOnLoad)
  useEffect(() => {
    if (toneDone) return;
    toneDone = true;
    const next = toneOnLoad(store.settings);
    if (next !== store.settings) {
      try {
        setSettings(next);
      } catch {
        /* ignore */
      }
    }
  }, []);
  return (
    <>
      <ChatSheet />
      <MemorySheet />
      <AiUndoBar />
    </>
  );
}
