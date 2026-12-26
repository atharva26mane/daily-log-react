// The one Cloud instance (sign-in + sync), wired to the store and the platform.
import type { SupabaseClient } from '@supabase/supabase-js';
import { Cloud } from '../lib/sync/cloud';
import { closeBrowser, isNative, openBrowser } from '../lib/native/platform';
import { nativeQuiet } from './native';
import { store } from '../lib/storage/store';
import { toast } from '../components/toast';

// supabase-js is a big library: it comes in its own file, so the app's first file is smaller and the two
// download side by side. The download starts as soon as the app starts (here), and sign-in waits for it
// the same way it waited for createClient before. If it fails (offline, not cached), the next try loads again.
let sbFile: Promise<typeof import('../lib/supabase/client')> | null = null;
function loadSupabase() {
  if (!sbFile)
    sbFile = import('../lib/supabase/client').catch((e: unknown) => {
      sbFile = null;
      throw e;
    });
  return sbFile;
}
loadSupabase().catch(() => {
  /* boot() tries again and takes the offline path */
});

export const cloud = new Cloud(async (): Promise<SupabaseClient> => (await loadSupabase()).getSupabase(), {
  toast,
  isNative,
  openBrowser,
  quietPhone: nativeQuiet,
  closeBrowser,
  onApplied: () => {},
});
store.onSaved = cloud.markDirty;
store.onSaveError = toast;
