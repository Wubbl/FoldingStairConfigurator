import { describe, expect, it } from 'vitest';
import {
  area, clipX, dedupe, defaultInputs, geom, makeBlocks, optimiseRisers, platesFor, readParams, rect, sArea, type Inputs, type StairType,
} from './geometry';
import { buildStair } from './viewer3d';

const TYPES: StairType[] = ['straight', 'saw', 'axle'];
const make = (type: StairType, over: Inputs = {}) => geom(readParams({ ...defaultInputs(), ...over }, type));

describe('polygon helpers', () => {
  it('area and orientation', () => {
    expect(area(rect(0, 10, 0, 5))).toBe(50);
    expect(sArea(rect(0, 10, 0, 5))).toBeGreaterThan(0);
    expect(sArea(rect(0, 10, 0, 5).reverse())).toBeLessThan(0);
  });
  it('clipX keeps the slab between lo and hi', () => {
    const c = clipX(rect(0, 10, 0, 5), 2, 7);
    expect(area(c)).toBeCloseTo(25);
    expect(Math.min(...c.map(q => q[0]))).toBe(2);
    expect(Math.max(...c.map(q => q[0]))).toBe(7);
  });
  it('dedupe drops repeated and collinear points', () => {
    expect(dedupe([[0, 0], [5, 0], [5, 0], [10, 0], [10, 5], [0, 5], [0, 0]])).toEqual([[0, 0], [10, 0], [10, 5], [0, 5]]);
  });
});

describe('parameters', () => {
  it('falls back to defaults and clamps', () => {
    const p = readParams({ ...defaultInputs(), H: 'abc', n: '99', W: '10' }, 'straight');
    expect(p.H).toBe(2700); expect(p.n).toBe(30); expect(p.W).toBe(500);
  });
  it('room mode derives the going from the run', () => {
    const p = readParams(defaultInputs(), 'straight');
    expect(p.a).toBeCloseTo(3200 / 13);
  });
  it('cut-out types use the sheet thickness for treads', () => {
    for (const t of ['saw', 'axle'] as const) { const p = readParams(defaultInputs(), t); expect(p.d).toBe(p.t); expect(p.endB).toBe('riser'); }
  });
  it('optimiseRisers lands near 2r + g = 630', () => {
    const { n } = optimiseRisers(2700, 'room', 3200), s = 2700 / n, a = 3200 / (n - 1);
    expect(Math.abs(2 * s + a - 630)).toBeLessThan(25);
    const r = optimiseRisers(2700, 'a', 0);
    expect(2 * 2700 / r.n + r.a!).toBeCloseTo(630, -1);
  });
});

describe.each(TYPES)('%s stair', type => {
  const g = make(type);
  it('run, rise and treads', () => {
    expect(g.L).toBeCloseTo(3200);
    expect(g.s * g.n).toBeCloseTo(2700);
    expect(g.treads).toHaveLength(g.n - 1);
    expect(g.treads.at(-1)!.ztop).toBeCloseTo(2700 - g.s);
  });
  it('stringer outlines are closed, simple-looking polygons inside the cap', () => {
    for (const P of [g.strPoly, g.fPoly]) {
      expect(P.length).toBeGreaterThanOrEqual(3);
      expect(area(P)).toBeGreaterThan(0);
      for (const [x, z] of P) { expect(Number.isFinite(x) && Number.isFinite(z)).toBe(true); expect(z).toBeLessThanOrEqual(g.zCap + 1e-9); expect(z).toBeGreaterThanOrEqual(-1e-9); }
    }
  });
  it('fold motion is a parallelogram: pivot distance stays |h|', () => {
    const tr = g.treads[3], Pw = g.pwOf(tr), Pf = g.pfOf(tr), h = Math.hypot(...g.h);
    for (const deg of [0, 17, 45, 73, 90]) {
      const th = deg * Math.PI / 180, [dy, dz] = g.delta(th);
      expect(Math.hypot(Pf[0] + dy - Pw[0], Pf[1] + dz - Pw[1])).toBeCloseTo(h, 9);
    }
    expect(g.delta(0)).toEqual([0, 0]);
    expect(g.lift).toBeGreaterThan(0);
  });
  it('forces: lifting gets easier towards the folded position, gas springs help', () => {
    expect(g.handNo(0)).toBeGreaterThan(g.handNo(Math.PI / 2));
    expect(g.mFree).toBeGreaterThan(0); expect(g.mTreads).toBeGreaterThan(0);
    const gs = make(type, { lift: 'gas' });
    expect(gs.P1).toBeGreaterThan(0);
    expect(gs.handMaxGas).toBeLessThan(gs.handMaxNo);
    expect(gs.L90).toBeGreaterThan(gs.L0);
  });
  it.each(['puzzle', 'dove', 'tenon', 'butt'])('modular blocks (%s) keep the stringer area', joint => {
    const m = make(type, { build: 'mod', joint, kb: '3' });
    expect(m.splits.length).toBeGreaterThan(0);
    for (const [blocks, P] of [[m.blocks, m.strPoly], [m.fBlocks, m.fPoly]] as const) {
      expect(blocks).toHaveLength(m.splits.length + 1);
      // a tab adds to one block what it takes from the next
      expect(blocks.reduce((s, b) => s + area(b.poly), 0)).toBeCloseTo(area(P), 3);
    }
    if (joint === 'butt') expect(platesFor(m, false).every(pl => pl.x1 - pl.x0 >= 160)).toBe(true);
  });
  it('3D scene builds with finite geometry at any fold angle', () => {
    const { root, pose } = buildStair(make(type, { lift: 'gas', build: 'mod', rail: 'wall' }));
    for (const th of [0, 45, 90]) {
      pose(th); root.updateMatrixWorld(true);
      root.traverse(o => { for (const v of o.matrixWorld.elements) expect(Number.isFinite(v)).toBe(true); });
    }
  });
});

describe('folded depth', () => {
  it('cut-out stringers fold flat to the sheet thickness', () => {
    for (const type of ['saw', 'axle'] as const) {
      const g = make(type, { rail: 'off' });
      expect(g.depthFold).toBeCloseTo(g.p.t);
      expect(g.treadFoldY).toBeCloseTo(g.p.t);
      expect(make(type, { rail: 'wall' }).depthFold).toBeCloseTo(g.p.gapW + g.p.hw); // a wall handrail sticks out further
    }
  });
  it('free handrail posts add their thickness', () => {
    const g = make('saw', { rail: 'free' });
    expect(g.depthFold).toBeCloseTo(g.p.t + g.p.pp);
  });
  it('straight stringers stand beside each other when folded', () => {
    const g = make('straight', { rail: 'off' });
    expect(g.depthFold).toBeCloseTo(g.p.t + g.p.d + g.p.t); // wall stringer, tread thickness, outer stringer
  });
});

describe('block splitting', () => {
  it('splits a rectangle into two halves with a tab', () => {
    const { blocks, tabs } = makeBlocks(rect(0, 1000, 0, 200), [500], 'tenon');
    expect(blocks).toHaveLength(2);
    expect(area(blocks[0].poly) - 500 * 200).toBeCloseTo(2 * tabs[0].w2 * tabs[0].ln);
    expect(area(blocks[0].poly) + area(blocks[1].poly)).toBeCloseTo(1000 * 200);
  });
});
