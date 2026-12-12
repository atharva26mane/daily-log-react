// Browser side of the old `copyText` (index.html ~4891-4914): the async clipboard, else a hidden textarea +
// execCommand('copy'). The rule lives in src/lib/copy/clipboard.ts.
import { copyText } from '../../lib/copy/clipboard';

export function browserCopy(text: string): Promise<boolean> {
  return copyText(text, {
    writeText:
      typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText
        ? (t) => navigator.clipboard.writeText(t)
        : null,
    execCopy: (t) => {
      const ta = document.createElement('textarea');
      ta.value = t;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    },
  });
}
