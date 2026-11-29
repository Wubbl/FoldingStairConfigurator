import { describe, expect, it } from 'vitest';
import {
  area, clipX, dedupe, defaultInputs, spanAt, geom, makeBlocks, optimiseRisers, platesFor, readParams, rect, sArea, type Inputs, type StairType,
} from './geometry';
import { buildStair } from './viewer3d';
import { stairParts } from './parts';
import { toStep } from './step';
import occtimportjs from 'occt-import-js';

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
    for (const t of ['saw', 'axle'] as const) { const p = readParams({ ...defaultInputs(), endB: 'square' }, t); expect(p.d).toBe(p.t); expect(p.endB).toBe('plumb'); }
    for (const endB of ['point', 'slope']) expect(readParams({ ...defaultInputs(), endB }, 'straight').endB).toBe('plumb');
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
  it('gas spring on the tread: short spring, more force, still helps; rod point turns with the tread', () => {
    const gl = make(type, { lift: 'gas' }), gt = make(type, { lift: 'gas', gm: 'tread' });
    expect(gt.aIn).toBe(true); expect(gt.gdE).toBeLessThanOrEqual(gt.gdMax);
    expect(make(type, { lift: 'gas', gm: 'tread', gd: String(Math.ceil(gt.gdMax) + 20) }).aIn).toBe(false);
    expect(gt.L0).toBeLessThan(gl.L0 / 2);
    expect(gt.stroke).toBeLessThan(gl.stroke);
    expect(gt.P1).toBeGreaterThan(gl.P1);
    expect(gt.handMaxGas).toBeLessThan(gt.handMaxNo / 2);
    const P = gt.pwOf(gt.treads[0]), r = (th: number) => { const B = gt.springPose(1, th).B; return Math.hypot(B[0] - P[0], B[1] - P[1]); };
    expect(r(Math.PI / 2)).toBeCloseTo(r(0), 9);
    expect(gt.springPose(1, 1).A).toEqual(gt.springAt(1).A);
  });
  it('catalogue spring: rigid extension and stroke reserve', () => {
    const g0 = make(type, { lift: 'gas' }), gS = Math.ceil(g0.stroke / 10) * 10 + 20, gR = 450;
    const c = make(type, { lift: 'gas', gS: String(gS), gR: String(gR) });
    expect(c.cat).toBe(true);
    expect(c.ext).toBeCloseTo(c.L0 - gR - 10, 9);
    expect(c.reserve).toBeCloseTo(gR + c.ext + gS - c.L90, 9);
    expect(c.reserve).toBeGreaterThan(0);
    expect(make(type, { lift: 'gas', gS: String(Math.floor(g0.stroke) - 20), gR: String(gR) }).reserve).toBeLessThan(0);
    expect(make(type, { lift: 'gas', gS: '300' }).cat).toBe(false);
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

describe('block joint rules', () => {
  const box = (pts: [number, number][]) => { const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; };
  const overlaps = (a: ReturnType<typeof box>, x0: number, x1: number, z0: number, z1: number) => a.x0 < x1 && a.x1 > x0 && a.z0 < z1 && a.z1 > z0;
  it.each(TYPES)('%s: tabs and sockets stay clear of axles, hinge leaves, spring points and post bolts', type => {
    for (const joint of ['puzzle', 'dove', 'tenon']) for (const kb of ['1', '2', '3']) for (const rail of ['free', 'off']) for (const lift of ['none', 'gas']) {
      const g = make(type, { build: 'mod', joint, kb, rail, lift }), p = g.p;
      expect(g.splits.length).toBeGreaterThan(0);
      for (const free of [false, true]) for (const t of free ? g.fTabs : g.tabs) {
        const tag = `${joint} kb${kb} ${rail} ${lift} ${free ? 'outer' : 'wall'} x=${t.x}`;
        expect(t.ok, tag).toBe(true);
        const b = box(t.pts);
        for (const tr of g.treads) {
          if (g.ax) { const z = g.axleZ(tr, free); expect(overlaps(b, tr.x0, tr.x1o, z - p.dA / 2, z + p.dA / 2), `${tag} axle ${tr.i}`).toBe(false); }
          else { const z = g.hingeZ(tr, free); expect(overlaps(b, tr.x0 + p.be, tr.x1 - p.be, free ? z : z - p.bl, free ? z + p.bl : z), `${tag} hinge ${tr.i}`).toBe(false); }
        }
        for (const i of g.slots) { const sp = g.springAt(i), z = free ? sp.zm : sp.za; expect(overlaps(b, sp.xs - 10, sp.xs + 10, z - 10, z + 10), `${tag} spring`).toBe(false); }
      }
      for (const x of g.splits) {
        for (const i of g.slots) expect(Math.abs(g.springAt(i).xs - x)).toBeGreaterThan(g.a / 2);
        if (rail === 'free') for (const px of g.posts) expect(x < px - 20 || x > px + p.pw + 20).toBe(true);
      }
    }
  });
  it('a stringer too narrow for any joint is reported, not drawn into the edge', () => {
    const g = make('saw', { build: 'mod', joint: 'dove', B: '220', n: '10' });
    expect([...g.tabs, ...g.fTabs].some(t => !t.ok && t.hit === 'edge')).toBe(true);
  });
});

describe('stringer ends', () => {
  const near = (P: [number, number][], x: number, z: number) => P.some(q => Math.abs(q[0] - x) < .5 && Math.abs(q[1] - z) < .5);
  it.each(TYPES)('%s: only the outer stringer rests on the upper floor', type => {
    for (const cutT of ['heel', 'plumb', 'square']) {
      const g = make(type, { endT: 'rest', cutT, endW: 'edge' });
      expect(Math.max(...g.strPoly.map(q => q[0]))).toBeLessThanOrEqual(g.L + 1e-6);
      expect(Math.max(...g.strPoly.map(q => q[1]))).toBeLessThanOrEqual(g.p.H + 1e-6);
      expect(Math.max(...g.fPoly.map(q => q[0]))).toBeGreaterThanOrEqual(g.xE - 1e-6);
    }
  });
  it.each(TYPES)('%s: the wall stringer runs on under the slab until its bottom edge meets the underside', type => {
    for (const slab of ['0', '150', '250']) {
      const g = make(type, { slab, endT: 'rest' }), P = g.strPoly, zU = g.p.H - +slab;
      expect(g.xU).toBeGreaterThan(g.L);
      expect(Math.max(...P.map(q => q[0]))).toBeCloseTo(g.xU, 6);
      expect(g.zbot(g.xU)).toBeCloseTo(zU, 6);
      expect(near(P, g.xU, zU) && (+slab === 0 || near(P, g.L, zU))).toBe(true);
      for (const q of P) if (q[0] > g.L + 1e-6) expect(q[1]).toBeLessThanOrEqual(zU + 1e-6); // never into the slab
    }
    const thick = make(type, { slab: '500', B: '150' }); // stringer already reaches the underside at the slab edge
    expect(Math.max(...thick.strPoly.map(q => q[0]))).toBeLessThanOrEqual(thick.L + 1e-6);
  });
  it.each(TYPES)('%s: angled top cut ends in a plumb face of the given height', type => {
    const g = make(type, { endT: 'rest', cutT: 'heel', hE: '80' }), P = g.fPoly;
    expect(near(P, g.xE, g.p.H + 80)).toBe(true);
    expect(near(P, g.xE, g.p.H)).toBe(true);
    expect(Math.max(...P.map(q => q[0]))).toBeCloseTo(g.xE, 6); // bearing length exactly oT, nothing beyond
  });
  it.each(TYPES)('%s: one plumb front line for both stringers at the bottom', type => {
    const g = make(type, { oB: '100' }), xMin = (P: [number, number][]) => Math.min(...P.map(q => q[0]));
    expect(xMin(g.strPoly)).toBeCloseTo(-100, 6);
    expect(xMin(g.fPoly)).toBeCloseTo(-100, 6);
    const face = (P: [number, number][]) => Math.max(...P.filter(q => Math.abs(q[0] + 100) < .5).map(q => q[1]));
    expect(face(g.strPoly)).toBeCloseTo(g.faceB[0], 6);
    expect(face(g.fPoly)).toBeCloseTo(g.faceB[1], 6);
    if (g.saw) expect(g.faceB[1]).toBeGreaterThan(g.faceB[0]); // the outer stringer's top edge is higher
  });
  it.each(TYPES)('%s: a stringer whose top line reaches the floor first ends in a point there', type => {
    const g = make(type, { oB: '600' });
    expect(g.faceB[0]).toBeCloseTo(0, 6);
    expect(Math.min(...g.strPoly.map(q => q[1]))).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.min(...g.fPoly.map(q => q[1]))).toBeGreaterThanOrEqual(-1e-9);
  });
  it('axle lugs have no slit at the tread gap and blocks split on the riser line', () => {
    const g = make('axle', { build: 'mod' });
    for (const tr of g.treads.slice(0, -1)) {
      const xg = tr.i * g.a - g.p.f / 2;
      expect(spanAt(g.strPoly, xg)[1]).toBeCloseTo(tr.ztop - g.p.d + 2 * g.E, 6); // wall: back lug top
      expect(spanAt(g.fPoly, xg)[0]).toBeCloseTo(tr.ztop - 2 * g.E, 6); // outer: back lug bottom
    }
    for (const x of g.splits) expect(x / g.a).toBeCloseTo(Math.round(x / g.a), 9);
  });
});

it('modular splits stay inside both stringers when the outer one rests on the upper floor', () => {
  for (const type of TYPES) for (const kb of ['1', '2']) {
    const g = make(type, { build: 'mod', endT: 'rest', kb, joint: 'butt' });
    for (const x of g.splits) for (const P of [g.strPoly, g.fPoly]) expect(Math.max(...P.map(q => q[0])) - x).toBeGreaterThan(150);
  }
});

it('axle tenon spans the full tread thickness, both axles mid-thickness at the same height', () => {
  const g = make('axle', { t: '45', dA: '8', dL: '10', rail: 'off' }), tr = g.treads[2];
  expect(g.E).toBe(22.5);
  expect(g.pwOf(tr)[1]).toBeCloseTo(tr.ztop - 22.5, 9);
  expect(g.pfOf(tr)[1]).toBeCloseTo(tr.ztop - 22.5, 9);
  expect(g.boreT).toBe(10);
  expect(make('axle', { dA: '8', dL: '0' }).boreT).toBe(8.5); // no bearing: axle + 0.5
  expect(g.depthFold).toBeCloseTo(45, 9); // still folds flat into the sheet thickness
});

describe('STEP export', () => {
  // read it back with OpenCascade (WASM): every part a closed solid of the right volume, named
  const cases: [StairType, Inputs, number][] = [['straight', {}, 0], ['saw', { build: 'mod', rail: 'free', wall: 'links' }, 45], ['axle', { rail: 'wall', endT: 'rest' }, 90]];
  it.each(cases)('%s %j at %i° opens as one solid per part', async (type, over, th) => {
    const g = make(type, over), parts = stairParts(g), occt = await occtimportjs();
    const res = occt.ReadStepFile(new TextEncoder().encode(toStep(g, th, 'Klappstiege', 'test.step')), null);
    expect(res.success).toBe(true);
    expect(res.meshes.length).toBe(parts.length);
    const vol = (m: { attributes: { position: { array: number[] } }; index: { array: number[] } }) => {
      const P = m.attributes.position.array, I = m.index.array; let v = 0;
      for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]].map(k => [P[3 * k], P[3 * k + 1], P[3 * k + 2]]); v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
      return v / 6;
    };
    const byName = new Map(parts.map(pt => [pt.name, pt]));
    for (const m of res.meshes) {
      const pt = byName.get(m.name)!;
      expect(pt, m.name).toBeTruthy();
      expect(vol(m)).toBeCloseTo(area(pt.poly) * (pt.a1 - pt.a0), -1); // ±5 mm³ of the prism volume
    }
  }, 20000);
});
