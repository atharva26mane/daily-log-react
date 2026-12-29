export const DRAFT_PREFIX = 'daily_log_draft_';
/** Sign out or another account: typed drafts go too. */
export function wipeDrafts(): void {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(DRAFT_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* no storage: nothing to wipe */
  }
}
