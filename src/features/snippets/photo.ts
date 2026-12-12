// Photo prep for a new snippet (old `prep`, index.html ~8843-8858): centre square crop, max 720 px, JPEG quality
// lowered until under 200 KB. The numbers are in src/lib/social/snippets.ts (photoCrop, fitJpeg).
import { fitJpeg, photoCrop } from '../../lib/social/snippets';

export function prep(file: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      try {
        const k = photoCrop(im.naturalWidth, im.naturalHeight);
        const c = document.createElement('canvas');
        c.width = c.height = k.size;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('no canvas');
        ctx.drawImage(im, k.sx, k.sy, k.s, k.s, 0, 0, k.size, k.size);
        const out = fitJpeg((q) => c.toDataURL('image/jpeg', q));
        URL.revokeObjectURL(url);
        res(out);
      } catch (e) {
        URL.revokeObjectURL(url);
        rej(e);
      }
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error('bad image'));
    };
    im.src = url;
  });
}
