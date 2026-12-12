// Public app config. The Supabase key below is the PUBLIC publishable (anon) key, the same one the
// old app ships in its page; it is safe in the browser. No other key ever goes in this repo.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://xapgfsajjmrtdboukjoc.supabase.co';
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_8baqXhNVSa2w2jZS1VtCnA_n3QLIYc3';
/** Admin rule, same as the old app (`ADMIN`). */
export const ADMIN_EMAIL = 'atharva26mane@gmail.com';
/** Deep-link scheme of the NEW Android app. The old app uses com.atharva.dailylog:// and must not be reused. */
export const NATIVE_SCHEME = 'com.atharva.dailylog.next';
export const NATIVE_AUTH_REDIRECT = `${NATIVE_SCHEME}://auth`;
