// AI input bar (.ds-ai-bar): text + mic + send. Send is off until there is text. The mic toggles
// listening (red pulse) unless `listening` is controlled.
import { useState } from 'react';
import { cx } from './cx';
import { haptic } from './haptic';
import { Icon } from './Icon';

export interface AIInputBarProps {
  placeholder?: string;
  /** Accessible name of the input (default: the placeholder). */
  label?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  onSend?: (text: string) => void;
  listening?: boolean;
  defaultListening?: boolean;
  onListeningChange?: (on: boolean) => void;
  micLabel?: string;
  stopLabel?: string;
  sendLabel?: string;
  className?: string;
  id?: string;
}

export function AIInputBar({
  placeholder = 'Tell me what you had',
  label,
  value,
  defaultValue = '',
  onChange,
  onSend,
  listening,
  defaultListening = false,
  onListeningChange,
  micLabel = 'Speak',
  stopLabel = 'Stop',
  sendLabel = 'Send',
  className,
  id,
}: AIInputBarProps) {
  const [own, setOwn] = useState(defaultValue);
  const [ownListen, setOwnListen] = useState(defaultListening);
  const v = value !== undefined ? value : own;
  const on = listening !== undefined ? listening : ownListen;
  const set = (x: string) => {
    if (value === undefined) setOwn(x);
    onChange?.(x);
  };
  const send = () => {
    if (!v.trim()) return;
    haptic('success');
    onSend?.(v);
  };
  return (
    <div className={cx('ds-ai-bar', className)} id={id}>
      <input
        placeholder={placeholder}
        aria-label={label || placeholder}
        value={v}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            send();
          }
        }}
      />
      <button
        type="button"
        className={cx('ds-icon-btn', 'ds-ai-mic', on && 'is-listening')}
        aria-label={on ? stopLabel : micLabel}
        aria-pressed={on ? 'true' : 'false'}
        onClick={() => {
          if (listening === undefined) setOwnListen(!on);
          onListeningChange?.(!on);
          haptic('tap');
        }}
      >
        <Icon name="mic" fill={on} />
      </button>
      <button
        type="button"
        className="ds-icon-btn ds-ai-send"
        aria-label={sendLabel}
        disabled={!v.trim()}
        onClick={send}
      >
        <Icon name="send" fill />
      </button>
    </div>
  );
}
