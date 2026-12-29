// Group invite share (leaderboard "Invite" and Snippets groups "Invite"): navigator.share, else copy the text.
// Ports the `lb-gshare` click (old index.html ~7975-7979) and Snippets `[data-share]` (~8964).
import { toast } from '../../components/toast';
import { copyText } from '../../lib/copy/clipboard';
import { COULD_NOT_COPY, GROUP_INVITE_COPIED, GROUP_INVITE_TITLE, groupInviteText } from '../../lib/copy/texts';
import { isNative, share } from '../../lib/native/platform';
import type { LbGroup } from '../../lib/social/rpc';

/** Old copyText fallback: hidden textarea + execCommand('copy'). */
function execCopy(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

let sharing = false;
export async function shareGroup(g: Pick<LbGroup, 'name' | 'code'>): Promise<void> {
  if (sharing) return;
  sharing = true;
  try {
    await send(g);
  } finally {
    sharing = false;
  }
}

async function send(g: Pick<LbGroup, 'name' | 'code'>): Promise<void> {
  const text = groupInviteText(g.name, g.code);
  // The old APK had a navigator.share shim; here the platform share does the same.
  const canShare = typeof navigator.share === 'function' || isNative();
  if (canShare) {
    try {
      await share({ title: GROUP_INVITE_TITLE, text });
    } catch {
      /* cancelled */
    }
    return;
  }
  const ok = await copyText(text, {
    writeText: navigator.clipboard ? (x: string) => navigator.clipboard.writeText(x) : null,
    execCopy,
  });
  toast(ok ? GROUP_INVITE_COPIED : COULD_NOT_COPY);
}
