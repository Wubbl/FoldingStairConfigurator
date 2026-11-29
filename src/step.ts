/* STEP export (ISO 10303-21, AP214): one component per part, each a solid with planar faces, in mm.
   Opens as an assembly of solid bodies in Fusion 360, FreeCAD, Onshape, SolidWorks etc. */
import type { Geom, Poly } from './geometry';
import { stairParts, poser, at, type V3 } from './parts';

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Drop repeated and collinear vertices (they would give zero-length edges or coplanar side faces). */
function clean(P: Poly): Poly {
  let Q = P.slice(), changed = true;
  while (changed && Q.length > 3) {
    changed = false;
    for (let i = 0; i < Q.length && Q.length > 3; i++) {
      const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6 || Math.abs(cr) < 1e-9 * (1 + Math.hypot(c[0] - a[0], c[1] - a[1]) ** 2)) { Q.splice(i, 1); changed = true; i--; }
    }
  }
  return Q;
}

/** Strings: ASCII only, apostrophes doubled, other characters as \X2\hhhh\X0\. */
const str = (s: string) => "'" + [...s].map(c => c === "'" ? "''" : c === '\\' ? '\\\\' : c.charCodeAt(0) < 128 ? c : `\\X2\\${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}\\X0\\`).join('') + "'";
const num = (v: number) => { const s = (Math.abs(v) < 5e-10 ? 0 : v).toFixed(9).replace(/0+$/, ''); return s === '-0.' ? '0.' : s; };

export function toStep(g: Geom, thDeg: number, title: string, file: string, stamp = new Date().toISOString().slice(0, 19)): string {
  const D: string[] = [], add = (e: string) => { D.push(`#${D.length + 1}=${e};`); return `#${D.length}`; };
  const pt = (q: V3) => add(`CARTESIAN_POINT('',(${q.map(num).join(',')}))`), dir = (q: V3) => add(`DIRECTION('',(${q.map(num).join(',')}))`);
  const axis = (o: V3 = [0, 0, 0], z: V3 = [0, 0, 1], x: V3 = [1, 0, 0]) => add(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`);

  const app = add(`APPLICATION_CONTEXT('automotive design')`);
  add(`APPLICATION_PROTOCOL_DEFINITION('draft international standard','automotive_design',1998,${app})`);
  const pc = add(`PRODUCT_CONTEXT('',${app},'mechanical')`), pdc = add(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`);
  const mmU = add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`), rad = add(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`);
  const sr = add(`(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())`);
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04),${mmU},'distance_accuracy_value','confusion accuracy')`);
  const ctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${mmU},${rad},${sr}))REPRESENTATION_CONTEXT('',''))`);
  const product = (name: string) => {
    const pr = add(`PRODUCT(${str(name)},${str(name)},'',(${pc}))`), pdf = add(`PRODUCT_DEFINITION_FORMATION('','',${pr})`);
    const pd = add(`PRODUCT_DEFINITION('design','',${pdf},${pdc})`), pds = add(`PRODUCT_DEFINITION_SHAPE('','',${pd})`);
    return { pr, pd, pds };
  };
  const root = product(title), rootAx = axis(), rootSR = add(`SHAPE_REPRESENTATION(${str(title)},(${rootAx}),${ctx})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(${root.pds},${rootSR})`);
  const prods = [root.pr], pose = poser(g, thDeg);

  stairParts(g).forEach((part, k) => {
    const poly = clean(part.poly), n = poly.length;
    if (n < 3 || part.a1 - part.a0 < 1e-6) return;
    const V = [...poly.map(q => pose(part.move, at(part, q, part.a0))), ...poly.map(q => pose(part.move, at(part, q, part.a1)))];
    let F: number[][] = [[...Array(n).keys()].reverse(), [...Array(n).keys()].map(i => n + i)];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push([i, j, n + j, n + i]); }
    const vol = F.reduce((s, f) => { let a = 0; for (let i = 1; i + 1 < f.length; i++) a += dot(V[f[0]], cross(V[f[i]], V[f[i + 1]])); return s + a; }, 0);
    if (vol < 0) F = F.map(f => f.slice().reverse()); // outward normals whatever the orientation of poly, axis and mirror
    const VP = V.map(q => add(`VERTEX_POINT('',${pt(q)})`)), E = new Map<string, { id: string; a: number }>();
    const edge = (a: number, b: number) => {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`; let e = E.get(key);
      if (!e) { const d = sub(V[b], V[a]), l = Math.hypot(...d); e = { id: add(`EDGE_CURVE('',${VP[a]},${VP[b]},${add(`LINE('',${pt(V[a])},${add(`VECTOR('',${dir(unit(d))},${num(l)})`)})`)},.T.)`), a }; E.set(key, e); }
      return add(`ORIENTED_EDGE('',*,*,${e.id},${e.a === a ? '.T.' : '.F.'})`);
    };
    const faces = F.map(f => {
      const nrm: V3 = [0, 0, 0];
      f.forEach((vi, i) => { const a = V[vi], b = V[f[(i + 1) % f.length]]; nrm[0] += (a[1] - b[1]) * (a[2] + b[2]); nrm[1] += (a[2] - b[2]) * (a[0] + b[0]); nrm[2] += (a[0] - b[0]) * (a[1] + b[1]); }); // Newell
      const loop = add(`EDGE_LOOP('',(${f.map((vi, i) => edge(vi, f[(i + 1) % f.length])).join(',')}))`), bound = add(`FACE_OUTER_BOUND('',${loop},.T.)`);
      const z = unit(nrm), x0 = sub(V[f[1]], V[f[0]]), xd = unit(sub(x0, z.map(c => c * dot(x0, z)) as V3));
      return add(`ADVANCED_FACE('',(${bound}),${add(`PLANE('',${axis(V[f[0]], z, xd)})`)},.T.)`);
    });
    const brep = add(`MANIFOLD_SOLID_BREP(${str(part.name)},${add(`CLOSED_SHELL('',(${faces.join(',')}))`)})`);
    const c = product(part.name), sRep = add(`ADVANCED_BREP_SHAPE_REPRESENTATION(${str(part.name)},(${axis()},${brep}),${ctx})`);
    add(`SHAPE_DEFINITION_REPRESENTATION(${c.pds},${sRep})`);
    const nauo = add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${k + 1}',${str(part.name)},'',${root.pd},${c.pd},$)`);
    const idt = add(`ITEM_DEFINED_TRANSFORMATION('','',${rootAx},${axis()})`);
    const rel = add(`(REPRESENTATION_RELATIONSHIP('','',${sRep},${rootSR})REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(${idt})SHAPE_REPRESENTATION_RELATIONSHIP())`);
    add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(${rel},${add(`PRODUCT_DEFINITION_SHAPE('','',${nauo})`)})`);
    prods.push(c.pr);
  });
  add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${prods.join(',')}))`);
  return ['ISO-10303-21;', 'HEADER;', `FILE_DESCRIPTION((${str(title)}),'2;1');`,
    `FILE_NAME(${str(file)},'${stamp}',(''),(''),'Klappstiegen-Planer','Klappstiegen-Planer','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", 'ENDSEC;', 'DATA;', ...D, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}
