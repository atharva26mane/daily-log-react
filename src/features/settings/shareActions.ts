// "Share today as a picture" and "Invite a friend": one copy each, used by the More page (and, until part 2 of
// "Simpler screens" moves them, by Settings > Share). Moved out of the Settings page unchanged.
import { ui } from '../../app/ui';
import { toast } from '../../components/toast';
import { copyText } from '../../lib/copy/clipboard';
import { APP_INVITE_COPIED, APP_INVITE_TEXT, APP_INVITE_TITLE, COULD_NOT_COPY } from '../../lib/copy/texts';
import { isNative, share } from '../../lib/native/platform';

/** Old copyText fallback: hidden textarea + execCommand('copy'). */
export function execCopy(text: string): boolean {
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
export const copy = (t: string) =>
  copyText(t, {
    writeText: navigator.clipboard ? (x: string) => navigator.clipboard.writeText(x) : null,
    execCopy,
  });

/** Invite a friend: the share sheet with the app link, or copy it where there is no share sheet. */
export async function invite() {
  if ('share' in navigator || isNative()) {
    try {
      await share({ title: APP_INVITE_TITLE, text: APP_INVITE_TEXT });
    } catch {
      /* cancelled */
    }
  } else {
    const ok = await copy(APP_INVITE_TEXT);
    toast(ok ? APP_INVITE_COPIED : COULD_NOT_COPY);
  }
}

/** Share today as a picture: the preview with Share and Save to gallery (part 7 of "Simpler screens"). */
export function sharePicture() {
  ui.open('share');
}
