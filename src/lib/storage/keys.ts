// Every browser storage key the old app uses. Same names, same JSON shapes (see DATA.md section 1).
// Do not rename: a user's data and settings live under these names.
export const KEYS = {
  data: 'daily_log_data_v1',
  settings: 'daily_log_settings_v1',
  theme: 'daily_log_theme_v1',
  /** this phone only: 'classic' = the design before the living worlds (lib/settings/look.ts) */
  look: 'daily_log_look_v1',
  /** this phone only: '1' = the one-time "New look" notice was shown */
  lookSeen: 'daily_log_look_seen_v1',
  auth: 'daily_log_auth_v1',
  uid: 'daily_log_uid_v1',
  sync: 'daily_log_sync_v1',
  badges: 'daily_log_badges_v1',
  lock: 'daily_log_lock_v1',
  morning: 'daily_log_morning_v1',
  haptics: 'daily_log_haptics_v1',
  sound: 'daily_log_sound_v1',
  /** this phone only: 'off' stops the moving 3D shore on Home (it then stands still) */
  shoreAnim: 'daily_log_shore_anim_v1',
  /** this phone only: the app version last switched to, until it has started well */
  updateTried: 'daily_log_update_tried_v1',
  weather: 'daily_log_wx_v1',
  textSize: 'daily_log_ts_v1',
  copyBtn: 'daily_log_copybtn_v1',
  goalFx: 'daily_log_goal_fx_v1',
  lbCache: 'daily_log_lb_cache_v1',
  lbMe: 'daily_log_lb_me_v1',
  pendingJoin: 'daily_log_pending_join_v1',
  push: 'daily_log_push_v1',
  /** '1' while nobody is signed in: no alerts, empty widgets. */
  /** A downloaded update {id, version}, switched to at the next opening. */
  updateWaiting: 'daily_log_update_waiting_v1',
  /** The Watch switch ('1' = on) and what the watch link must remember. */
  watchOn: 'daily_log_watch_on_v1',
  watch: 'daily_log_watch_v1',
  signedOut: 'daily_log_signed_out_v1',
  /** this phone only: 'other' = another of the owner's apps sends reminders and water alerts, this one stays silent */
  alertsFrom: 'dl_alerts_from',
  remSugSkip: 'daily_log_remsug_skip_v1',
  snGroup: 'daily_log_sn_group_v1',
  snSeen: 'daily_log_sn_seen_v1',
  tipPour: 'daily_log_tip_pour',
  /** the design kit's own saved choices ({ mode: 'light' | 'dark' | 'device' }) */
  dsPrefs: 'daily_log_ds_v1',
  aiDebug: 'daily_log_ai_debug',
  apkSnooze: 'dl_apk_snooze',
  ckSnooze: 'dl_ck_snooze',
  opens: 'dl_opens',
  wp2CiSkip: 'dl_wp2_ci_skip',
  /** test only: '1' lets the morning welcome pop up by itself under browser automation */
  welcomeTest: 'dl_welcome_test',
  /** test only: a phone health answer (JSON) for the health check screens under browser automation */
  healthTest: 'dl_health_test',
  /** test only: weekly backups (JSON [{name, at, size, text}]) for the Backup screen under browser automation */
  backupTest: 'dl_backup_test',
  /** sessionStorage, not localStorage */
  launchGo: 'dl_launch_go',
  /** the last sign-in return link handled in the Android app (each one is used once) */
  authLink: 'dl_auth_link',
} as const;

/** Old personal AI keys. The old app deletes them at every start; so do we. Never read. */
export const LEGACY_AI_KEYS = [
  'daily_log_groq_key_v1',
  'daily_log_gemini_key_v1',
  'daily_log_cloud_ai_v1',
  'daily_log_gemini_model_v1',
] as const;

/** One flag per week: `dl_wk_hide_<mondayKey>` hides the weekly summary card. */
export const weekHideKey = (mondayKey: string) => `dl_wk_hide_${mondayKey}`;

/** IndexedDB safety copy. */
export const MIRROR_DB = 'daily_log_mirror';
export const MIRROR_STORE = 'kv';
