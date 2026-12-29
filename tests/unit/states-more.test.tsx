// UI states for More and the gallery: loading, load error with retry, and the unseen Snippets count read out.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { GalleryLayer } from '../../src/features/gallery';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let fail = true;
vi.mock('../../src/features/gallery/Gallery', () => ({
  default: () => {
    if (fail) throw new Error('chunk');
    return <p id="gallery">ok</p>;
  },
}));

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('gallery layer states', () => {
  it('shows an error with a retry that loads the screen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    await act(async () => root!.render(<GalleryLayer />));
    await act(async () => ui.open('gallery'));
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    const again = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Try again');
    expect(again).toBeTruthy();
    expect(host.querySelector('[aria-label="Close gallery"]')).toBeTruthy();
    fail = false;
    await act(async () => again!.click());
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    expect(host.querySelector('#gallery')).toBeTruthy();
  });
});
