// PIN lock (FEATURES 27) and the Android update banner (FEATURES 29). Always mounted while the app is open.
// - LockScreen: the full-screen PIN pad at start and after 60 s in the background; Forgot PIN.
// - LockSheet: Settings > Lock (ui.open('lock')): switch, set PIN twice, change PIN.
// - ApkPrompt: "App update ready" (Android app only).
import { useEffect } from 'react';
import { ApkPrompt } from './ApkPrompt';
import { onVisibility } from './controller';
import { LockScreen } from './LockScreen';
import { LockSheet } from './LockSheet';

export function LockLayer() {
  useEffect(() => {
    const vis = () => onVisibility(document.hidden);
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);
  return (
    <>
      <LockSheet />
      <LockScreen />
      <ApkPrompt />
    </>
  );
}
