// One group of five marks. Every world cuts, scratches or chalks them its own way.
import type { Look } from './scenery';

const wob = (i: number) => ((i * 7) % 5) - 2;

/** [x1, y1, x2, y2] of mark j (0..4) of a group on a 56 x 44 board. Forest notches lie across the trunk. */
function line(look: Look, i: number, j: number): [number, number, number, number] {
  const w = wob(i);
  if (look === 'forest') return j < 4 ? [12 + w, 7 + j * 10, 44 + w, 6 + j * 10] : [9, 39 + w * 0.5, 47, 4 - w * 0.5];
  if (j < 4) return [10 + j * 12 + w * 0.6, 5 + (w + 2) * 0.8, 12 + j * 12 - w * 0.6, 40 - w];
  return [3, 33 + w, 53, 11 - w];
}

function Stroke({ look, i, j }: { look: Look; i: number; j: number }) {
  const [x1, y1, x2, y2] = line(look, i, j);
  const d = `M${x1} ${y1}L${x2} ${y2}`;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  if (look === 'forest') {
    // A wedge cut out of the bark: dark upper lip, pale fresh wood below.
    const wedge = `M${x1} ${y1}Q${mx} ${my - 5} ${x2} ${y2}Q${mx} ${my + 6} ${x1} ${y1}Z`;
    return (
      <>
        <path className="sl-cutwood" d={wedge} />
        <path className="sl-cutlip" d={`M${x1} ${y1}Q${mx} ${my - 5} ${x2} ${y2}`} />
      </>
    );
  }
  if (look === 'volcano')
    // A jagged scratch in basalt.
    return <path className="sl-ink" d={`M${x1} ${y1}L${mx + 2} ${my - 3}L${mx - 2} ${my + 3}L${x2} ${y2}`} />;
  if (look === 'ocean')
    return (
      <>
        <path className="sl-groove" d={d} transform="translate(1.6 1.6)" />
        <path className="sl-ink" d={d} />
      </>
    );
  return (
    <>
      <path className="sl-ink" d={d} />
      <path className="sl-grain" d={d} transform="translate(1.4 .6)" />
    </>
  );
}

export function Group(p: { look: Look; start: number; n: number; scale: number; fresh: (i: number) => boolean }) {
  return (
    <svg
      className="sl-group"
      style={{ width: 56 * p.scale, height: 44 * p.scale }}
      viewBox="0 0 56 44"
      aria-hidden="true"
    >
      {Array.from({ length: p.n }, (_, j) => {
        const i = p.start + j;
        return (
          <g key={j} className={p.fresh(i) ? 'sl-mark sl-new' : 'sl-mark'}>
            <Stroke look={p.look} i={i} j={j} />
            {p.look === 'volcano' && p.fresh(i) && (
              <g className="sl-hot">
                <Stroke look={p.look} i={i} j={j} />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
