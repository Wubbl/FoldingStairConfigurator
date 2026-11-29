/* The stair as a list of straight prisms: shared by the three.js model and the STEP export. */
import { D2R, rect, platesFor, tenonPts, type Geom, type Poly } from './geometry';
import { L } from './app';

export type V3 = [number, number, number];
export type Mat = 'str' | 'tread' | 'post' | 'rail' | 'steel';
/** 'fixed' stays put, 'free' moves with the outer stringer, a number turns with that tread (index into g.treads). */
export type Move = 'fixed' | 'free' | number;
/** poly in the plane across `axis` ((x, z) for 'y', (y, z) for 'x'), extruded along it from a0 to a1. */
export interface Part { name: string; poly: Poly; axis: 'x' | 'y'; a0: number; a1: number; mat: Mat; move: Move }

const circle = (c: [number, number], r: number, k = 24): Poly => [...Array(k).keys()].map(i => [c[0] + r * Math.cos(2 * Math.PI * i / k), c[1] + r * Math.sin(2 * Math.PI * i / k)]);

export function stairParts(g: Geom): Part[] {
  const p = g.p, out: Part[] = [];
  const y = (name: string, poly: Poly, a0: number, a1: number, mat: Mat, move: Move) => out.push({ name, poly, axis: 'y', a0, a1, mat, move });
  const x = (name: string, poly: Poly, a0: number, a1: number, mat: Mat, move: Move) => out.push({ name, poly, axis: 'x', a0, a1, mat, move });
  const nr = (blocks: unknown[], pre: string, i: number) => blocks.length > 1 ? ` ${pre}${i + 1}` : '';
  g.blocks.forEach((b, i) => y(L('Wandwange', 'Wall stringer') + nr(g.blocks, 'W', i), b.poly, 0, p.t, 'str', 'fixed'));
  g.fBlocks.forEach((b, i) => y(L('Freiwange', 'Outer stringer') + nr(g.fBlocks, 'F', i), b.poly, p.W - p.t, p.W, 'str', 'free'));
  if (g.mod && p.joint === 'butt') {
    platesFor(g, false).forEach((pl, i) => { if (pl.ok) y(`${L('Lasche', 'Splice plate')} W${i + 1}`, rect(pl.x0, pl.x1, pl.z0, pl.z1), p.t, p.t + 18, 'post', 'fixed'); });
    platesFor(g, true).forEach((pl, i) => { if (pl.ok) y(`${L('Lasche', 'Splice plate')} F${i + 1}`, rect(pl.x0, pl.x1, pl.z0, pl.z1), p.W, p.W + 18, 'post', 'free'); });
  }
  g.treads.forEach((tr, k) => {
    const st = `${L('Stufe', 'Tread')} ${tr.i}`;
    y(st, rect(tr.x0, tr.x1, tr.ztop - p.d, tr.ztop), p.t + 2, p.t + 2 + g.lt, 'tread', k);
    if (g.ax) {
      const Pw = g.pwOf(tr), Pf = g.pfOf(tr), xa = tr.x0 + g.lug + 3, xb = Math.min(tr.x1o - g.lug, tr.x1) - 3;
      x(`${st} ${L('Zapfen Wand', 'tenon wall')}`, tenonPts(p.t + 2, Pw, g.E, -1), xa, xb, 'tread', k);
      x(`${st} ${L('Zapfen frei', 'tenon outer')}`, tenonPts(p.t + 2 + g.lt, Pf, g.E, 1), xa, xb, 'tread', k);
      x(`${L('Achse', 'Axle')} ${tr.i} ${L('Wand', 'wall')}`, circle(Pw, p.dA / 2), tr.x0 - 3, tr.x1o + 3, 'steel', 'fixed');
      x(`${L('Achse', 'Axle')} ${tr.i} ${L('frei', 'outer')}`, circle(Pf, p.dA / 2), tr.x0 - 3, tr.x1o + 3, 'steel', 'free');
    }
  });
  if (p.rail === 'free') {
    g.posts.forEach((px, i) => y(`${L('Pfosten', 'Post')} ${i + 1}`, g.postPoly(px), p.W, p.W + p.pp, 'post', 'free'));
    y(L('Handlauf', 'Handrail'), g.railPoly!, g.yr0, g.yr1, 'rail', 'free');
  }
  if (p.rail === 'wall') {
    y(L('Handlauf', 'Handrail'), g.railPoly!, g.yr0, g.yr1, 'rail', 'fixed');
    g.brackets.forEach((bx, i) => {
      const z = g.zpt(bx), ym = (g.yr0 + g.yr1) / 2, nm = `${L('Halter', 'Bracket')} ${i + 1}`;
      y(nm, rect(bx - 12, bx + 12, z - 58, z - 40), 0, ym + 6, 'steel', 'fixed');
      y(`${nm} ${L('Stütze', 'stem')}`, rect(bx - 6, bx + 6, z - 40, z), ym - 6, ym + 6, 'steel', 'fixed');
    });
  }
  return out;
}

/** World position of a part's point (x, y, z in the unfolded stair) at fold angle thDeg, wall side mirrored if needed. */
export function poser(g: Geom, thDeg: number) {
  const th = thDeg * D2R, [dy, dz] = g.delta(th), c = Math.cos(th), s = Math.sin(th), mx = g.p.mirror ? -1 : 1;
  return (move: Move, [x, y, z]: V3): V3 => {
    if (move === 'free') { y += dy; z += dz; }
    else if (typeof move === 'number') { const [py, pz] = g.pwOf(g.treads[move]), u = y - py, v = z - pz; y = py + u * c - v * s; z = pz + u * s + v * c; }
    return [mx * x, y, z];
  };
}
/** Unfolded 3D point of a part's 2D vertex at extrusion position a. */
export const at = (pt: Part, [u, v]: [number, number], a: number): V3 => pt.axis === 'y' ? [u, a, v] : [a, u, v];
