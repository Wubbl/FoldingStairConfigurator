/* Pure stair geometry: no DOM, no i18n. Everything in mm, angles in radians.
   x = walking direction (horizontal), y = across (wall at y = 0), z = up. Finished floor below at z = 0.
   All types fold as a parallelogram: each tread turns about its wall pivot Pw, the outer stringer
   translates by R(θ)·h − h, where h = Pf − Pw is the pivot offset. */

export type Pt = [number, number];
export type Poly = Pt[];
export type StairType = 'straight' | 'saw' | 'axle';
export const D2R = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/* ---------- Parameters ---------- */
/** [default, min, max] */
export const NUM = {
  H: [2700, 1500, 5000], W: [800, 500, 1500], Lr: [3200, 800, 9000], n: [14, 3, 30], a: [245, 150, 400], f: [5, 0, 30],
  d: [40, 20, 80], t: [45, 25, 100], B: [300, 150, 600], ev: [40, 0, 150], kb: [2, 1, 8], oB: [30, 0, 600], oT: [300, 50, 1500],
  hT: [300, 0, 1500], hE: [60, 0, 400], be: [15, 0, 80], bl: [30, 10, 60], dA: [8, 6, 30], dL: [10, 0, 40], nf: [2, 1, 4], gl: [200, 60, 600], gd: [0, 0, 700], gS: [0, 0, 1000], gR: [0, 0, 2000], rho: [470, 300, 1000],
  Hh: [900, 700, 1200], hh: [50, 30, 100], hw: [50, 30, 100], pw: [60, 40, 140], pp: [60, 40, 140], ps: [1300, 500, 2500],
  gapW: [60, 30, 150], bs: [1000, 400, 1500], slab: [250, 0, 500],
} satisfies Record<string, [number, number, number]>;
export const SELD = {
  build: 'one', joint: 'puzzle', wall: 'rechts', mode: 'room', endB: 'plumb', endW: 'slab', endT: 'edge', cutT: 'heel', lift: 'none', gm: 'free', rail: 'free',
};
export type NumKey = keyof typeof NUM;
export type SelKey = keyof typeof SELD;
export type Params = Record<NumKey, number> & Record<SelKey, string> & { type: StairType; mirror: boolean };
export type Inputs = Record<string, string>;

export function defaultInputs(): Inputs {
  const V: Inputs = {};
  for (const k in NUM) V[k] = String(NUM[k as NumKey][0]);
  for (const k in SELD) V[k] = SELD[k as SelKey];
  return V;
}

/** Raw form strings → clamped, consistent parameters. */
export function readParams(V: Inputs, type: StairType): Params {
  const p = { type } as Params;
  for (const k of Object.keys(NUM) as NumKey[]) {
    let v = parseFloat(V[k]);
    if (!isFinite(v)) v = NUM[k][0];
    p[k] = clamp(v, NUM[k][1], NUM[k][2]);
  }
  for (const k of Object.keys(SELD) as SelKey[]) p[k] = V[k] || SELD[k];
  p.n = Math.round(p.n); p.kb = Math.round(p.kb); p.nf = Math.round(p.nf);
  if (p.mode === 'room') p.a = clamp(p.Lr / (p.n - 1), 100, 500);
  p.f = Math.min(p.f, p.a - 50); p.be = Math.min(p.be, (p.a - p.f) / 3);
  p.mirror = p.wall === 'links';
  if (p.endB === 'point' || p.endB === 'slope') p.endB = 'plumb'; // older saved values: same cut, now set by oB
  if (p.type !== 'straight') { p.d = p.t; if (p.endB === 'square') p.endB = 'plumb'; } // from one sheet: tread as thick as the stringer
  return p;
}

/** Number of risers (and going, in 'a' mode) closest to 2r + g = 630. */
export function optimiseRisers(H: number, mode: string, Lr: number): { n: number; a?: number } {
  if (mode === 'room') {
    let best: { n: number; pen: number } | null = null;
    for (let n = 3; n <= 30; n++) {
      const s = H / n, a = Lr / (n - 1), pen = Math.abs(2 * s + a - 630) + (s > 200 ? (s - 200) * 5 : 0) + (a < 220 ? (220 - a) * 3 : 0);
      if (!best || pen < best.pen) best = { n, pen };
    }
    return { n: best!.n };
  }
  const n = Math.max(3, Math.round(H / 185));
  return { n, a: Math.round(630 - 2 * H / n) };
}

/* ---------- 2D polygon helpers ---------- */
export function clipHalf(poly: Poly, fn: (q: Pt) => number, snap: (q: Pt) => Pt): Poly {
  const out: Poly = [];
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length], fp = fn(P), fq = fn(Q);
    if (fp >= 0) out.push(P);
    if ((fp >= 0) !== (fq >= 0)) { const t = fp / (fp - fq); out.push(snap([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t])); }
  }
  return out;
}
export function clipX(poly: Poly, lo: number, hi: number): Poly {
  let p = poly;
  if (isFinite(lo)) p = clipHalf(p, q => q[0] - lo, q => [lo, q[1]]);
  if (p.length && isFinite(hi)) p = clipHalf(p, q => hi - q[0], q => [hi, q[1]]);
  return p;
}
/** Drop duplicate and collinear points. */
export function dedupe(P: Poly): Poly {
  const o: Poly = [];
  P.forEach(q => { const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > .05) o.push(q); });
  while (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < .05) o.pop();
  let ch = true;
  while (ch && o.length > 3) {
    ch = false;
    for (let i = 0; i < o.length; i++) {
      const a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) < 1e-3 * Math.hypot(c[0] - a[0], c[1] - a[1])) { o.splice(i, 1); ch = true; break; }
    }
  }
  return o;
}
export const sArea = (P: Poly) => { let A = 0; for (let i = 0; i < P.length; i++) { const u = P[i], v = P[(i + 1) % P.length]; A += u[0] * v[1] - v[0] * u[1]; } return A / 2; };
export const area = (P: Poly) => Math.abs(sArea(P));
export const centroid = (P: Poly): Pt => {
  let A = 0, cx = 0, cz = 0;
  for (let i = 0; i < P.length; i++) { const u = P[i], v = P[(i + 1) % P.length], c = u[0] * v[1] - v[0] * u[1]; A += c; cx += (u[0] + v[0]) * c; cz += (u[1] + v[1]) * c; }
  A /= 2; return A ? [cx / (6 * A), cz / (6 * A)] : P[0];
};
export const rect = (x0: number, x1: number, z0: number, z1: number): Poly => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Vertical extent of a polygon at x. */
export function spanAt(P: Poly, x: number): Pt {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    if (Math.abs(a[0] - x) < .6) { lo = Math.min(lo, a[1]); hi = Math.max(hi, a[1]); }
    if ((a[0] - x) * (b[0] - x) < 0) { const z = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); lo = Math.min(lo, z); hi = Math.max(hi, z); }
  }
  return [lo, hi];
}

/* ---------- Block joints ---------- */
export interface Tab {
  x: number; zc: number; h: number; lo: number; hi: number; pts: Poly; style: string; w2: number; w3: number; ln: number; rh: number; pl: number;
  /** +1: tab points to +x (socket in the upper block), −1: to −x. */
  dir: number;
  /** false: no position clears all keep-out areas; hit names the first obstacle. */
  ok: boolean; hit: string;
}
/** Area a tab and its socket must stay clear of (model x/z), e.g. a hinge leaf or an axle lug. */
export interface Keep { x0: number; x1: number; z0: number; z1: number; what: string }

function tabShape(x: number, zc: number, h: number, style: string, dir: number) {
  const X = (d: number) => x + dir * d;
  if (style === 'dove') { const w2 = clamp(h * .11, 8, 24), w3 = w2 * 1.7, ln = clamp(h * .2, 18, 45); return { pts: [[x, zc - w2], [X(ln), zc - w3], [X(ln), zc + w3], [x, zc + w2]] as Poly, w2, w3, ln }; }
  if (style === 'tenon') { const w2 = clamp(h * .18, 12, 45), ln = clamp(h * .22, 20, 50); return { pts: [[x, zc - w2], [X(ln), zc - w2], [X(ln), zc + w2], [x, zc + w2]] as Poly, w2, ln }; }
  const rh = clamp(h * .16, 10, 30), w2 = rh * .55, ln = rh * .45, b = Math.asin(w2 / rh), hx = X(ln) + dir * rh * Math.cos(b);
  const pts: Poly = [[x, zc - w2], [X(ln), zc - w2]];
  for (let k = 1; k < 24; k++) { const f = -Math.PI + b + (2 * Math.PI - 2 * b) * k / 24; pts.push([hx + dir * rh * Math.cos(f), zc + rh * Math.sin(f)]); }
  pts.push([X(ln), zc + w2], [x, zc + w2]);
  return { pts, rh, w2, ln };
}
/** Why a tab does not fit: '' if it does, 'edge' if too little timber is left around it, else the keep-out it hits. */
export function tabProblem(P: Poly, pts: Poly, keep: Keep[], face: Pt = [-Infinity, Infinity]): string {
  const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), m = clamp((z1 - z0) * .25, 10, 20);
  if (z0 - m < face[0] || z1 + m > face[1]) return 'edge';
  for (let k = 0; k <= 8; k++) { const [lo, hi] = spanAt(P, x0 + (x1 - x0) * k / 8); if (z0 - m < lo || z1 + m > hi) return 'edge'; }
  for (const r of keep) if (x0 < r.x1 && x1 > r.x0 && z0 < r.z1 && z1 > r.z0) return r.what;
  return '';
}
/** Joint at the plumb split line x. Starts centred, pointing to +x; moves up/down in 2 mm steps and
    flips direction until the tab keeps timber around it and clears every keep-out area. */
export function tabAt(P: Poly, x: number, style: string, keep: Keep[] = []): Tab {
  let [lo, hi] = spanAt(P, x);
  if (P.some(q => Math.abs(q[0] - x) < .6)) { // split on a vertex line (e.g. a riser): use the face both blocks share
    const l = spanAt(P, x - 1), r = spanAt(P, x + 1); lo = Math.max(l[0], r[0]); hi = Math.min(l[1], r[1]);
  }
  const h = hi - lo, zc0 = (lo + hi) / 2;
  const base = { x, h, lo, hi, style, w2: 0, w3: 0, ln: 0, rh: 0, pl: 0, ok: true, hit: '' };
  if (style === 'butt') return { ...base, zc: zc0, pts: [], dir: 1, pl: Math.round(clamp(h * .8, 160, 320) / 10) * 10 };
  let first: Tab | null = null;
  for (let k = 0; k <= h / 4; k++) for (const sg of k ? [1, -1] : [1]) for (const dir of [1, -1]) {
    const zc = zc0 + sg * k * 2, t: Tab = { ...base, zc, dir, ...tabShape(x, zc, h, style, dir) }, hit = tabProblem(P, t.pts, keep, [lo, hi]);
    if (!hit) return t;
    first ??= { ...t, ok: false, hit };
  }
  return first!;
}
function insertOnEdge(P: Poly, x: number, tab: Tab): Poly {
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length];
    if (Math.abs(A[0] - x) < .6 && Math.abs(B[0] - x) < .6 && tab.zc > Math.min(A[1], B[1]) && tab.zc < Math.max(A[1], B[1])) {
      const ins = B[1] > A[1] ? tab.pts : tab.pts.slice().reverse();
      return P.slice(0, i + 1).concat(ins, P.slice(i + 1));
    }
  }
  return P;
}
export interface Block { j: number; poly: Poly; lo: number; hi: number }
export function makeBlocks(poly: Poly, splits: number[], style: string, keep: Keep[] = []): { blocks: Block[]; tabs: Tab[] } {
  const xs = [-Infinity, ...splits, Infinity], tabs = splits.map(x => tabAt(poly, x, style, keep)), out: Block[] = [];
  for (let j = 0; j < xs.length - 1; j++) {
    let pc = clipX(poly, xs[j], xs[j + 1]);
    if (pc.length < 3) continue;
    pc = dedupe(pc);
    if (j < splits.length && tabs[j].pts.length) pc = insertOnEdge(pc, xs[j + 1], tabs[j]);
    if (j > 0 && tabs[j - 1].pts.length) pc = insertOnEdge(pc, xs[j], tabs[j - 1]);
    out.push({ j, poly: pc, lo: xs[j], hi: xs[j + 1] });
  }
  return { blocks: out, tabs };
}

/* ---------- Stair geometry ---------- */
export interface Tread { i: number; x0: number; x1: number; x1o: number; ztop: number; slot?: boolean }

export function geom(p: Params) {
  const n = p.n, s = p.H / n, a = p.a, ta = s / a, al = Math.atan(ta), ca = Math.cos(al), sa = Math.sin(al);
  const saw = p.type !== 'straight', ax = p.type === 'axle', mod = p.build === 'mod';
  const L = (n - 1) * a, c = p.W - 2 * p.t, lt = c - 4, Bv = p.B / ca;
  const znose = (x: number) => s + x * ta;
  const evE = saw ? 0 : p.ev;
  const off0 = s + evE - (saw ? p.d : 0);
  const topLine = (x: number) => off0 + x * ta; // wall stringer: top edge (straight) or line of tooth tips (cut-out)
  const zbot = (x: number) => topLine(x) - Bv;
  const D = a - p.f, hl = D - 2 * p.be;
  const treads: Tread[] = [];
  for (let i = 1; i <= n - 1; i++) treads.push({ i, x0: (i - 1) * a, x1: i * a - p.f, x1o: i * a - p.f, ztop: i * s });
  // axle stairs: the tenon is the full tread end, rounded around the axle in the middle of the tread thickness
  const E = ax ? p.d / 2 : 0, boreT = ax ? Math.max(p.dL, p.dA + .5) : 0, lug = Math.round(clamp(D * .22, 30, 90));
  const inLug = (tr: Tread, x: number) => x < tr.x0 + lug || x > tr.x1o - lug; // the back lug runs through to the next riser: no slit
  const xE = p.endT === 'rest' ? L + p.oT : L, zCap = p.endT === 'rest' ? p.H + p.hT : p.H;
  const B0 = (x: number) => Math.max(zbot(x), 0);
  const xb = (Bv - off0) / ta;
  /** Bottom end: one plumb front cut oB before the first riser for both stringers, but no further than where
      the stringer's top line z = z0 + x·ta reaches the floor (then it ends in a point). */
  const front = (z0: number) => Math.max(-p.oB, -z0 / ta);
  /** 'heel' top cut: square to the stringer from the top edge down to a plumb end face hE above the upper floor.
      Returns the corner on the top edge, or null if the top edge is already lower. */
  const heel = (zTop: number, zBot: number): Pt | null => {
    const zE = p.H + p.hE, t = (zTop - zE) * ca;
    return p.cutT === 'heel' && t > 0 && zE > zBot ? [xE - t * sa, zE + t * ca] : null;
  };

  /* Top of the wall stringer: at the slab edge, or on under the slab until its bottom edge meets the slab underside
     (it bears against the slab there). Only the outer stringer may rest on the upper floor. */
  const zU = p.H - p.slab, xU = p.endW === 'slab' ? (zU + Bv - off0) / ta : L;

  /* Straight stringer */
  const straightPoly = (rest: boolean) => {
    const xEnd = rest ? xE : L, cap = rest ? zCap : p.H, top: Poly = [], bot: Poly = [];
    let xS: number, zS: number;
    const xF0 = -p.oB;
    if (p.endB === 'square') { const Q: Pt = [xF0, topLine(xF0)], lf = Q[1] / ca, l = Math.min(lf, p.B); top.push(Q); xS = Q[0] + l * sa; zS = Math.max(0, Q[1] - l * ca); }
    else { const xF = front(off0); top.push([xF, topLine(xF)]); xS = xF; zS = B0(xF); }
    top.push([xEnd, topLine(xEnd)]);
    bot.push([xS, zS]);
    if (xb > xS + .5 && xb < Math.min(xEnd, L) - .5) bot.push([xb, 0]);
    if (xEnd > L + .5) {
      const zL = B0(L); bot.push([L, zL]); if (zL < p.H - .5) bot.push([L, p.H]);
      const xc = (p.H + Bv - off0) / ta; let P2: Pt;
      if (p.cutT === 'square') { const Q = top[top.length - 1], lh = (Q[1] - p.H) / ca, l = Math.max(0, Math.min(lh, p.B)); P2 = [Q[0] + l * sa, Math.max(p.H, Q[1] - l * ca)]; }
      else {
        P2 = [xE, Math.max(zbot(xE), p.H)];
        const Q = heel(topLine(xE), P2[1]); if (Q) top.splice(top.length - 1, 1, Q, [xE, p.H + p.hE]);
      }
      if (xc > L + .5 && xc < P2[0] - .5) bot.push([xc, p.H]);
      bot.push(P2);
    } else if (!rest && xU > L + .5) top.push([L, zU], [xU, zU]); // wall stringer: on under the slab
    else bot.push([L, B0(L)]);
    return dedupe(clipHalf(top.concat(bot.slice().reverse()), q => cap - q[1], q => [q[0], cap]));
  };

  /* Wall stringer */
  let strPoly: Poly;
  if (!saw) strPoly = straightPoly(false);
  else {
    // notch top = underside of the tread; with axles, lugs at front and back
    const top: Poly = [], bot: Poly = [];
    let xS = 0, zS = B0(0);
    const xF = front(off0); if (xF < -.5) { top.push([xF, topLine(xF)]); xS = xF; zS = 0; }
    for (const tr of treads) {
      const i = tr.i, zt = tr.ztop - p.d;
      if (ax) { const zl = zt + 2 * E; top.push([tr.x0, zl], [tr.x0 + lug, zl], [tr.x0 + lug, zt], [tr.x1o - lug, zt], [tr.x1o - lug, zl], [i * a, zl]); }
      else top.push([tr.x0, zt], [i * a, zt]);
    }
    if (xU > L + .5) top.push([L, zU], [xU, zU]);
    bot.push([xS, zS]);
    if (xb > xS + .5 && xb < L - .5) bot.push([xb, 0]);
    if (xU <= L + .5) bot.push([L, B0(L)]);
    strPoly = dedupe(clipHalf(top.concat(bot.slice().reverse()), q => p.H - q[1], q => [q[0], p.H]));
  }

  /* Outer stringer: straight = like the wall stringer; cut-out = sits over the treads, underside follows the tread tops */
  const fTopL = (x: number) => x * ta + Bv;
  let fPoly: Poly;
  if (!saw) fPoly = straightPoly(true);
  else {
    const xF = front(Bv), und: Poly = [[xF, 0], [0, 0]];
    for (const tr of treads) {
      const i = tr.i, zu = tr.ztop;
      if (ax) { const zl = zu - 2 * E; und.push([tr.x0, zl], [tr.x0 + lug, zl], [tr.x0 + lug, zu], [tr.x1o - lug, zu], [tr.x1o - lug, zl], [i * a, zl]); }
      else und.push([tr.x0, zu], [i * a, zu]);
    }
    und.push([L, p.H]);
    let tops: Poly;
    if (xE > L + .5) {
      if (p.cutT === 'square') { const Q: Pt = [xE, fTopL(xE)], l = Math.max(0, (Q[1] - p.H) / ca); und.push([xE + l * sa, p.H]); tops = [Q, [xF, fTopL(xF)]]; }
      else { und.push([xE, p.H]); const Q = heel(fTopL(xE), p.H); tops = Q ? [[xE, p.H + p.hE], Q, [xF, fTopL(xF)]] : [[xE, fTopL(xE)], [xF, fTopL(xF)]]; }
    } else tops = [[L, fTopL(L)], [xF, fTopL(xF)]];
    fPoly = dedupe(clipHalf(und.concat(tops), q => zCap - q[1], q => [q[0], zCap]));
  }
  const xs_ = (P: Poly) => P.map(q => q[0]), zs_ = (P: Poly) => P.map(q => q[1]);
  /** Height of the plumb front face at the bottom: [wall stringer, outer stringer] (equal for straight stringers). */
  const faceB: Pt = p.endB === 'square' && !saw ? [0, 0] : [topLine(front(off0)), saw ? fTopL(front(Bv)) : topLine(front(off0))];
  const xMin = Math.min(...xs_(strPoly), ...xs_(fPoly)), xMax = Math.max(...xs_(strPoly), ...xs_(fPoly));
  const zMaxStr = Math.max(...zs_(strPoly)), zMaxF = Math.max(...zs_(fPoly));
  const topAtCap = (cap: number) => (x: number) => {
    let z: number;
    if (!saw || x >= L) z = topLine(x); else if (x < 0) z = 0;
    else { const i = Math.floor(x / a) + 1, tr = treads[i - 1]; z = i * s - p.d; if (ax && tr && inLug(tr, x)) z += 2 * E; }
    return Math.min(z, cap);
  };
  const topAt = topAtCap(p.H);
  const botAt = (x: number) => x > L ? Math.max(zbot(x), p.H) : B0(x);
  const fTopAt = saw ? (x: number) => Math.min(fTopL(x), zCap) : topAtCap(zCap);
  const fBotAt = saw ? (x: number) => {
    if (x < 0) return 0; if (x >= L) return p.H;
    const i = Math.floor(x / a) + 1, tr = treads[i - 1]; let z = i * s; if (ax && tr && inLug(tr, x)) z -= 2 * E; return z;
  } : botAt;

  /* Pivots and motion */
  const pwOf = saw ? (tr: Tread): Pt => [p.t - E, tr.ztop - p.d + E] : (tr: Tread): Pt => [p.t, tr.ztop];
  const h: Pt = saw ? [c + 2 * E, p.d - 2 * E] : [c, -p.d];
  const pfOf = (tr: Tread): Pt => { const P = pwOf(tr); return [P[0] + h[0], P[1] + h[1]]; };
  /** Translation of the outer stringer at fold angle th. */
  const delta = (th: number): Pt => { const [hy, hz] = h, c_ = Math.cos(th), s_ = Math.sin(th); return [hy * c_ - hz * s_ - hy, hy * s_ + hz * c_ - hz]; };
  const d90 = delta(Math.PI / 2), lift = d90[1], shift = -d90[0];
  // hinge axis on the stringers: wall side leaf down, outer side leaf up
  const hingeZ = (tr: Tread, free: boolean) => saw ? (free ? tr.ztop : tr.ztop - p.d) : (free ? tr.ztop - p.d : tr.ztop);
  const axleZ = (tr: Tread, free: boolean) => free ? pfOf(tr)[1] : pwOf(tr)[1];

  /* Gas springs */
  const gas = p.lift === 'gas', sw = 40;
  const tm = p.gm === 'tread', ys0 = p.t + 20, ys1 = p.W - p.t - 20;
  /** Spring i in the bay behind tread i: cylinder point A on the wall stringer, rod point B on the outer stringer
      or (tm) on a bracket at the back end of tread i, both (y, z) in the unfolded stair. */
  let gdE = p.gd; // cylinder point below the pivot (tm), set below when 0 = auto
  const springAt = (i: number) => {
    const xs = i * a - sw / 2, tr = treads[i - 1], P = pwOf(tr);
    const A: Pt = tm ? [ys0, P[1] - gdE] : [ys0, zbot(xs) + 40];
    const B: Pt = tm ? [Math.min(P[0] + p.gl, ys1), tr.ztop - p.d / 2] : [ys1, saw ? i * s + 40 : i * s + (s - p.d) / 2];
    return { xs, A, B, za: A[1], zm: B[1] };
  };
  /** Spring end points at fold angle th: B moves with the outer stringer, or turns with the tread about its wall pivot. */
  const springPose = (i: number, th: number): { A: Pt; B: Pt } => {
    const { A, B } = springAt(i);
    if (!tm) { const [dy, dz] = delta(th); return { A, B: [B[0] + dy, B[1] + dz] }; }
    const P = pwOf(treads[i - 1]), u = B[0] - P[0], v = B[1] - P[1], c_ = Math.cos(th), s_ = Math.sin(th);
    return { A, B: [P[0] + u * c_ - v * s_, P[1] + u * s_ + v * c_] };
  };
  let slots: number[] = [];
  if (gas) {
    const m = n - 1, set = new Set<number>();
    for (let k = 0; k < p.nf; k++) set.add(Math.max(1, Math.min(m, Math.round((k + .5) * m / p.nf))));
    slots = [...set].sort((x, y) => x - y);
    slots.forEach(i => { const tr = treads[i - 1]; tr.x1 = Math.min(tr.x1, i * a - sw); tr.slot = true; });
  }
  /** tm: deepest cylinder point below the pivot that still sits in the wall stringer (25 mm edge distance, above the floor) at every spring. */
  const gdMax = Math.min(...slots.map(i => pwOf(treads[i - 1])[1] - Math.max(0, zbot(i * a - sw / 2)) - 25));
  if (tm && gas && !(p.gd > 0)) gdE = Math.max(40, Math.floor(gdMax / 10) * 10);

  /* Handrail */
  const zrt = (x: number) => znose(x) + p.Hh, hv = p.hh / ca, zpt = (x: number) => zrt(x) - hv;
  const zpb = saw ? (x: number) => x * ta + s + 20 : (x: number) => zbot(x) + 25;
  const posts: number[] = [], brackets: number[] = [];
  let railPoly: Poly | null = null, Lp = 0, postSpacing = 0, xr0 = 0, xr1 = 0, yr0 = 0, yr1 = 0;
  const postPoly = (x: number): Poly => [[x, zpb(x)], [x + p.pw, zpb(x + p.pw)], [x + p.pw, zpt(x + p.pw)], [x, zpt(x)]];
  if (p.rail === 'free') {
    Lp = zpt(0) - zpb(0);
    const xT = saw ? L : (p.H - off0) / ta, xs0 = Math.max(saw ? 0 : xb, xMin) + 20, xs1 = Math.min(xT, L) - p.pw - 20;
    const k = xs1 > xs0 ? Math.max(2, Math.ceil((xs1 - xs0) / p.ps) + 1) : 1;
    for (let j = 0; j < k; j++) posts.push(k === 1 ? xs0 : xs0 + (xs1 - xs0) * j / (k - 1));
    postSpacing = k > 1 ? (xs1 - xs0) / (k - 1) : 0;
    xr0 = Math.max(xMin, posts[0] - 120); xr1 = Math.min(L, posts[k - 1] + p.pw + 120);
    yr0 = p.W + p.pp / 2 - p.hw / 2; yr1 = yr0 + p.hw;
  } else if (p.rail === 'wall') {
    xr0 = Math.max(xMin, -a * .5); xr1 = L - 40; yr0 = p.gapW; yr1 = p.gapW + p.hw;
    const span = xr1 - xr0 - 200, k = Math.max(2, Math.ceil(span / p.bs) + 1);
    for (let j = 0; j < k; j++) brackets.push(xr0 + 100 + span * j / (k - 1));
  }
  if (p.rail !== 'off') railPoly = [[xr0, zpt(xr0)], [xr0, zrt(xr0)], [xr1, zrt(xr1)], [xr1, zpt(xr1)]];

  /* Split into blocks, both stringers at the same places: in the tread gaps (axles: at the riser), every kb steps,
     but never through a spring bay or a handrail post (then one tread later or earlier, or none) */
  const splits: number[] = [];
  if (mod) {
    const k = Math.max(1, p.kb), xAt = (i: number) => ax ? i * a : i * a - p.f / 2; // axle stairs: on the riser line, between two lugs
    const blocked = (i: number) => slots.includes(i) || (p.rail === 'free' && posts.some(x => xAt(i) > x - 20 && xAt(i) < x + p.pw + 20));
    let last = 0;
    for (let i = k; i <= n - 1; i += k) {
      const j = [i, i + 1, i - 1].find(j => j > last && j <= n - 1 && !blocked(j));
      if (j === undefined) continue;
      const xs = xAt(j), inside = (P: Poly) => xs > Math.min(...xs_(P)) + 150 && xs < Math.max(...xs_(P)) - 150; // in both stringers
      if (inside(strPoly) && inside(fPoly)) { splits.push(xs); last = j; }
    }
    if (splits.length && xMax - splits[splits.length - 1] < k * a * .45) splits.pop();
  }
  /* Blocks: joints keep clear of hinge leaves, axle lugs, spring points and post bolts (+10 mm) */
  const keepOut = (free: boolean) => {
    const K: Keep[] = [], c = 10, add = (x0: number, x1: number, z0: number, z1: number, what: string) => K.push({ x0: x0 - c, x1: x1 + c, z0: z0 - c, z1: z1 + c, what });
    for (const tr of treads) {
      if (ax) { const z0 = free ? tr.ztop - 2 * E : tr.ztop - p.d; add(tr.x0, tr.x0 + lug, z0, z0 + 2 * E, 'axle'); add(tr.x1o - lug, tr.x0 + a, z0, z0 + 2 * E, 'axle'); }
      else { const z = hingeZ(tr, free); add(tr.x0 + p.be, tr.x1 - p.be, free ? z : z - p.bl, free ? z + p.bl : z, 'hinge'); }
    }
    if (!(free && tm)) slots.forEach(i => { const sp = springAt(i), z = free ? sp.zm : sp.za; add(sp.xs - 20, sp.xs + 20, z - 20, z + 20, 'spring'); });
    if (free && p.rail === 'free') posts.forEach(x => { const xc = x + p.pw / 2; [.3, .72].forEach(f => { const z = zpb(xc) + (fTopAt(xc) - zpb(xc)) * f; add(xc - 8, xc + 8, z - 8, z + 8, 'post'); }); });
    return K;
  };
  const { blocks, tabs } = makeBlocks(strPoly, splits, p.joint, mod ? keepOut(false) : []);
  const { blocks: fBlocks, tabs: fTabs } = makeBlocks(fPoly, splits, p.joint, mod ? keepOut(true) : []);

  /* Folded position */
  const tr0 = treads[0], P0 = pwOf(tr0);
  const treadFoldY = P0[0] - (tr0.ztop - p.d - P0[1]);
  const wTot = p.W + (p.rail === 'free' ? p.pp : 0);
  const depthFold = Math.max(p.t, treadFoldY, p.W + d90[0] + (p.rail === 'free' ? p.pp : 0), p.rail === 'wall' ? yr1 : 0);
  const freeTop = Math.max(zMaxF, p.rail === 'free' ? zrt(xr1) : -1e9);
  const peakFold = freeTop + lift - p.H;

  /* Spring geometry */
  const sp1 = springAt(1), e2 = sp1.zm - sp1.za;
  /** Cylinder point inside the wall stringer (tm: else it needs a bracket on the wall). */
  const aIn = !tm || gdE <= gdMax + .5;
  /** Rod point minus cylinder point of spring 1. */
  const springVec = (th: number): Pt => {
    if (!tm) { const [dy, dz] = delta(th); return [ys1 - ys0 + dy, e2 + dz]; }
    const { A, B } = springPose(1, th); return [B[0] - A[0], B[1] - A[1]];
  };
  const Ls = (th: number) => Math.hypot(...springVec(th));
  const L0 = Ls(0), L90 = Ls(Math.PI / 2), stroke = L90 - L0;
  /* Catalogue spring (gS stroke, gR retracted length): rigid extension so that it is 10 mm short of bottoming out unfolded */
  const cat = gas && p.gS > 0 && p.gR > 0, ext = cat ? L0 - p.gR - 10 : 0, reserve = cat ? p.gR + Math.max(0, ext) + p.gS - L90 : 0;

  /* Masses and forces (virtual work, force at the outer stringer in the direction of travel) */
  const rho = p.rho * 1e-9;
  const mFree = (area(fPoly) * p.t + (p.rail === 'free' ? posts.length * p.pw * p.pp * Lp + area(railPoly!) * p.hw : 0)) * rho;
  const mTreads = treads.reduce((S_, tr) => S_ + (tr.x1 - tr.x0) * (lt + (ax ? 4 * E : 0)) * p.d, 0) * rho;
  const [hy, hz] = h, cy = p.t + 2 + lt / 2 - P0[0], cz = tr0.ztop - p.d / 2 - P0[1], R = Math.hypot(hy, hz) / 1000, prog = 1.3;
  /** dU/dθ of the moving weight, N·m per rad. */
  const dU = (th: number) => 9.81 * (mFree * (hy * Math.cos(th) - hz * Math.sin(th)) + mTreads * (cy * Math.cos(th) - cz * Math.sin(th))) / 1000;
  const dL = (th: number) => (Ls(th + 1e-4) - Ls(th - 1e-4)) / 2e-4 / 1000;
  const shape = (th: number) => 1 + (prog - 1) * (L90 - Ls(th)) / Math.max(1, L90 - L0);
  let P1 = 0;
  if (gas && stroke > 1) {
    let mr = Infinity;
    for (let k = 0; k <= 60; k++) { const th = k * D2R, dl = dL(th); if (dl > 1e-6) mr = Math.min(mr, dU(th) / (slots.length * shape(th) * dl)); }
    if (isFinite(mr)) P1 = Math.max(0, Math.floor(.9 * mr / 10) * 10);
  }
  const handNo = (th: number) => dU(th) / R;
  const handGas = (th: number) => (dU(th) - slots.length * P1 * shape(th) * dL(th)) / R;
  const freed = (wTot - depthFold) * (L - xMin) / 1e6;
  const ks = [...Array(91).keys()].map(k => k * D2R);
  const handMaxNo = Math.max(...ks.map(handNo));
  const handMaxGas = gas ? Math.max(...ks.map(th => Math.abs(handGas(th)))) : handMaxNo;

  /* Blank coordinates for the cut list: U along the stringer, V square to it */
  const uv = (q: Pt): Pt => [q[0] * ca + q[1] * sa, -q[0] * sa + q[1] * ca];
  const makeSU = (poly: Poly) => {
    const raw = poly.map(uv), umin = Math.min(...raw.map(r => r[0])), umax = Math.max(...raw.map(r => r[0])), vmin = Math.min(...raw.map(r => r[1]));
    const SU = (q: Pt): Pt => { const r = uv(q); return [r[0] - umin, r[1] - vmin]; }, pts = poly.map(SU);
    return { SU, Lb: umax - umin, Wd: Math.ceil(Math.max(...pts.map(q => q[1])) - .01), pts };
  };
  const SW = makeSU(strPoly), SF = makeSU(fPoly);
  const blen = (b: Block, S_: { SU: (q: Pt) => Pt }) => { const u = b.poly.map(S_.SU).map(q => q[0]); return Math.max(...u) - Math.min(...u); };
  const maxW = mod ? Math.max(...blocks.map(b => blen(b, SW))) : SW.Lb, maxF = mod ? Math.max(...fBlocks.map(b => blen(b, SF))) : SF.Lb;

  return {
    p, n, s, a, ta, al, ca, sa, faceB, zU, xU, boreT, t: p.t, W: p.W, d: p.d, saw, ax, mod, L, c, lt, Bv, znose, evE, topLine, zbot, D, hl, treads, E, lug,
    xE, zCap, xb, strPoly, fPoly, xMin, xMax, zMaxStr, zMaxF, topAt, botAt, fTopAt, fBotAt, splits, blocks, tabs, fBlocks, fTabs,
    pwOf, h, pfOf, delta, lift, shift, hingeZ, axleZ, gas, sw, slots, rail: p.rail, zrt, hv, zpt, zpb, posts, brackets, railPoly,
    Lp, postSpacing, postPoly, xr0, xr1, yr0, yr1, treadFoldY, wTot, depthFold, freeTop, peakFold, springAt, springPose, springVec, tm, aIn, gdMax, gdE, e2, ys0, ys1,
    Ls, cat, ext, reserve, L0, L90, stroke, mFree, mTreads, prog, dU, dL, shape, P1, handNo, handGas, freed, handMaxNo, handMaxGas,
    uv, SW, SF, SUw: SW.SU, SUf: SF.SU, Lb: SW.Lb, Wd: SW.Wd, WdF: SF.Wd, maxW, maxF, maxBlk: Math.max(maxW, maxF),
  };
}
export type Geom = ReturnType<typeof geom>;

/** Splice plates for butt joints: wall stringer inside below the hinges, outer stringer outside. */
export function platesFor(g: Geom, free: boolean) {
  const p = g.p, P = free ? g.fPoly : g.strPoly;
  return (free ? g.fTabs : g.tabs).map(tb => {
    const x0 = tb.x - tb.pl / 2, x1 = tb.x + tb.pl / 2;
    let lo = -Infinity, hi = Infinity;
    for (let k = 0; k <= 10; k++) { const [a, b] = spanAt(P, x0 + (x1 - x0) * k / 10); lo = Math.max(lo, a); hi = Math.min(hi, b); }
    const tr = g.treads[Math.max(0, Math.round((tb.x + p.f / 2) / g.a) - 1)], clr = g.ax ? 2 * g.E + 10 : p.bl + 10;
    const z0 = lo + 15, z1 = free ? hi - 15 : Math.min(hi - (g.saw ? clr : 10), tr.ztop - p.d - 10, g.saw ? Infinity : tr.ztop - p.bl - 10);
    return { x0, x1, z0, z1, ok: z1 - z0 >= 40 };
  });
}

/** Tenon with a round end around pivot P (y = across, z = up). */
export function tenonPts(yIn: number, P: Pt, r: number, side: number): Poly {
  const o: Poly = [];
  if (side < 0) { o.push([yIn, P[1] - r], [yIn, P[1] + r]); for (let k = 0; k <= 12; k++) { const a = Math.PI / 2 + Math.PI * k / 12; o.push([P[0] + r * Math.cos(a), P[1] + r * Math.sin(a)]); } }
  else { o.push([yIn, P[1] + r], [yIn, P[1] - r]); for (let k = 0; k <= 12; k++) { const a = -Math.PI / 2 + Math.PI * k / 12; o.push([P[0] + r * Math.cos(a), P[1] + r * Math.sin(a)]); } }
  return o;
}
