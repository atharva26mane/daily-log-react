// "Share today": send the picture to other apps, or save it to the gallery. On the phone app the SharePicture plugin
// does both (Android's share sheet, Pictures/Daily Log Next). On the website: the browser's share sheet with the
// file where it has one, else the picture downloads.
import { toast } from '../../components/toast';
import { SHARE_PICTURE_TITLE } from '../../lib/copy/texts';
import { sharePicturePlugin } from '../../lib/native/plugins';

export const SHARE_SAVED_GALLERY = 'Saved to your gallery';
export const SHARE_DOWNLOADED = 'Picture downloaded';
export const SHARE_NOT_SENT = 'Could not share the picture';
export const SHARE_NOT_SAVED = 'Could not save the picture';

export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => bad(r.error);
    r.readAsDataURL(b);
  });
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** The share sheet with the picture. Returns 'shared', 'downloaded' or 'failed' (a cancel counts as shared). */
export async function sharePng(blob: Blob, name: string): Promise<'shared' | 'downloaded' | 'failed'> {
  const p = sharePicturePlugin();
  if (p) {
    try {
      await p.share({ name, base64: await blobToDataUrl(blob), title: SHARE_PICTURE_TITLE });
      return 'shared';
    } catch {
      toast(SHARE_NOT_SENT);
      return 'failed';
    }
  }
  const file = new File([blob], name, { type: 'image/png' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: SHARE_PICTURE_TITLE });
    } catch {
      /* cancelled */
    }
    return 'shared';
  }
  download(blob, name);
  toast(SHARE_DOWNLOADED);
  return 'downloaded';
}

/** The picture into the gallery (phone app) or downloaded (website). */
export async function savePng(blob: Blob, name: string): Promise<boolean> {
  const p = sharePicturePlugin();
  if (p) {
    try {
      await p.save({ name, base64: await blobToDataUrl(blob) });
      toast(SHARE_SAVED_GALLERY);
      return true;
    } catch {
      toast(SHARE_NOT_SAVED);
      return false;
    }
  }
  download(blob, name);
  toast(SHARE_DOWNLOADED);
  return true;
}
