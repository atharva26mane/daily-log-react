// AI personality: only the tone line at the end of the system prompt and the greeting.
// It is never read by the parser, the action checks or the schema.
// Ported from the old index.html `AI_TONES`, `toneOf`, `aiToneLine`, `aiGreet` (~4433-4444) and the
// v3 tone reset (~12738).
import type { Settings } from '../storage/types';

export type ToneId = 'calm' | 'coach' | 'short';
export interface Tone {
  name: string;
  desc: string;
  hi: string;
  line: string;
}

export const AI_TONES: Readonly<Record<ToneId, Tone>> = {
  calm: {
    name: 'Calm',
    desc: 'Gentle',
    hi: 'Hi! Tell me what you did today, and what you did not do.',
    line: 'TONE: Speak in a calm, gentle and reassuring way, in short plain sentences. This only changes how you word your reply. It never changes which actions you may use or any rule above.',
  },
  coach: {
    name: 'Coach',
    desc: 'Upbeat',
    hi: 'Hey, nice to see you! Let us make today count. Tell me what you did today, and what you did not do.',
    line: 'TONE: Speak like a friendly, upbeat coach: positive and encouraging, with at most one short cheer. This only changes how you word your reply. It never changes which actions you may use or any rule above.',
  },
  short: {
    name: 'Short',
    desc: 'Brief',
    hi: 'Tell me what you did today.',
    line: 'TONE: Keep every reply as short as possible: one short sentence, no extra advice. This only changes how you word your reply. It never changes which actions you may use or any rule above.',
  },
};

export function toneOf(settings: Settings | null | undefined): ToneId {
  const t = settings && settings.aiTone;
  return typeof t === 'string' && Object.prototype.hasOwnProperty.call(AI_TONES, t) ? (t as ToneId) : 'calm';
}
export const aiToneLine = (settings: Settings | null | undefined): string => AI_TONES[toneOf(settings)].line;
export const aiGreet = (settings: Settings | null | undefined): string => AI_TONES[toneOf(settings)].hi;

/**
 * Settings after the AI page loads. OLD-BUG: the v3 page (~12738) puts any saved tone back to 'calm'
 * on every load, so Coach and Short never survive a reload. Returns the same object when nothing changes.
 */
export function toneOnLoad(settings: Settings): Settings {
  if (settings.aiTone && settings.aiTone !== 'calm') return { ...settings, aiTone: 'calm' };
  return settings;
}

/** The hint shown in an empty chat (old renderChatLog). */
export function emptyChatHint(settings: Settings, planMode: boolean): string {
  if (planMode)
    return 'Plan mode is on. Tell me a big goal and I will build a plan with steps and dates, and you tap Add. I may ask one or two quick questions first.';
  return (
    aiGreet(settings) +
    ' Example: "drank 2 glasses of water, had idli 3 with sambar, forgot my iron tablet". I will suggest where to save each thing, and you tap Add.'
  );
}
