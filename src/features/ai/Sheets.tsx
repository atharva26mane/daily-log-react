// The AI undo bar (old #ai-undo ~4250-4273). "What the AI remembers" is Memory.tsx. AI settings ('ai-settings', old #ai-modal) is in the settings feature.
import { Button } from '../../components/kit';
import { aiUndoNow, useChat } from './chatStore';
import './ai.css';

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
