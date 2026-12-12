// Copy text to the clipboard: the async clipboard first, then the hidden-textarea + execCommand fallback.
// Ports `copyText` (old index.html ~4891-4918). The browser pieces are passed in so it can be tested.

export interface ClipboardDeps {
  /** navigator.clipboard.writeText, when there is one. */
  writeText?: ((text: string) => Promise<void>) | null;
  /** The old fallback: put the text in a hidden textarea and run execCommand('copy'). Returns whether it worked. */
  execCopy: (text: string) => boolean;
}

export async function copyText(text: string, d: ClipboardDeps): Promise<boolean> {
  try {
    if (d.writeText) {
      await d.writeText(text);
      return true;
    }
  } catch {
    // fall through to the fallback
  }
  try {
    return d.execCopy(text);
  } catch {
    return false;
  }
}
