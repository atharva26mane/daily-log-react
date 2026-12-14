// Voice input in the Android app: the WebView has no browser speech recognition, so the app uses the phone's own
// (@capacitor-community/speech-recognition). Port of the old NSR branch of the chat mic (old index.html ~7417-7441).
import type { SpeechRecognitionPlugin } from '@capacitor-community/speech-recognition';
import { isNative } from './platform';

export type SpeechPlugin = Pick<
  SpeechRecognitionPlugin,
  'available' | 'checkPermissions' | 'requestPermissions' | 'addListener' | 'start' | 'stop'
>;

export const VOICE_TOASTS = {
  unavailable: 'Voice is not available on this phone',
  micBlocked: 'Allow the microphone for Daily Log Next in phone settings',
  /** Shown just before Android asks for the mic. */
  why: 'The mic is only used while you talk to the AI.',
  failed: 'Voice did not work, try typing',
} as const;

/** Same options as the old app. */
export const VOICE_START = { language: 'en-IN', maxResults: 1, partialResults: true, popup: false } as const;

export interface VoiceHooks {
  getText(): string;
  setText(v: string): void;
  /** Mic button state (old micUi: class "live", aria-label Stop / Speak). */
  setLive(on: boolean): void;
  focus(): void;
  toast(msg: string): void;
}

export interface NativeVoice {
  toggle(): Promise<void>;
  /** Stop listening (sheet closed). */
  stop(): void;
  isLive(): boolean;
}

/** The phone's speech plugin, or null on the website. */
export async function nativeSpeechPlugin(): Promise<SpeechPlugin | null> {
  if (!isNative()) return null;
  try {
    return (await import('@capacitor-community/speech-recognition')).SpeechRecognition;
  } catch {
    return null;
  }
}

export function createNativeVoice(getPlugin: () => Promise<SpeechPlugin | null>, h: VoiceHooks): NativeVoice {
  let live = false;
  let base = '';
  let wired = false;
  function micUi(on: boolean): void {
    live = on;
    h.setLive(on);
    if (!on) h.focus();
  }
  async function toggle(): Promise<void> {
    const n = await getPlugin();
    if (!n) {
      h.toast(VOICE_TOASTS.unavailable);
      return;
    }
    if (live) {
      try {
        await n.stop();
      } catch {
        /* ignore */
      }
      micUi(false);
      return;
    }
    try {
      const av = await n.available();
      if (!av || !av.available) {
        h.toast(VOICE_TOASTS.unavailable);
        return;
      }
      let pr = await n.checkPermissions();
      if (!pr || pr.speechRecognition !== 'granted') {
        h.toast(VOICE_TOASTS.why);
        pr = await n.requestPermissions();
      }
      if (!pr || pr.speechRecognition !== 'granted') {
        h.toast(VOICE_TOASTS.micBlocked);
        return;
      }
      if (!wired) {
        wired = true;
        await n.addListener('partialResults', (d) => {
          if (d && d.matches && d.matches[0]) h.setText(base + d.matches[0]);
        });
        await n.addListener('listeningState', (d) => {
          if (d && d.status === 'stopped') micUi(false);
        });
      }
      const cur = h.getText();
      base = cur ? cur.trim() + ' ' : '';
      micUi(true);
      const r = await n.start({ ...VOICE_START });
      if (r && r.matches && r.matches[0]) h.setText(base + r.matches[0]);
    } catch {
      micUi(false);
      h.toast(VOICE_TOASTS.failed);
    }
  }
  function stop(): void {
    if (!live) return;
    live = false;
    void getPlugin()
      .then((n) => n && n.stop())
      .catch(() => {});
  }
  return { toggle, stop, isLive: () => live };
}
