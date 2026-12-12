// Plain user-facing strings used by several areas: the old site address, invite and share texts.
// Ports the strings from the settings invite row (old index.html ~7495-7500), the share-picture row (~7543),
// the leaderboard/snippets group invite (~7978, ~8975) and the copy buttons (~5651-5680).

/** The old site. Invite links and share texts point here (same as the old app). */
export const SITE = 'https://daily-log-5jbg.onrender.com';
/** Printed at the bottom of the share picture. */
export const SITE_SHORT = 'daily-log-5jbg.onrender.com';

/** Settings > Invite friends. */
export const APP_INVITE_TEXT =
  'I track my water, meals and daily routine with Daily Log. It is free and works on your phone. Try it: ' + SITE;
export const APP_INVITE_TITLE = 'Daily Log';
export const APP_INVITE_COPIED = 'Invite copied. Paste it in WhatsApp';
export const COULD_NOT_COPY = 'Could not copy';

/** Group invite link `SITE/?join=CODE`. */
export function groupInviteLink(code: string): string {
  return SITE + '/?join=' + code;
}

/** Group invite text (leaderboard Invite and Snippets groups Invite use the same words). */
export function groupInviteText(name: string, code: string): string {
  return (
    'Join my Daily Log group "' +
    name +
    '". Tap the link to open it in the app: ' +
    groupInviteLink(code) +
    ' (code ' +
    code +
    ')'
  );
}
export const GROUP_INVITE_TITLE = 'Daily Log group';
export const GROUP_INVITE_COPIED = 'Invite copied';

/** Share my day as a picture. */
export const SHARE_PICTURE_TITLE = 'My day on Daily Log';
export const SHARE_PICTURE_TEXT = 'My day on Daily Log: ' + SITE;
export const shareFileName = (dayKey: string) => 'daily-log-' + dayKey + '.png';
export const SHARE_MAKING = 'Making your picture…';
export const SHARE_SAVED = 'Picture saved';
export const SHARE_FAILED = 'Could not make the picture';

/** Copy buttons. */
export const COPY_TODAY_OK = 'Copied today!';
export const COPY_DAY_OK = 'Copied day!';
export const COPY_FAILED = 'Copy failed';
export const COPY_3DAYS_EMPTY = 'Nothing logged in the last 3 days';
export const copy3DaysOk = (n: number) => `Copied ${n} day(s)!`;
