/* SVG drawings: side view, animated cross-section, folded elevation, lifting force chart. */
import { D2R, rect, centroid, tenonPts, type Geom, type Poly, type Pt, type Block } from './geometry';
import { S, $, L, mm, d1 } from './app';

const NS = 'http://www.w3.org/2000/svg';
export function el(tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (parent) parent.appendChild(e);
  return e;
}

/** Drawing sheet in model coordinates (x right, z up). fs = base font size in model units. */
export function sheet(svg: SVGElement, minx: number, maxx: number, minz: number, maxz: number, fs: number) {
  svg.textContent = ''; svg.setAttribute('viewBox', `0 0 ${(maxx - minx).toFixed(1)} ${(maxz - minz).toFixed(1)}`);
  const X = (x: number) => x - minx, Y = (z: number) => maxz - z, pts = (a: Poly) => a.map(q => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ');
  const K = {
    fs,
    hatch(id: string) {
      const d = el('defs', {}, svg);
      const pt = el('pattern', { id, patternUnits: 'userSpaceOnUse', width: fs * .7, height: fs * .7, patternTransform: 'rotate(45)' }, d);
      el('line', { x1: 0, y1: 0, x2: 0, y2: fs * .7, class: 'hl' }, pt); return `url(#${id})`;
    },
    poly(a: Poly, cls?: string, attrs?: Record<string, string>) { return el('polygon', Object.assign({ points: pts(a), class: cls || '' }, attrs || {}), svg); },
    pline(a: Poly, cls?: string) { return el('polyline', { points: pts(a), class: cls || '' }, svg); },
    line(a: Pt, b: Pt, cls?: string) { return el('line', { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), class: cls || '' }, svg); },
    circle(c: Pt, r: number, cls?: string) { return el('circle', { cx: X(c[0]), cy: Y(c[1]), r, class: cls || '' }, svg); },
    text(q: Pt, str: string, o: { k?: number; cls?: string; anchor?: string; rot?: number } = {}) {
      const t = el('text', { x: X(q[0]), y: Y(q[1]), 'font-size': fs * (o.k || 1), class: 'lbl ' + (o.cls || ''), 'text-anchor': o.anchor || 'middle', 'dominant-baseline': 'middle' }, svg);
      if (o.rot) t.setAttribute('transform', `rotate(${o.rot} ${X(q[0])} ${Y(q[1])})`); t.textContent = str; return t;
    },
    dim(p1: Pt, p2: Pt, off: number, label: string) {
      const A = [X(p1[0]), Y(p1[1])], B = [X(p2[0]), Y(p2[1])]; let dx = B[0] - A[0], dy = B[1] - A[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const nx = dy, ny = -dx, sg = off >= 0 ? 1 : -1, gg = el('g', { class: 'dim' }, svg), Ln = (x1: number, y1: number, x2: number, y2: number) => el('line', { x1, y1, x2, y2 }, gg);
      const A2 = [A[0] + nx * off, A[1] + ny * off], B2 = [B[0] + nx * off, B[1] + ny * off];
      if (Math.abs(off) > fs * .3) { const e0 = fs * .2 * sg, e1 = fs * .35 * sg; Ln(A[0] + nx * e0, A[1] + ny * e0, A2[0] + nx * e1, A2[1] + ny * e1); Ln(B[0] + nx * e0, B[1] + ny * e0, B2[0] + nx * e1, B2[1] + ny * e1); }
      Ln(A2[0], A2[1], B2[0], B2[1]); const tk = fs * .3, tx = (dx - nx) * tk, ty = (dy - ny) * tk;
      Ln(A2[0] - tx, A2[1] - ty, A2[0] + tx, A2[1] + ty); Ln(B2[0] - tx, B2[1] - ty, B2[0] + tx, B2[1] + ty);
      let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90.01) ang -= 180; if (ang < -90.01) ang += 180;
      const mx = (A2[0] + B2[0]) / 2 + nx * sg * fs * .62, my = (A2[1] + B2[1]) / 2 + ny * sg * fs * .62;
      const t = el('text', { x: mx, y: my, 'font-size': fs * .88, 'text-anchor': 'middle', 'dominant-baseline': 'middle', transform: `rotate(${ang.toFixed(2)} ${mx} ${my})` }, gg); t.textContent = label;
    },
    arc(c: Pt, r: number, a0: number, a1: number, label: string) {
      const P: Poly = []; for (let k = 0; k <= 24; k++) { const a = (a0 + (a1 - a0) * k / 24) * D2R; P.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
      el('polyline', { points: pts(P), class: 'dimarc' }, svg); const am = (a0 + a1) / 2 * D2R;
      const t = el('text', { x: X(c[0] + (r + fs * 1.6) * Math.cos(am)), y: Y(c[1] + (r + fs * 1.6) * Math.sin(am)), 'font-size': fs * .88, class: 'dimt', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, svg); t.textContent = label;
    },
    /** Cut angles to the long edge (blank edge V = 0 or V = Wd), drawn on the waste side. */
    cutAngles(P: Poly, Wd: number) {
      const onL = (q: Pt) => Math.abs(q[1]) < .5 || Math.abs(q[1] - Wd) < .5, isLong = (a: Pt, b: Pt) => onL(a) && onL(b) && Math.abs(a[1] - b[1]) < .5;
      P.forEach((q, k) => {
        if (!onL(q)) return;
        [P[(k + P.length - 1) % P.length], P[(k + 1) % P.length]].forEach(o => {
          if (isLong(q, o)) return;
          let cx = o[0] - q[0], cy = o[1] - q[1]; const l = Math.hypot(cx, cy); if (l < 1) return; cx /= l; cy /= l;
          const ang = Math.acos(Math.min(1, Math.abs(cx))) * 180 / Math.PI; if (ang < 1 || ang > 89.5) return;
          const e = cx >= 0 ? 0 : 180; let a1 = Math.atan2(cy, cx) * 180 / Math.PI; if (e === 180 && a1 < 0) a1 += 360;
          K.arc(q, fs * 2.2, e, a1, `${d1(ang)}°`);
        });
      });
    },
  };
  return K;
}
export type Sheet = ReturnType<typeof sheet>;

export const LBL = (i: number) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; return i < 26 ? A[i] : A[Math.floor(i / 26) - 1] + A[i % 26]; };
function blockLabels(K: Sheet, g: Geom, blocks: { poly: Poly }[], pre: string, shift: number) {
  if (!g.mod) return;
  blocks.forEach((b, i) => { const c = centroid(b.poly); K.text([c[0], c[1] + (shift || 0)], `${pre}${i + 1}`, { k: .75, cls: 'blklbl' }); });
}

/* ---------- Side view ---------- */
/** Floor, slab and the stair in side view (shared by the full view and the end details). */
function drawSide(K: Sheet, g: Geom, minx: number, maxx: number, H: string) {
  const p = g.p, fs = K.fs;
  K.poly(rect(minx, maxx, -110, 0), 'cut', { fill: H }); K.line([minx, 0], [maxx, 0], 'edge');
  K.poly(rect(g.L, maxx, p.H - p.slab, p.H), 'cut', { fill: H }); K.pline([[maxx, p.H - p.slab], [g.L, p.H - p.slab], [g.L, p.H], [maxx, p.H]], 'edge');
  if (p.rail === 'wall') { K.poly(g.railPoly!, 'rail'); g.brackets.forEach(x => K.poly(rect(x - 12, x + 12, g.zpt(x) - 58, g.zpt(x)), 'bracket')); }
  if (g.saw || g.xU > g.L + .5) g.blocks.forEach(b => K.poly(b.poly, 'stringer')); // straight: hidden behind the outer one, except under the slab
  g.treads.forEach(tr => K.poly(rect(tr.x0, tr.x1, tr.ztop - p.d, tr.ztop), 'tread'));
  g.fBlocks.forEach(b => K.poly(b.poly, 'stringer'));
  if (g.ax) g.treads.forEach(tr => { [false, true].forEach(fr => { const z = g.axleZ(tr, fr); K.line([tr.x0, z], [tr.x1o, z], 'axle'); }); });
  if (g.mod) { blockLabels(K, g, g.fBlocks, 'F', 0); if (g.saw) blockLabels(K, g, g.blocks, 'W', 0); }
  if (p.rail === 'free') { g.posts.forEach(x => K.poly(g.postPoly(x), 'post')); K.poly(g.railPoly!, 'rail'); }
  if (g.gas) g.slots.forEach(i => { const sp = g.springAt(i); K.line([sp.xs, sp.za], [sp.xs, sp.zm], 'gasline'); K.text([sp.xs, sp.za - fs * .8], L('GF', 'GS'), { k: .7, cls: 'muted' }); });
  K.line([-g.a, 0], [g.L, g.znose(g.L)], 'axis');
  if (g.n <= 22) g.treads.forEach(tr => K.text([(tr.x0 + tr.x1) / 2, tr.ztop + fs * .75], String(tr.i), { k: .7, cls: 'num' }));
}
export function renderSide(g: Geom) {
  const p = g.p, top = Math.max(p.H, g.zMaxStr, g.zMaxF, g.railPoly ? g.zrt(g.xr1) : 0) + 220;
  const minx = Math.min(-g.a, g.xMin) - 350, maxx = Math.max(g.xMax, g.L) + 950, minz = -430, maxz = top, fs = (maxx - minx) * .0175;
  const svg = $('side-v') as unknown as SVGElement, K = sheet(svg, minx, maxx, minz, maxz, fs), H = K.hatch('hs');
  svg.setAttribute('aria-label', L('Seitenansicht mit Bemaßung', 'Side view with dimensions'));
  drawSide(K, g, minx, maxx, H);
  K.dim([0, 0], [g.L, 0], -(110 + fs * 1.7), `${L('Lauflänge', 'Run')} ${mm(g.L)} = ${g.n - 1} × ${d1(g.a)}`);
  K.dim([g.L + 520, 0], [g.L + 520, p.H], 0.001, `${g.n} × ${d1(g.s)} = ${mm(p.H)}`);
  K.dim([0, 0], [0, g.s], fs * 1.6, `s ${d1(g.s)}`);
  if (g.n >= 3 && !g.saw) K.dim([g.a, 2 * g.s], [2 * g.a, 2 * g.s], fs * 1.3, `a ${d1(g.a)}`);
  K.arc([-g.a, 0], g.a * 1.25, 0, g.al / D2R, `${d1(g.al / D2R)}°`);
  if (g.railPoly) { const xc = p.rail === 'free' ? g.posts[0] + p.pw / 2 : g.brackets[0]; K.dim([xc, g.znose(xc)], [xc, g.zrt(xc)], fs * 1.5, mm(p.Hh)); }
  if (p.endT === 'rest') { K.dim([g.L, p.H], [g.xE, p.H], -fs * 1.1, mm(p.oT)); const zm = Math.max(g.zMaxStr, g.zMaxF); if (zm > p.H + 5) K.dim([g.xMax, p.H], [g.xMax, zm], -fs * 1.2, mm(zm - p.H)); }
  if (g.xMin < -.5) K.dim([g.xMin, g.topLine(g.xMin)], [0, g.topLine(g.xMin)], fs * 1.2, mm(-g.xMin));
  K.text([minx + fs * 1.6, fs * .9], '±0', { k: .85, cls: 'muted', anchor: 'start' });
  K.text([maxx - fs * .6, p.H + fs * .9], `+${mm(p.H)}`, { k: .85, cls: 'muted', anchor: 'end' });
}

/* ---------- End details: the first and last two steps, enlarged ---------- */
export function renderDetails(g: Geom) {
  const p = g.p, edgeH = (P: Poly) => { const x = Math.min(...P.map(q => q[0])); return { x, h: Math.max(...P.filter(q => q[0] < x + .5).map(q => q[1])) }; };
  // both details at the same scale: same width
  const x1b = 2 * g.a + 120, xF = Math.min(g.xMin, 0), t1 = Math.max(g.xMax, g.L + 250) + 220, Wd = Math.max(x1b - xF + 260, t1 - g.L + 2 * g.a + 80), fs = Wd * .028;
  const view = (id: string, minx: number, maxx: number, minz: number, maxz: number, title: string) => {
    const svg = $(id) as unknown as SVGElement, K = sheet(svg, minx, maxx, minz, maxz, fs);
    svg.setAttribute('aria-label', title); drawSide(K, g, minx, maxx, K.hatch(id + 'h'));
    K.text([minx + fs * .6, maxz - fs * 1.1], title, { k: 1.05, anchor: 'start' });
    return K;
  };
  /* bottom */
  const x1 = xF - 260 + Wd, z1 = x1b * g.ta + Math.max(g.Bv, g.s + g.evE) + 160;
  let K = view('det-b', xF - 260, x1, -110 - fs * 4.6, z1, L('Antritt', 'Bottom'));
  K.dim([0, 0], [0, g.s], -fs * 1.3, `s ${d1(g.s)}`);
  K.dim([g.a, 2 * g.s], [2 * g.a, 2 * g.s], fs * 1.2, `a ${d1(g.a)}`);
  const fw = edgeH(g.strPoly), ff = edgeH(g.fPoly);
  const two = g.saw && fw.h > .5 && Math.abs(fw.h - ff.h) > .5; // cut-out: different face heights, W = wall, F = outer stringer
  if (ff.h > .5) K.dim([ff.x, 0], [ff.x, ff.h], fs * 1.4, two ? `F ${mm(ff.h)}` : mm(ff.h));
  if (two) K.dim([fw.x, 0], [fw.x, fw.h], fs * 2.9, `W ${mm(fw.h)}`);
  if (xF < -.5) K.dim([xF, 0], [0, 0], -(110 + fs * 1.4), mm(-xF));
  if (g.xb > fw.x + 1 && g.xb < x1) { K.dim([fw.x, 0], [g.xb, 0], -(110 + fs * 3.2), `${L('Bodenschnitt', 'floor cut')} ${mm(g.xb - fw.x)}`); K.arc([g.xb, 0], g.a * .55, 0, g.al / D2R, `${d1(g.al / D2R)}°`); }
  const Q: Pt = g.saw ? [g.a, g.s] : [Math.max(g.xb, 0) + g.a * .6, g.zbot(Math.max(g.xb, 0) + g.a * .6)];
  K.dim(Q, [Q[0] - p.B * g.sa, Q[1] + p.B * g.ca], 0.001, `B ${mm(p.B)}`);
  K.text([xF - 260 + fs * .6, fs * .7], '±0', { k: .85, cls: 'muted', anchor: 'start' });
  /* top */
  const t0 = t1 - Wd, zb = g.zbot(t0) - 140;
  const zt = Math.max(p.H + 160, ...[...g.strPoly, ...g.fPoly].filter(q => q[0] > t0).map(q => q[1] + 140));
  K = view('det-t', t0, t1, zb, zt, L('Austritt', 'Top'));
  K.dim([g.L, p.H - g.s], [g.L, p.H], fs * 1.3, `s ${d1(g.s)}`);
  if (p.slab > 0) K.dim([t1 - fs * .4, p.H - p.slab], [t1 - fs * .4, p.H], fs * 1.2, mm(p.slab));
  if (g.xU > g.L + .5) K.dim([g.L, g.zU], [g.xU, g.zU], fs * 1.1, mm(g.xU - g.L));
  if (p.endT === 'rest') {
    K.dim([g.L, p.H], [g.xE, p.H], -fs * 1.1, mm(p.oT));
    const zm = Math.max(...g.fPoly.map(q => q[1])), xm = Math.max(...g.fPoly.map(q => q[0]));
    if (zm > p.H + 5) K.dim([xm, p.H], [xm, zm], -fs * 1.3, mm(zm - p.H));
    if (p.cutT === 'heel' && p.hE > 0 && Math.abs(p.H + p.hE - zm) > 5) K.dim([g.xE, p.H], [g.xE, p.H + p.hE], fs * 1.1, mm(p.hE));
  }
  K.text([t1 - fs * .6, p.H + fs * .9], `+${mm(p.H)}`, { k: .85, cls: 'muted', anchor: 'end' });
}

/* ---------- Cross-section (follows the fold angle) ---------- */
export function renderSection(g: Geom) {
  const p = g.p, th = S.theta * D2R;
  const i = Math.max(1, Math.min(g.n - 1, Math.round((g.n - 1) / 2))), tr = g.treads[i - 1], xm = (tr.x0 + tr.x1) / 2, zi = tr.ztop;
  $('sec-cap').textContent = L(`bei Stufe ${i}`, `at tread ${i}`);
  const svg = $('sec') as unknown as SVGElement;
  svg.setAttribute('aria-label', L('Querschnitt mit Klappbewegung', 'Cross-section with folding motion'));
  const sg = p.mirror ? 1 : -1, T = (y: number, z: number): Pt => [sg * y, z];
  const wb = g.botAt(xm), wt = g.topAt(xm), fb = g.fBotAt(xm), ft = g.fTopAt(xm), cs = Math.cos(th), sn = Math.sin(th), Pw = g.pwOf(tr), [hy, hz] = g.h, E = g.E;
  const yMin = -200, yMax = g.wTot + 80, zMin = Math.min(wb, fb) - 200, zMax = Math.max(ft, p.rail === 'free' ? g.zrt(xm) : ft) + g.lift + 230;
  const minx = Math.min(sg * yMin, sg * yMax), maxx = Math.max(sg * yMin, sg * yMax), fs = Math.max(maxx - minx, (zMax - zMin) * .62) * .034;
  const K = sheet(svg, minx, maxx, zMin, Math.max(zMax, p.rail === 'wall' ? g.zrt(xm) + 200 : 0), fs), H = K.hatch('hc');
  const zTopSheet = Math.max(zMax, p.rail === 'wall' ? g.zrt(xm) + 200 : 0);
  K.poly([T(yMin, zMin), T(0, zMin), T(0, zTopSheet), T(yMin, zTopSheet)], 'cut', { fill: H }); K.line(T(0, zMin), T(0, zTopSheet), 'edge');
  K.text(T(-100, zTopSheet - fs * 2), L('Wand', 'Wall'), { k: .9 });
  K.poly([T(0, wb), T(p.t, wb), T(p.t, wt), T(0, wt)], 'stringer');
  if (g.ax) K.poly([T(0, wt), T(p.t, wt), T(p.t, wt + 2 * E), T(0, wt + 2 * E)], 'behind');
  const lab = (y: number, z: number, s: string) => K.text(T(y, z), s, { k: .82 });
  if (p.rail === 'wall') {
    K.poly([T(g.yr0, g.zpt(xm)), T(g.yr1, g.zpt(xm)), T(g.yr1, g.zrt(xm)), T(g.yr0, g.zrt(xm))], 'rail');
    const ym = (g.yr0 + g.yr1) / 2;
    K.poly([T(0, g.zpt(xm) - 58), T(ym + 6, g.zpt(xm) - 58), T(ym + 6, g.zpt(xm)), T(ym - 6, g.zpt(xm)), T(ym - 6, g.zpt(xm) - 40), T(0, g.zpt(xm) - 40)], 'bracket');
    lab(ym, g.zrt(xm) + fs * 1.1, L('Handlauf', 'Handrail'));
  }
  const R = (y: number, z: number, c_: number, s_: number): Pt => { const yy = y - Pw[0], zz = z - Pw[1]; return [Pw[0] + yy * c_ - zz * s_, Pw[1] + yy * s_ + zz * c_]; };
  const parts = (c_: number, s_: number, cls?: string) => {
    const [dy, dz] = g.delta(Math.atan2(s_, c_)), sh = (y: number, z: number) => T(y + dy, z + dz), rt = (a: Poly) => a.map(([y, z]) => T(...R(y, z, c_, s_)));
    K.poly(rt(rect(p.t + 2, p.t + 2 + g.lt, zi - p.d, zi)), cls || 'tread');
    if (g.ax) { K.poly(rt(tenonPts(p.t + 2, Pw, E, -1)), cls || 'tread'); K.poly(rt(tenonPts(p.t + 2 + g.lt, g.pfOf(tr), E, 1)), cls || 'tread'); }
    K.poly([sh(p.W - p.t, fb), sh(p.W, fb), sh(p.W, ft), sh(p.W - p.t, ft)], cls || 'stringer');
    if (g.ax && !cls) K.poly([sh(p.W - p.t, fb - 2 * E), sh(p.W, fb - 2 * E), sh(p.W, fb), sh(p.W - p.t, fb)], 'behind');
    if (p.rail === 'free') {
      K.poly([sh(p.W, g.zpb(xm)), sh(p.W + p.pp, g.zpb(xm)), sh(p.W + p.pp, g.zpt(xm)), sh(p.W, g.zpt(xm))], cls || 'behind');
      K.poly([sh(g.yr0, g.zpt(xm)), sh(g.yr1, g.zpt(xm)), sh(g.yr1, g.zrt(xm)), sh(g.yr0, g.zrt(xm))], cls || 'rail');
    }
    return { dy, dz };
  };
  if (S.theta > 0.3) parts(1, 0, 'ghost');
  const arc: Poly = []; for (let k = 0; k <= 30; k++) { const a = k / 30 * Math.PI / 2; arc.push(T(Pw[0] + hy * Math.cos(a) - hz * Math.sin(a), Pw[1] + hy * Math.sin(a) + hz * Math.cos(a))); }
  K.pline(arc, 'path');
  const { dy, dz } = parts(cs, sn);
  if (g.gas && g.slots.length) {
    const j = g.slots.reduce((b, x) => Math.abs(x - i) < Math.abs(b - i) ? x : b, g.slots[0]), sp = g.springAt(j), sh = (i - j) * g.s;
    const A = T(g.ys0, sp.za + sh), B = T(g.ys1 + dy, sp.zm + sh + dz), ln = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, lb = Math.min(ln, Math.max(60, g.L0 - 90));
    const Bb: Pt = [A[0] + (B[0] - A[0]) * lb / ln, A[1] + (B[1] - A[1]) * lb / ln];
    K.line(A, Bb, 'gasbody'); K.line(Bb, B, 'gasrod'); K.circle(A, fs * .2, 'gaspt'); K.circle(B, fs * .2, 'gaspt');
    K.text([(A[0] + Bb[0]) / 2, (A[1] + Bb[1]) / 2 - fs * .9], L(`Gasdruckfeder (Stufe ${j})`, `Gas spring (tread ${j})`), { k: .7, cls: 'muted' });
  }
  const Pf: Pt = [Pw[0] + hy + dy, Pw[1] + hz + dz];
  if (g.ax) { K.circle(T(...Pw), Math.max(fs * .2, p.dA / 2), 'axlept'); K.circle(T(...Pf), Math.max(fs * .2, p.dA / 2), 'axlept'); }
  else { K.circle(T(...Pw), fs * .28, 'hingept'); K.circle(T(...Pf), fs * .28, 'hingept'); }
  lab(p.t / 2 + fs * .2, wb - fs * 1.2, L('Wandwange', 'Wall stringer'));
  lab(p.W - p.t / 2 + dy, (g.saw ? ft + fs * 1.2 : fb - fs * 1.2) + dz, L('Freiwange', 'Outer stringer'));
  if (p.rail === 'free') lab((g.yr0 + g.yr1) / 2 + dy, g.zrt(xm) + dz + fs * 1.1, L('Handlauf', 'Handrail'));
  if (S.theta < 35) lab(p.t + g.c / 2, zi + fs * .9, L('Stufe', 'Tread'));
  $('sec-note').textContent = g.saw
    ? L(`Gestrichelt: ausgeklappte Lage${g.ax ? ', Knaggen vor und hinter dem Schnitt' : ''}. Grün: Bahn des freien Drehpunkts. Wandseite dreht auf der Wandwange, Freiseite unter der Freiwange. Geklappt liegen Wangen und Stufen in einer Ebene, ${mm(p.t)} mm tief.`,
      `Dashed: unfolded position${g.ax ? ', lugs in front of and behind the section' : ''}. Green: path of the outer pivot. The wall side turns on top of the wall stringer, the outer side under the outer stringer. Folded, stringers and treads lie in one plane, ${mm(p.t)} mm deep.`)
    : L('Gestrichelt: ausgeklappte Lage. Grün: Bandachsen und Bahn der Freiwange.', 'Dashed: unfolded position. Green: hinge axes and path of the outer stringer.');
  const dimH = (y0: number, y1: number, z: number, off: number, txt: string) => { const a = T(y0, z), b = T(y1, z); a[0] < b[0] ? K.dim(a, b, off, txt) : K.dim(b, a, off, txt); };
  dimH(0, p.W, Math.min(wb, fb) - fs * .4, -fs * 2.6, `${L('Breite', 'Width')} ${mm(p.W)}`);
  dimH(0, g.depthFold, zTopSheet - fs * 1.4, 0.001, `${L('geklappt', 'folded')} ${mm(g.depthFold)}`);
}

/* ---------- Folded elevation (looking at the wall) ---------- */
export function renderFold(g: Geom) {
  const p = g.p, svg = $('fold-v') as unknown as SVGElement, dz = g.delta(Math.PI / 2)[1], E = g.E;
  const items: { poly: Poly; cls: string; lay: number }[] = []; let zTop = p.H;
  const add = (poly: Poly, cls: string, lay: number) => { items.push({ poly, cls, lay }); poly.forEach(q => { zTop = Math.max(zTop, q[1]); }); };
  g.blocks.forEach(b => add(b.poly, g.saw ? 'stringer-solid' : 'behind', 0));
  if (p.rail === 'wall') { add(g.railPoly!, 'rail', 1); g.brackets.forEach(x => add(rect(x - 12, x + 12, g.zpt(x) - 58, g.zpt(x)), 'bracket', 1)); }
  g.treads.forEach(tr => {
    const P = g.pwOf(tr), zz = (y: number) => P[1] + (y - P[0]);
    add(rect(tr.x0, tr.x1, zz(p.t + 2), zz(p.t + 2 + g.lt)), 'tread', 2);
    if (g.ax) { const xa = tr.x0 + g.lug + 3, xb = Math.min(tr.x1o - g.lug, tr.x1) - 3; add(rect(xa, xb, zz(p.t - 2 * E), zz(p.t + 2)), 'tread', 2); add(rect(xa, xb, zz(p.t + 2 + g.lt), zz(p.W - p.t + 2 * E)), 'tread', 2); }
  });
  g.fBlocks.forEach(b => add(b.poly.map(q => [q[0], q[1] + dz]), 'stringer-solid', 3));
  if (p.rail === 'free') { g.posts.forEach(x => add(g.postPoly(x).map(q => [q[0], q[1] + dz]), 'post', 4)); add(g.railPoly!.map(q => [q[0], q[1] + dz]), 'rail', 5); }
  const minx = Math.min(-g.a, g.xMin) - 350, maxx = Math.max(g.xMax, g.L) + 950, minz = -430, maxz = zTop + 260, fs = (maxx - minx) * .0175;
  const K = sheet(svg, minx, maxx, minz, maxz, fs), H = K.hatch('hf');
  svg.setAttribute('aria-label', L('Ansicht der geklappten Stiege', 'Elevation of the folded stair'));
  K.poly(rect(minx, maxx, -110, 0), 'cut', { fill: H }); K.line([minx, 0], [maxx, 0], 'edge');
  K.poly(rect(g.L, maxx, p.H - p.slab, p.H), 'cut', { fill: H }); K.pline([[maxx, p.H - p.slab], [g.L, p.H - p.slab], [g.L, p.H], [maxx, p.H]], 'edge');
  items.sort((a, b) => a.lay - b.lay).forEach(it => K.poly(it.poly, it.cls));
  if (g.ax) g.treads.forEach(tr => { const P = g.pwOf(tr); K.line([tr.x0, P[1]], [tr.x1o, P[1]], 'axle'); const Q = g.pfOf(tr); K.line([tr.x0, Q[1] + dz], [tr.x1o, Q[1] + dz], 'axle'); });
  if (g.mod) {
    const jl = (tabs: Geom['tabs'], z0: number) => tabs.forEach(tb => K.pline([[tb.x, tb.lo + z0], ...tb.pts.map((q): Pt => [q[0], q[1] + z0]), [tb.x, tb.hi + z0]], 'joint'));
    jl(g.fTabs, dz); blockLabels(K, g, g.fBlocks.map((b: Block) => ({ poly: b.poly.map((q): Pt => [q[0], q[1] + dz]) })), 'F', 0);
    if (g.saw) { jl(g.tabs, 0); blockLabels(K, g, g.blocks, 'W', 0); }
  }
  const xs = items.flatMap(it => it.poly.map(q => q[0])), x0 = Math.min(...xs), x1 = Math.max(...xs);
  K.dim([x0, 0], [x1, 0], -(110 + fs * 1.7), `${L('Länge gesamt', 'Overall length')} ${mm(x1 - x0)}`);
  K.dim([x1 + 300, 0], [x1 + 300, zTop], -0.001, `${L('Höhe geklappt', 'Folded height')} ${mm(zTop)}`);
  if (zTop > p.H + 5) K.dim([g.L + 80, p.H], [g.L + 80, zTop], fs * 1.2, `+${mm(zTop - p.H)}`);
  K.text([minx + fs * 1.6, fs * .9], '±0', { k: .85, cls: 'muted', anchor: 'start' });
  K.text([maxx - fs * .6, p.H + fs * .9], `+${mm(p.H)}`, { k: .85, cls: 'muted', anchor: 'end' });
  $('fold-cap').textContent = L(`Tiefe an der Wand ${mm(g.depthFold)} mm`, `Depth at the wall ${mm(g.depthFold)} mm`);
  const up = mm(Math.max(0, zTop - p.H));
  $('fold-note').textContent = g.saw
    ? L(`Blick auf die Wand, Stiege geklappt. Wandwange, Stufen und Freiwange liegen in einer Ebene wie aus einer Platte geschnitten, ${mm(p.t)} mm tief${p.rail === 'free' ? `, mit Pfosten ${mm(g.depthFold)} mm` : ''}. Die Freiwange liegt ${mm(g.lift)} mm höher als ausgeklappt. Über FFB oben ragt die Stiege ${up} mm in die Deckenöffnung.`,
      `Looking at the wall, stair folded. Wall stringer, treads and outer stringer lie in one plane as if cut from one sheet, ${mm(p.t)} mm deep${p.rail === 'free' ? `, ${mm(g.depthFold)} mm with posts` : ''}. The outer stringer sits ${mm(g.lift)} mm higher than unfolded. The stair rises ${up} mm above the upper floor into the opening.`)
    : L(`Blick auf die Wand, Stiege geklappt. Die Freiwange liegt ${mm(g.lift)} mm höher und ${mm(g.shift)} mm näher an der Wand, die Stufen stehen lotrecht dahinter. Über FFB oben ragt die Stiege ${up} mm in die Deckenöffnung.`,
      `Looking at the wall, stair folded. The outer stringer sits ${mm(g.lift)} mm higher and ${mm(g.shift)} mm closer to the wall, the treads stand plumb behind it. The stair rises ${up} mm above the upper floor into the opening.`);
}

/* ---------- Lifting force ---------- */
function niceStep(r: number) { const p = Math.pow(10, Math.floor(Math.log10(r))), f = r / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
export function renderForce(g: Geom) {
  const svg = $('force') as unknown as SVGElement; svg.textContent = ''; svg.setAttribute('aria-label', L('Hebekraft über dem Klappwinkel', 'Lifting force over the fold angle'));
  const Wv = 900, Hv = 250, ml = 66, mr = 20, mt = 34, mb = 34; svg.setAttribute('viewBox', `0 0 ${Wv} ${Hv}`);
  const ks = [...Array(91).keys()], no = ks.map(k => g.handNo(k * D2R)), gs = g.gas ? ks.map(k => g.handGas(k * D2R)) : null;
  let hi = Math.max(...no, ...(gs || [])), lo = Math.min(0, ...no, ...(gs || [0]));
  const st = niceStep(Math.max(1, (hi - lo) / 4)); hi = Math.ceil(hi / st) * st; lo = Math.floor(lo / st) * st; if (hi <= lo) hi = lo + st;
  const X = (k: number) => ml + (Wv - ml - mr) * k / 90, Y = (v: number) => mt + (Hv - mt - mb) * (hi - v) / (hi - lo);
  for (let v = lo; v <= hi + 1e-6; v += st) {
    el('line', { x1: ml, x2: Wv - mr, y1: Y(v), y2: Y(v), class: Math.abs(v) < 1e-6 ? 'zero' : 'grid' }, svg);
    const t = el('text', { x: ml - 8, y: Y(v), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, svg); t.textContent = `${mm(v)} N`;
  }
  for (let k = 0; k <= 90; k += 15) { const t = el('text', { x: X(k), y: Hv - mb + 20, 'text-anchor': 'middle' }, svg); t.textContent = k + '°'; }
  const path = (arr: number[]) => arr.map((v, k) => (k ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  el('path', { d: path(no), class: g.gas ? 'no' : 'gs' }, svg); if (gs) el('path', { d: path(gs), class: 'gs' }, svg);
  const th = S.theta; el('line', { x1: X(th), x2: X(th), y1: mt, y2: Hv - mb, class: 'cur' }, svg);
  el('circle', { cx: X(th), cy: Y(g.handNo(th * D2R)), r: 4.5, class: g.gas ? 'dno' : 'dgs' }, svg);
  if (gs) el('circle', { cx: X(th), cy: Y(g.handGas(th * D2R)), r: 4.5, class: 'dgs' }, svg);
  const lg = (x: number, cls: string, txt: string) => { el('line', { x1: x, x2: x + 26, y1: 14, y2: 14, class: cls }, svg); const t = el('text', { x: x + 32, y: 14, 'dominant-baseline': 'middle' }, svg); t.textContent = txt; };
  lg(ml, g.gas ? 'no' : 'gs', L('ohne Hebehilfe', 'without lift assist'));
  if (gs) lg(ml + 210, 'gs', L(`mit ${g.slots.length} Gasdruckfedern à ${mm(g.P1)} N`, `with ${g.slots.length} gas springs of ${mm(g.P1)} N`));
  $('force-cap').textContent = L(`bei ${Math.round(th)}°: ${mm(g.gas ? g.handGas(th * D2R) : g.handNo(th * D2R))} N`, `at ${Math.round(th)}°: ${mm(g.gas ? g.handGas(th * D2R) : g.handNo(th * D2R))} N`);
  $('force-note').textContent = L(`Kraft an der Freiwange in Bewegungsrichtung, über dem Klappwinkel. Bewegtes Gewicht: Freiwange${g.p.rail === 'free' ? ' mit Pfosten und Handlauf' : ''} ${mm(g.mFree)} kg, Stufen ${mm(g.mTreads)} kg (Holzdichte ${mm(g.p.rho)} kg/m³). Negative Werte: die Stiege drückt von selbst nach oben.`,
    `Force at the outer stringer in the direction of travel, over the fold angle. Moving weight: outer stringer${g.p.rail === 'free' ? ' with posts and handrail' : ''} ${mm(g.mFree)} kg, treads ${mm(g.mTreads)} kg (timber density ${mm(g.p.rho)} kg/m³). Negative values: the stair pushes itself upward.`);
}
