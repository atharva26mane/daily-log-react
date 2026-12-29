// The AI call layer, ported from the old index.html (~3524-3578): `AI_TIMEOUT_MS`, `CHAT_TIMEOUT_MS`,
// `aiFriendly`, `aiGenerate` (server pause after 3 failures, one retry after 900 ms when offline),
// `aiRouteInfo`. The network call itself is the existing `Cloud.aiServer` in src/lib/sync/cloud.ts
// (passed in, not duplicated).
import type { Cloud } from '../sync/cloud';

export const AI_TIMEOUT_MS = 8000;
export const CHAT_TIMEOUT_MS = 25000;
/** After this many server failures in a row the app stops calling the AI ... */
export const AI_PAUSE_AFTER = 3;
/** ... for this long. */
export const AI_PAUSE_MS = 120000;
export const AI_OFFLINE_RETRY_MS = 900;

export type AiServerResult = Awaited<ReturnType<Cloud['aiServer']>>;
export type AiServer = (body: unknown, timeoutMs?: number) => Promise<AiServerResult>;

/** Plain words for the user for an error reason. `online` is navigator.onLine (false = no internet at all). */
export function aiFriendly(why: string, online: boolean = true): string {
  if (why === 'offline' && online === false) return 'No internet.';
  const map: Record<string, string> = {
    busy: 'AI is busy, try again in a minute.',
    offline: 'No internet, or AI cannot be reached. Try again.',
    slow: 'AI took too long. Try again.',
    shape: "Didn't get that. Try again.",
    unsure: "Didn't get that. Try again.",
    notallowed: 'AI is not switched on for your account yet. Ask the admin.',
    auth: 'Please sign in again.',
    key: 'AI is not working right now. Ask the admin to check it.',
    nokey: 'AI is not switched on for your account yet. Ask the admin.',
  };
  return Object.prototype.hasOwnProperty.call(map, why) ? map[why] : 'AI could not answer. Try again.';
}

export interface AiClientOptions {
  /** Is AI on for this account (old window.__aiOn / Cloud.aiOn). */
  isOn: () => boolean;
  /** The server call (Cloud.aiServer). */
  server: AiServer | null;
  nowMs?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/** One AI client per app (it keeps the pause counter and the last error, like the old globals). */
export class AiClient {
  lastError = '';
  lastWhy = '';
  lastRoute = '';
  lastBytes = 0;
  private fails = 0;
  private pausedUntil = 0;
  private serverLastWhy = 'busy';
  private readonly nowMs: () => number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly opts: AiClientOptions) {
    this.nowMs = opts.nowMs || (() => Date.now());
    this.sleep = opts.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** Old getAiKey(): 'server' when AI is on, else ''. */
  hasAi(): boolean {
    return !!this.opts.isOn();
  }

  routeInfo(): string {
    return (this.lastRoute || 'no call') + ' | ' + this.lastBytes + ' B sent';
  }

  /** Old aiGenerate: the answer text or null. The reason for a failure is in lastWhy / lastError. */
  async generate(body: unknown, timeoutMs: number): Promise<string | null> {
    this.lastError = '';
    this.lastWhy = '';
    this.lastRoute = '';
    try {
      this.lastBytes = JSON.stringify(body).length;
    } catch {
      this.lastBytes = 0;
    }
    let triedServer = false;
    const server = this.opts.server;
    if (this.opts.isOn() && server) {
      triedServer = true;
      if (this.nowMs() < this.pausedUntil) {
        this.lastError = 'server paused for 2 minutes after 3 failures';
        this.lastWhy = this.serverLastWhy;
        this.lastRoute = 'server paused';
      } else {
        let r = await server(body, timeoutMs);
        if (!r.text && r.why === 'offline') {
          await this.sleep(AI_OFFLINE_RETRY_MS);
          r = await server(body, timeoutMs);
        }
        if (r.text) {
          this.fails = 0;
          this.lastRoute = 'server ' + (r.provider || '') + ' ' + (r.model || '');
          return r.text;
        }
        this.lastError = 'server: ' + (r.detail || r.why || 'error') + (r.status ? ' (HTTP ' + r.status + ')' : '');
        this.lastWhy = r.why || 'other';
        this.lastRoute = 'server failed';
        // no internet is not a server failure: it must not pause the AI after the phone reconnects
        if (r.why !== 'notallowed' && r.why !== 'auth' && r.why !== 'offline') {
          this.serverLastWhy = this.lastWhy;
          if (++this.fails >= AI_PAUSE_AFTER) {
            this.pausedUntil = this.nowMs() + AI_PAUSE_MS;
            this.fails = 0;
          }
        }
      }
    }
    if (!triedServer) {
      this.lastError = 'AI is off for this account (not approved, or the AI switch is off)';
      this.lastWhy = 'nokey';
    }
    return null;
  }

  /** Set by callers that judge an answer (old code wrote aiLastError/aiLastWhy directly). */
  fail(why: string, error: string): void {
    this.lastWhy = why;
    this.lastError = error;
  }
}

/** Old window.__aiWhy(): why AI is off or failed for this account ('' when not signed in). */
export function aiWhyText(me: { ai?: boolean } | null | undefined): string {
  if (!me) return '';
  if (!me.ai) return 'AI is not switched on for your account yet. Ask the admin to turn on AI access for you.';
  return 'AI is on for your account but could not be reached. Try again in a moment.';
}
