// "Where do you want to spend today?": the world picker (Settings > Theme in the new look). Five moving bands; a tap
// goes there at once, everywhere. Bands off screen stand still, and all of it with "reduce motion".
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, IconButton } from '../../../components/kit';
import { WORLD_OPTIONS, type WorldId } from '../../../lib/settings/look';
import { DESIGN_W, gust, useEvery } from '../stage';
import { BANDS } from './bands';
import './picker.css';

export default function WorldPicker({
  cur,
  onPick,
  onClose,
}: {
  cur: WorldId;
  onPick: (id: WorldId) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(1);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => {
      if (el.clientWidth > 0) setZ(Math.round((el.clientWidth / DESIGN_W) * 1000) / 1000);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const first = setTimeout(() => gust(el), 1800);
    const vis = () => el.classList.toggle('wpk-hidden', document.hidden);
    document.addEventListener('visibilitychange', vis);
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('wpk-off', !e.isIntersecting)));
      el.querySelectorAll('.wpk-b').forEach((n) => io!.observe(n));
    }
    return () => {
      clearTimeout(first);
      document.removeEventListener('visibilitychange', vis);
      io?.disconnect();
    };
  }, []);
  useEvery(11000, () => gust(root.current));
  return (
    <div className="wpk" ref={root}>
      <div className="wpk-x">
        <IconButton icon="x" label="Close" id="theme-close-btn" onClick={onClose} />
      </div>
      <div className="wpk-in" style={{ zoom: z }}>
        <h2 className="wpk-title">Where do you want to spend today?</h2>
        {BANDS.map(({ id, h, art: Art, scrim, go }) => {
          const o = WORLD_OPTIONS.find((w) => w.id === id)!;
          const here = id === cur;
          return (
            <button
              key={id}
              type="button"
              className="wpk-b"
              data-theme={id}
              aria-pressed={here}
              aria-label={o.name + '. ' + o.water + (here ? '. You are here' : '')}
              style={{ height: h }}
              onClick={() => onPick(id)}
            >
              <span aria-hidden="true">
                <Art />
                <span
                  className="wpk-scrim"
                  style={{
                    background: `linear-gradient(180deg, rgba(0,0,0,0), ${scrim} 62%)`,
                    height: here ? 160 : undefined,
                  }}
                />
                <span className="wpk-text">
                  {here && (
                    <span className="wpk-here">
                      <Icon name="check-circle" fill />
                      You are here
                    </span>
                  )}
                  <span className="wpk-name">{o.name}</span>
                  <span className="wpk-line">{o.water}</span>
                </span>
                {!here && (
                  <span className="wpk-go" style={{ background: go[0], color: go[1] }}>
                    <Icon name="caret-right" />
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
