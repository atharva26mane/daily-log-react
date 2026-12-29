// The forest scene SVG of the Forest sheet (old `scene` and the legend of `drawForest`, index.html ~9726-9750).
// Colours are the old drawing's own (this file is an SVG asset, allowed raw colours by check-tokens).
// The plants come from src/lib/forest (`plantSvg`), as the same markup string the old code built.
import { FOREST_ARIA, FOREST_LEGEND, plantSvg, type DayKindName, type ForestCell } from '../../lib/forest/forest';

/** Inner markup of one day's <g>: the tap area, the ring of the picked day, the plant. */
function cellInner(c: ForestCell, sel: boolean): string {
  return (
    '<rect x="-20" y="-50" width="40" height="56" fill="transparent"/>' +
    (sel ? '<ellipse cx="0" cy="2" rx="17" ry="5" fill="none" stroke="#b4532a" stroke-width="2"/>' : '') +
    plantSvg(c.kind.k, c.seed, c.kind.p || 0)
  );
}

export function ForestScene({
  cells,
  selKey,
  onPick,
}: {
  cells: readonly ForestCell[];
  selKey: string;
  onPick: (key: string) => void;
}) {
  return (
    <svg className="fr-svg" viewBox="0 0 360 310" aria-label={FOREST_ARIA}>
      <path d="M0 74 C70 52 150 60 200 56 C260 52 320 60 360 70 V310 H0Z" fill="#c9dcb3" />
      <path d="M0 190 C90 176 250 182 360 192 V310 H0Z" fill="#b6d0a0" />
      {cells.map((c) => {
        const sel = c.key === selKey;
        return (
          <g
            key={c.key}
            className={'fr-c' + (sel ? ' sel' : '') + (c.kind.today ? ' today' : '')}
            data-k={c.key}
            transform={'translate(' + c.x.toFixed(1) + ' ' + c.y.toFixed(1) + ') scale(' + c.scale.toFixed(3) + ')'}
            role="button"
            aria-label={c.label}
            tabIndex={0}
            aria-pressed={c.key === selKey}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              onPick(c.key);
            }}
            onClick={() => onPick(c.key)}
            dangerouslySetInnerHTML={{ __html: cellInner(c, sel) }}
          ></g>
        );
      })}
    </svg>
  );
}

const LEGEND_KINDS: DayKindName[] = ['tree', 'young', 'dry'];

export function ForestLegend() {
  return (
    <div className="fr-legend">
      {LEGEND_KINDS.map((k, i) => (
        <span key={k}>
          <svg viewBox="-18 -48 36 52" dangerouslySetInnerHTML={{ __html: plantSvg(k, 0.2, 1) }}></svg>
          {FOREST_LEGEND[i]}
        </span>
      ))}
    </div>
  );
}
