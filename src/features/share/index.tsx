// "Share today" (ask "Simpler screens and More tab", part 7): a preview of today's picture (1080 x 1350, in the
// current theme) with Share and Save to gallery. Opens from More (and Settings until part 6) with ui.open('share').
import { useEffect, useState } from 'react';
import { ui, useSheet } from '../../app/ui';
import { Overlay } from '../../components/Overlay';
import { Button, IconButton } from '../../components/kit';
import { todayCard, todayFileName } from '../../lib/share/todayCard';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import { getWaterTotal } from '../../lib/water/amount';
import { savePng, sharePng } from './actions';
import { readLook, todayPng } from './drawToday';
import { useWorldId, worldNow } from '../more/look';
import { SheetScene } from '../more/SheetScene';
import { worldArt } from './worldArt';
import './share.css';
import './share.worlds.css';

export const SHARE_SHEET = 'share';

function cardNow(now: Date) {
  const key = getTodayKey(now);
  const entries = Array.isArray(store.data[key]) ? store.data[key] : [];
  return todayCard({
    key,
    now,
    data: store.data,
    settings: store.settings,
    waterMl: getWaterTotal(entries, store.settings),
    goalMl: store.waterTarget,
  });
}

/** Today's picture as a PNG. */
export async function makeTodayPng(now = new Date()): Promise<Blob | null> {
  const w = worldNow();
  return todayPng(cardNow(now), readLook(), w ? await worldArt(w) : null);
}

function Body() {
  const [png, setPng] = useState<Blob | null>(null);
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const key = getTodayKey();
  const world = useWorldId();
  // the new look draws the picture again when the day changes while it is open
  const sig = world ? world + JSON.stringify(cardNow(new Date())) : '';
  useEffect(() => {
    let live = true;
    let u = '';
    makeTodayPng()
      .then((b) => {
        if (!live) return;
        if (!b) return setFailed(true);
        setFailed(false);
        u = URL.createObjectURL(b);
        setPng(b);
        setUrl(u);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [sig, tries]);
  const run = async (f: (b: Blob, n: string) => Promise<unknown>) => {
    if (!png || busy) return;
    setBusy(true);
    try {
      await f(png, todayFileName(key));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="sh-body">
      <div className="sh-head">
        <h2 className="ds-h2">Share today</h2>
        <IconButton id="share-close" icon="x" label="Close" variant="plain" onClick={() => ui.close(SHARE_SHEET)} />
      </div>
      <div className="sh-frame" aria-busy={!url && !failed}>
        {url ? (
          <img id="share-img" src={url} alt="Today's picture: water, to-dos, sleep and streak" />
        ) : (
          <p className="sh-note">
            {failed ? 'Could not make the picture.' : world ? 'Making your picture' : 'Making your picture…'}
          </p>
        )}
      </div>
      <div className="sh-acts">
        {failed && !url && (
          <Button
            id="share-retry"
            variant="primary"
            block
            onClick={() => {
              setFailed(false);
              setTries((n) => n + 1);
            }}
          >
            Try again
          </Button>
        )}
        <Button
          id="share-go"
          variant="primary"
          block
          icon="share"
          disabled={!png || busy}
          onClick={() => run(sharePng)}
        >
          Share
        </Button>
        <Button
          id="share-save"
          variant="secondary"
          block
          icon="download"
          disabled={!png || busy}
          onClick={() => run(savePng)}
        >
          Save to gallery
        </Button>
      </div>
      <p className="sh-note">Works with WhatsApp and Instagram stories.</p>
    </div>
  );
}

/** `#share-modal`: open it with ui.open('share'). */
export function ShareLayer() {
  const { open } = useSheet(SHARE_SHEET);
  return (
    <Overlay name={SHARE_SHEET} id="share-modal" sheetClass="r5-sheet sh-sheet" label="Share today">
      {open && <SheetScene place="snippets" />}
      {open && <Body />}
    </Overlay>
  );
}
