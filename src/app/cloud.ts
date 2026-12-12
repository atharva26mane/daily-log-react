// The one Cloud instance (sign-in + sync), wired to the store and the platform.
import { Cloud } from '../lib/sync/cloud';
import { getSupabase } from '../lib/supabase/client';
import { closeBrowser, isNative, openBrowser } from '../lib/native/platform';
import { store } from '../lib/storage/store';
import { toast } from '../components/toast';

export const cloud = new Cloud(async () => getSupabase(), {
  toast,
  isNative,
  openBrowser,
  closeBrowser,
  onApplied: () => store.emit(),
});
store.onSaved = cloud.markDirty;
store.onSaveError = toast;
