// The ghat road: a top piece, as many middle bends as the day needs, and an end piece. The bus follows its middle line.
type Pt = [number, number];
const TOP: Pt[] = [
  [328, 18],
  [326, 27],
  [321, 35],
  [314, 42],
  [306, 48],
  [296, 53],
  [285, 57],
  [274, 60],
  [262, 63],
  [250, 66],
  [238, 68],
  [227, 71],
  [216, 73],
  [205, 75],
  [194, 76],
  [184, 78],
  [173, 79],
  [163, 81],
  [152, 82],
  [141, 83],
  [130, 84],
  [119, 85],
  [108, 86],
  [97, 88],
  [87, 91],
  [77, 96],
  [67, 103],
  [59, 112],
  [53, 122],
];
const MID: Pt[] = [
  [52, 0],
  [58, 10],
  [70, 18],
  [84, 24],
  [99, 29],
  [113, 33],
  [127, 37],
  [140, 39],
  [153, 41],
  [166, 42],
  [178, 43],
  [191, 44],
  [204, 44],
  [216, 44],
  [229, 45],
  [242, 46],
  [255, 47],
  [268, 49],
  [282, 52],
  [295, 57],
  [310, 63],
  [324, 70],
  [336, 80],
  [342, 90],
  [339, 101],
  [330, 111],
  [317, 120],
  [304, 128],
  [291, 133],
  [277, 136],
  [264, 138],
  [250, 139],
  [237, 140],
  [224, 140],
  [211, 140],
  [199, 140],
  [186, 141],
  [174, 142],
  [161, 144],
  [148, 146],
  [135, 149],
  [121, 152],
  [106, 155],
  [90, 159],
  [74, 164],
  [60, 171],
  [50, 179],
];
const END: Pt[] = [
  [47, 0],
  [56, 13],
  [67, 25],
  [78, 34],
  [90, 41],
  [103, 45],
  [116, 48],
  [130, 49],
  [144, 49],
  [159, 49],
  [173, 48],
  [186, 48],
  [199, 48],
  [212, 48],
  [225, 49],
  [237, 51],
  [250, 53],
  [264, 56],
  [278, 59],
  [292, 64],
  [308, 69],
  [323, 75],
  [334, 82],
  [340, 92],
  [337, 103],
  [329, 115],
  [318, 126],
  [306, 133],
  [293, 138],
  [280, 142],
  [267, 143],
  [253, 144],
  [239, 144],
  [225, 144],
  [211, 144],
  [197, 145],
  [183, 146],
  [169, 148],
  [156, 152],
  [144, 156],
  [132, 163],
  [121, 171],
  [111, 181],
  [103, 192],
  [97, 204],
  [94, 217],
];
export const TOP_H = 132;
export const MID_H = 190;
export const END_H = 208;

/** Two milestones fit without a middle piece; each middle piece holds two more. */
export function midPieces(stones: number): number {
  return Math.max(0, Math.ceil((stones - 2) / 2));
}
export function roadHeight(mids: number): number {
  return TOP_H + MID_H * mids + END_H;
}
/** Milestone places: in a left bend, then in a right bend, and so on. */
export function stoneAt(i: number): { x: number; y: number } {
  return { x: i % 2 ? 20 : 124, y: 98 + 95 * i };
}

export interface BusRun {
  name: string;
  css: string;
  seconds: number;
  /** where it stands with calm motion */
  rest: string;
}
/** The bus as transform keyframes (they run without the main thread, unlike offset-path). */
export function busRun(mids: number): BusRun {
  const pts: Pt[] = [...TOP];
  for (let i = 0; i < mids; i++) for (const [x, y] of MID) pts.push([x, y + TOP_H + MID_H * i]);
  for (const [x, y] of END) pts.push([x, y + TOP_H + MID_H * mids]);
  const len = [0];
  const turn: number[] = [];
  pts.forEach((p, i) => {
    const q = pts[Math.min(i + 1, pts.length - 1)];
    const o = pts[Math.max(i - 1, 0)];
    let d = (Math.atan2(q[1] - o[1], q[0] - o[0]) * 180) / Math.PI;
    if (i) {
      len.push(len[i - 1] + Math.hypot(p[0] - o[0], p[1] - o[1]));
      while (d - turn[i - 1] > 180) d -= 360;
      while (d - turn[i - 1] < -180) d += 360;
    }
    turn.push(d);
  });
  const all = len[len.length - 1];
  const at = (i: number) => `translate(${pts[i][0] - 17}px,${pts[i][1] - 11.5}px) rotate(${turn[i].toFixed(1)}deg)`;
  const name = 'him-bus-' + mids;
  const last = pts.length - 1;
  const steps = pts.map((_, i) => {
    const p = ((len[i] / all) * 96).toFixed(2);
    return `${p}%{transform:${at(i)};opacity:${i < 2 || i > last - 2 ? 0 : 1}}`;
  });
  return {
    name,
    css: `@keyframes ${name}{${steps.join('')}100%{transform:${at(last)};opacity:0}}`,
    seconds: Math.round(all / 48),
    rest: at(Math.round(last * 0.45)),
  };
}
