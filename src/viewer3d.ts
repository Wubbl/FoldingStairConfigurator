/* three.js model of the stair with orbit controls (rotate / pan / zoom) and room dimensions. */
import {
  AmbientLight, BufferGeometry, Color, ColorManagement, CylinderGeometry, DirectionalLight, DoubleSide, EdgesGeometry, ExtrudeGeometry,
  Group, Line, LineBasicMaterial, LineDashedMaterial, LineSegments, LinearSRGBColorSpace, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  Object3D, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Shape, Vector2, Vector3, WebGLRenderer, type Material,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { D2R, rect, platesFor, type Geom, type Poly } from './geometry';
import { L, mm } from './app';

// Same flat shading math as the old canvas renderer: colours and light act in sRGB directly.
ColorManagement.enabled = false;

type V3 = [number, number, number];
const KEYS = ['wood', 'wood-dark', 'rail', 'wall', 'floor', 'slab', 'accent', 'line', 'steel', 'rod', 'dim'] as const;
type Key = typeof KEYS[number];
const lambert = () => new MeshLambertMaterial({ color: 0x888888 });
const M = {
  str: lambert(), tread: lambert(), post: lambert(), rail: lambert(), slab: lambert(), steel: lambert(), rod: lambert(),
  floor: new MeshBasicMaterial({ color: 0xdddddd }), wall: new MeshBasicMaterial({ color: 0xcccccc, side: DoubleSide }),
  footprint: new MeshBasicMaterial({ color: 0x1d6b5b, transparent: true, opacity: 0, depthWrite: false }),
  grid: new LineBasicMaterial({ color: 0xcccccc, transparent: true, opacity: .9 }),
  joint: new LineBasicMaterial({ color: 0x1d6b5b }),
  dim: new LineBasicMaterial({ color: 0x1d6b5b }),
  dimExt: new LineDashedMaterial({ color: 0x1d6b5b, dashSize: 30, gapSize: 30 }),
};
type Solid = 'str' | 'tread' | 'post' | 'rail' | 'slab' | 'steel' | 'rod';
const EDGE: Record<Solid, LineBasicMaterial> = Object.fromEntries(Object.keys(M).slice(0, 7).map(k => [k, new LineBasicMaterial({ color: 0x555555 })])) as Record<Solid, LineBasicMaterial>;
const SRC: Record<Solid | 'floor' | 'wall' | 'footprint' | 'grid' | 'joint' | 'dim' | 'dimExt', Key> = {
  str: 'wood-dark', tread: 'wood', post: 'wood-dark', rail: 'rail', slab: 'slab', steel: 'steel', rod: 'rod',
  floor: 'floor', wall: 'wall', footprint: 'accent', grid: 'line', joint: 'accent', dim: 'dim', dimExt: 'dim',
};
/** Read the CSS colour tokens (light/dark theme) into the materials. */
export function applyColors(read: (k: Key) => string) {
  for (const k in SRC) {
    const c = new Color(read(SRC[k as keyof typeof SRC]).trim() || '#888');
    (M[k as keyof typeof M] as Material & { color: Color }).color.copy(c);
    if (k in EDGE) EDGE[k as Solid].color.copy(c).multiplyScalar(.62);
  }
}

/** Prism from an xz polygon between y0 and y1. */
function prism(poly: Poly, y0: number, y1: number, mat: Solid): Object3D {
  const geo = new ExtrudeGeometry(new Shape(poly.map(([x, z]) => new Vector2(x, z))), { depth: y1 - y0, bevelEnabled: false });
  geo.rotateX(Math.PI / 2).translate(0, y1, 0); // shape (x, z, depth) → world (x, y1 − depth, z)
  const mesh = new Mesh(geo, M[mat]);
  mesh.add(new LineSegments(new EdgesGeometry(geo, 25), EDGE[mat]));
  return mesh;
}
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Solid) => prism(rect(x0, x1, z0, z1), y0, y1, mat);
const ROD = new CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2); // unit rod along +z, centred
const UP = new Vector3(0, 0, 1);
function rod(r: number, mat: Solid) { const m = new Mesh(ROD, M[mat]); m.scale.set(r, r, 1); return m; }
function placeRod(m: Mesh, a: V3, b: V3) {
  const A = new Vector3(...a), B = new Vector3(...b), d = B.clone().sub(A), l = d.length() || 1;
  m.position.copy(A).addScaledVector(d, .5);
  m.quaternion.copy(new Quaternion().setFromUnitVectors(UP, d.divideScalar(l)));
  m.scale.z = l;
}
const polyline = (pts: V3[], mat: LineBasicMaterial) => new Line(new BufferGeometry().setFromPoints(pts.map(q => new Vector3(...q))), mat);

/** The stair (and room) in model coordinates. pose(θ) moves treads, outer stringer and gas springs. */
export function buildStair(g: Geom) {
  const p = g.p, root = new Group(), fixed = new Group(), free = new Group();
  root.scale.x = p.mirror ? -1 : 1;
  root.add(fixed, free);
  g.blocks.forEach(b => fixed.add(prism(b.poly, 0, p.t, 'str')));
  g.fBlocks.forEach(b => free.add(prism(b.poly, p.W - p.t, p.W, 'str')));
  if (g.mod) {
    const joints = (tabs: Geom['tabs'], y: number, grp: Group) => tabs.forEach(tb => grp.add(polyline([[tb.x, tb.lo], ...tb.pts, [tb.x, tb.hi]].map(([x, z]): V3 => [x, y, z]), M.joint)));
    joints(g.tabs, p.t + .5, fixed); joints(g.fTabs, p.W + .5, free);
    if (p.joint === 'butt') {
      platesFor(g, false).forEach(pl => { if (pl.ok) fixed.add(box(pl.x0, pl.x1, p.t, p.t + 18, pl.z0, pl.z1, 'post')); });
      platesFor(g, true).forEach(pl => { if (pl.ok) free.add(box(pl.x0, pl.x1, p.W, p.W + 18, pl.z0, pl.z1, 'post')); });
    }
  }
  const pivots = g.treads.map(tr => {
    const P = g.pwOf(tr), pivot = new Group(), body = new Group();
    pivot.position.set(0, P[0], P[1]); body.position.set(0, -P[0], -P[1]); pivot.add(body); fixed.add(pivot);
    body.add(box(tr.x0, tr.x1, p.t + 2, p.t + 2 + g.lt, tr.ztop - p.d, tr.ztop, 'tread'));
    if (g.ax) {
      const E = g.E, xa = tr.x0 + g.lug + 3, xb = Math.min(tr.x1o - g.lug, tr.x1) - 3, Pf = g.pfOf(tr);
      body.add(box(xa, xb, p.t - 2 * E, p.t + 2, tr.ztop - p.d, tr.ztop - p.d + 2 * E, 'tread'), box(xa, xb, p.t + 2 + g.lt, p.W - p.t + 2 * E, tr.ztop - 2 * E, tr.ztop, 'tread'));
      const rw = rod(p.dA / 2, 'steel'), rf = rod(p.dA / 2, 'steel');
      placeRod(rw, [tr.x0 - 3, P[0], P[1]], [tr.x1o + 3, P[0], P[1]]); placeRod(rf, [tr.x0 - 3, Pf[0], Pf[1]], [tr.x1o + 3, Pf[0], Pf[1]]);
      fixed.add(rw); free.add(rf);
    }
    return pivot;
  });
  if (p.rail === 'free') { g.posts.forEach(x => free.add(prism(g.postPoly(x), p.W, p.W + p.pp, 'post'))); free.add(prism(g.railPoly!, g.yr0, g.yr1, 'rail')); }
  if (p.rail === 'wall') {
    fixed.add(prism(g.railPoly!, g.yr0, g.yr1, 'rail'));
    g.brackets.forEach(x => { const z = g.zpt(x), ym = (g.yr0 + g.yr1) / 2; fixed.add(box(x - 12, x + 12, 0, ym + 6, z - 58, z - 40, 'steel'), box(x - 6, x + 6, ym - 6, ym + 6, z - 40, z, 'steel')); });
  }
  const springs = g.slots.map(i => { const body = rod(11, 'steel'), r = rod(4, 'rod'); fixed.add(body, r); return { sp: g.springAt(i), body, r }; });

  /* Room: floor with 500 mm grid, wall, upper slab, folded footprint */
  const zMax = Math.max(p.H, g.zMaxStr, g.peakFold + p.H, g.railPoly ? g.zrt(g.xr1) : 0);
  const fx0 = g.xMin - 900, fx1 = Math.max(g.xMax, g.L) + 1100, fy1 = g.wTot + 900;
  const plane = (x0: number, x1: number, a0: number, a1: number, mat: Material, wall: boolean) => {
    const m = new Mesh(new PlaneGeometry(x1 - x0, a1 - a0), mat);
    if (wall) { m.rotation.x = Math.PI / 2; m.position.set((x0 + x1) / 2, 0, (a0 + a1) / 2); } else m.position.set((x0 + x1) / 2, (a0 + a1) / 2, 0);
    return m;
  };
  const floor = plane(fx0, fx1, 0, fy1, M.floor, false); floor.position.z = -1; floor.renderOrder = -2;
  const grid: Vector3[] = [];
  for (let x = Math.ceil(fx0 / 500) * 500; x <= fx1; x += 500) grid.push(new Vector3(x, 0, 0), new Vector3(x, fy1, 0));
  for (let y = 500; y <= fy1; y += 500) grid.push(new Vector3(fx0, y, 0), new Vector3(fx1, y, 0));
  const gridLines = new LineSegments(new BufferGeometry().setFromPoints(grid), M.grid); gridLines.renderOrder = -1;
  const footprint = plane(g.xMin, g.L, g.depthFold, g.wTot, M.footprint, false); footprint.position.z = 1;
  root.add(floor, gridLines, footprint, plane(fx0, fx1, 0, zMax + 500, M.wall, true));
  if (p.slab > 0) root.add(box(g.L, g.L + 700, 0, g.wTot + 250, p.H - p.slab, p.H, 'slab'));

  function pose(thDeg: number) {
    const th = thDeg * D2R, [dy, dz] = g.delta(th);
    pivots.forEach(pv => { pv.rotation.x = th; });
    free.position.set(0, dy, dz);
    springs.forEach(({ sp, body, r }) => {
      const A: V3 = [sp.xs, g.ys0, sp.za], B: V3 = [sp.xs, g.ys1 + dy, sp.zm + dz];
      const u = new Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize(), lb = Math.max(60, g.L0 - 90), Bb: V3 = [A[0] + u.x * lb, A[1] + u.y * lb, A[2] + u.z * lb];
      placeRod(body, A, Bb); placeRod(r, Bb, B);
    });
    M.footprint.opacity = thDeg > .5 ? .28 * thDeg / 90 : 0;
  }
  return { root, pose, zMax };
}

/* ---------- Room dimensions (lines + HTML labels) ---------- */
function dim3(p1: V3, p2: V3, off: V3, txt: string) {
  const grp = new Group(), a = new Vector3(...p1).add(new Vector3(...off)), b = new Vector3(...p2).add(new Vector3(...off));
  const ext = new LineSegments(new BufferGeometry().setFromPoints([new Vector3(...p1), a, new Vector3(...p2), b]), M.dimExt);
  ext.computeLineDistances();
  const u = b.clone().sub(a).normalize(), n = Math.abs(u.z) < .9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0), tk = u.clone().add(n).normalize().multiplyScalar(45);
  const ticks = [a, b].flatMap(q => [q.clone().sub(tk), q.clone().add(tk)]);
  grp.add(ext, new LineSegments(new BufferGeometry().setFromPoints([a, b, ...ticks]), M.dim));
  const el = document.createElement('div'); el.className = 'dim3'; el.textContent = txt;
  const label = new CSS2DObject(el); label.position.copy(a).add(b).multiplyScalar(.5); grp.add(label);
  return grp;
}
function buildDims(g: Geom) {
  const p = g.p, yo = g.wTot, grp = new Group();
  grp.add(dim3([0, yo, 0], [g.L, yo, 0], [0, 320, 0], `${L('Lauflänge', 'Run')} ${mm(g.L)}`));
  grp.add(dim3([g.L, yo, 0], [g.L, yo, p.H], [0, 320, 0], `${L('Geschoßhöhe', 'Floor height')} ${mm(p.H)}`));
  if (p.slab > 0) grp.add(dim3([g.L + 350, 0, 0], [g.L + 350, 0, p.H - p.slab], [0, 0, 0], `${L('lichte Höhe', 'headroom')} ${mm(p.H - p.slab)}`));
  grp.add(dim3([g.xMin, 0, 0], [g.xMin, yo, 0], [-380, 0, 0], `${L('Breite', 'Width')} ${mm(yo)}`));
  const folded = dim3([g.L / 2, 0, 0], [g.L / 2, g.depthFold, 0], [0, 0, 0], `${L('geklappt', 'folded')} ${mm(g.depthFold)}`);
  grp.add(folded);
  return { grp, folded };
}

function dispose(o: Object3D) {
  o.traverse(c => {
    if (c instanceof CSS2DObject) c.element.remove();
    if ((c instanceof Mesh || c instanceof Line) && c.geometry !== ROD) c.geometry.dispose();
  });
}

/* ---------- Viewer ---------- */
const HOME = { phi: -38, eps: 22 };
export function createViewer(host: HTMLElement, readColor: (k: Key) => string) {
  let renderer: WebGLRenderer;
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true }); }
  catch { host.classList.add('no3d'); host.textContent = L('3D-Ansicht braucht WebGL.', '3D view needs WebGL.'); return null; }
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  const labels = new CSS2DRenderer(); labels.domElement.className = 'labels';
  host.append(renderer.domElement, labels.domElement);

  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 10, 300000);
  camera.up.set(0, 0, 1);
  const LV = new Vector3(-0.35, 0.55, 0.76).normalize(), sun = new DirectionalLight(0xffffff, .45 * Math.PI);
  sun.position.copy(LV);
  scene.add(new AmbientLight(0xffffff, .62 * Math.PI), sun);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.minPolarAngle = 25 * D2R; controls.maxPolarAngle = 85 * D2R; // keep the camera above the floor
  controls.minAzimuthAngle = 105 * D2R; controls.maxAzimuthAngle = -105 * D2R; // and in front of the wall
  controls.zoomToCursor = true;

  let model: ReturnType<typeof buildStair> | null = null, dims: ReturnType<typeof buildDims> | null = null, g: Geom | null = null;
  let showDims = true, theta = 0, sized = false;
  const fit = { center: new Vector3(), dist: 1 };
  const view = { dir: new Vector3(), zoom: 1, pan: new Vector3() };
  const setHome = () => {
    const ph = HOME.phi * D2R, ep = HOME.eps * D2R;
    view.dir.set(Math.sin(ph) * Math.cos(ep), Math.cos(ph) * Math.cos(ep), Math.sin(ep)); view.zoom = 1; view.pan.set(0, 0, 0);
  };
  setHome();

  const render = () => { renderer.render(scene, camera); labels.render(scene, camera); };
  /** Remember the user's view relative to the fitted one. */
  const capture = () => {
    if (!g || !sized) return;
    const off = camera.position.clone().sub(controls.target);
    view.dir.copy(off).normalize(); view.zoom = fit.dist / (off.length() || fit.dist); view.pan.copy(controls.target).sub(fit.center);
  };
  /** Fit the room box (same box as the old renderer) to the view direction, above the HUD, and re-apply the user's zoom/pan. */
  const refit = () => {
    if (!g || !model) return;
    const p = g.p, sx = p.mirror ? -1 : 1, fwd = view.dir.clone().negate();
    const right = new Vector3().crossVectors(fwd, camera.up).normalize(), up = new Vector3().crossVectors(right, fwd);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const x of [g.xMin - (showDims ? 450 : 150), Math.max(g.xMax, g.L) + 350]) for (const y of [0, g.wTot + (showDims ? 360 : 0)]) for (const z of [0, model.zMax]) {
      const q = new Vector3(sx * x, y, z), c = [q.dot(right), q.dot(up), q.dot(view.dir)];
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i]); hi[i] = Math.max(hi[i], c[i]); }
    }
    const H = host.clientHeight || 500, pad = H > 400 ? 70 : 60, tv = Math.tan(camera.fov * D2R / 2), th = tv * camera.aspect;
    fit.dist = Math.max((hi[0] - lo[0]) / 2 / th, (hi[1] - lo[1]) / 2 / tv * H / (H - pad)) / .9 + (hi[2] - lo[2]) / 2;
    fit.center.set(0, 0, 0).addScaledVector(right, (lo[0] + hi[0]) / 2).addScaledVector(up, (lo[1] + hi[1]) / 2).addScaledVector(view.dir, (lo[2] + hi[2]) / 2)
      .addScaledVector(up, -pad / 2 * 2 * fit.dist * tv / H); // centre the model in the area above the HUD
    controls.minDistance = fit.dist / 6; controls.maxDistance = fit.dist * 3;
    controls.target.copy(fit.center).add(view.pan);
    camera.position.copy(controls.target).addScaledVector(view.dir, fit.dist / view.zoom);
    controls.update();
  };
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    capture();
    renderer.setSize(w, h); labels.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    sized = true; refit(); render();
  };
  controls.addEventListener('change', render);
  new ResizeObserver(resize).observe(host);

  const syncDims = () => { if (dims) { dims.grp.visible = showDims; dims.folded.visible = theta > 45; } };
  return {
    setModel(next: Geom) {
      capture();
      if (model) { scene.remove(model.root); dispose(model.root); }
      g = next; model = buildStair(next); dims = buildDims(next);
      model.root.add(dims.grp); scene.add(model.root);
      model.pose(theta); syncDims();
      if (sized) { refit(); render(); } else resize();
    },
    setTheta(th: number) { theta = th; model?.pose(th); syncDims(); render(); },
    toggleDims() { showDims = !showDims; syncDims(); capture(); refit(); render(); return showDims; },
    zoom(f: number) { capture(); view.zoom = Math.min(6, Math.max(1 / 3, view.zoom * f)); refit(); render(); },
    reset() { setHome(); refit(); render(); },
    recolor() { applyColors(readColor); render(); },
  };
}
export type Viewer = NonNullable<ReturnType<typeof createViewer>>;
