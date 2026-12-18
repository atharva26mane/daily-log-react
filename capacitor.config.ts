import type { CapacitorConfig } from '@capacitor/cli';

// "Daily Log Next": a separate app that installs NEXT TO the old "Daily Log" (com.atharva.dailylog).
//
// The website is BUNDLED inside the APK (dist/), unlike the old wrapper that loads the live site.
// Why: the existing Edge Function `ai` (which we must not change) only answers two origins:
// the old live site and https://localhost (the Capacitor app). A bundled app runs on
// https://localhost, so AI works in the new APK with no server change. A shell loading
// daily-log-next.onrender.com would have its AI calls refused. Website changes reach the phone as a
// small in-app update (src/lib/native/updates.ts); the APK only needs reinstalling for phone-side changes.
const config: CapacitorConfig = {
  appId: 'com.atharva.dailylog.next',
  appName: 'Daily Log Next',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    // We drive updates ourselves (src/lib/native/updates.ts): the zip comes from this repo's release, no outside service.
    CapacitorUpdater: { autoUpdate: false, resetWhenUpdate: true },
  },
  android: {
    backgroundColor: '#FDF8E3',
    allowMixedContent: false,
  },
};

export default config;
