/* Form, state, update loop, fold animation. */
import { NUM, SELD, defaultInputs, readParams, optimiseRisers, geom, type Geom, type Params, type NumKey, type SelKey } from './geometry';
import { S, $, L, pick, TYPES, INTRO, I, type Txt } from './app';
import { renderSide, renderDetails, renderSection, renderFold, renderForce } from './drawings';
import { renderCuts, renderBlocks } from './cutlist';
import { renderFigures } from './checks';
import { createViewer } from './viewer3d';
import { toStep } from './step';

/* ---------- Inputs (persisted in localStorage) ---------- */
const V = defaultInputs();
const KEY = 'klappstiege-v2';
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const o = JSON.parse(raw);
    if (o && typeof o === 'object') {
      if (o.lang === 'en' || o.lang === 'de') S.lang = o.lang;
      if (TYPES.some(t => t.k === o.type)) S.type = o.type;
      if (o.V) for (const k in o.V) if (k in V) V[k] = String(o.V[k]);
    }
  }
} catch { /* private mode etc. */ }
function save() { try { localStorage.setItem(KEY, JSON.stringify({ lang: S.lang, type: S.type, V })); } catch { /* ignore */ } }

const isSaw = () => S.type !== 'straight';
type Show = (p: Params) => boolean;
interface Field { k?: string; lab?: Txt; sm?: Txt; u?: Txt; st?: number; sel?: [string, [string, string], (() => boolean)?][]; show?: Show; dis?: Show; btn?: string; note?: [string, string] }
// Choices on top (all types), values on the left
const BAR: Field[] = [
  { k: 'build', lab: ['Wangen', 'Stringers'], sel: [['one', ['aus einem Stück', 'one piece']], ['mod', ['modular aus Blöcken', 'modular blocks']]] },
  { k: 'joint', lab: ['Blockverbindung', 'Block joint'], sel: [['puzzle', ['Puzzle, rund (Fräse)', 'Puzzle, round (CNC)']], ['dove', ['Schwalbenschwanz', 'Dovetail']], ['tenon', ['Rechteckzapfen', 'Square tenon']], ['butt', ['Gerader Stoß + Lasche', 'Butt joint + splice plate']]], show: p => p.build === 'mod' },
  { k: 'wall', lab: ['Wand in Gehrichtung', 'Wall when walking up'], sel: [['rechts', ['rechts', 'right']], ['links', ['links', 'left']]] },
  { k: 'rail', lab: ['Handlauf', 'Handrail'], sel: [['off', ['ohne', 'none']], ['free', ['Freiwange, klappt mit', 'outer stringer, folds']], ['wall', ['Wand, fest', 'wall, fixed']]] },
  { k: 'endB', lab: ['Wangenende unten', 'Stringer end, bottom'], sel: [['plumb', ['lotrecht + Bodenschnitt', 'plumb + floor cut']], ['square', ['rechtwinkelig zur Wange', 'square to stringer']]], show: p => p.type === 'straight' },
  { k: 'endW', lab: ['Wandwange oben', 'Wall stringer, top'], sel: [['slab', ['bis unter die Decke', 'up under the slab']], ['edge', ['an der Deckenkante', 'at the slab edge']]] },
  { k: 'endT', lab: ['Freiwange oben', 'Outer stringer, top'], sel: [['edge', ['an der Deckenkante', 'at the slab edge']], ['rest', ['auf die Decke aufgelegt', 'resting on the upper floor']]] },
  { k: 'cutT', lab: ['Endschnitt oben', 'Top end cut'], sel: [['heel', ['schräg + lotrechtes Ende', 'angled + plumb end']], ['plumb', ['lotrecht', 'plumb']], ['square', ['rechtwinkelig zur Wange', 'square to stringer']]], show: p => p.endT === 'rest' },
  { k: 'lift', lab: ['Hebehilfe', 'Lift assist'], sel: [['none', ['ohne', 'none']], ['gas', ['Gasdruckfedern', 'gas springs']]] },
];
const FORM: { g: [string, string]; show?: Show; f: Field[] }[] = [
  { g: ['Blöcke', 'Blocks'], show: p => p.build === 'mod', f: [
    { k: 'kb', lab: ['Stufen je Block', 'Steps per block'], u: ['Stk', 'pcs'] },
    { note: ['Kleine Blöcke passen auf Plattenreste und in jede Fräse.', 'Small blocks fit offcuts and any CNC bed.'] }] },
  { g: ['Geschoß & Lauf', 'Floor & run'], f: [
    { k: 'H', lab: ['Geschoßhöhe', 'Floor height'], sm: ['FFB unten bis FFB oben', 'finished floor to finished floor'], u: 'mm', st: 10 },
    { k: 'slab', lab: ['Deckenstärke', 'Slab thickness'], sm: ['Rohdecke + Fußbodenaufbau', 'structural slab + floor build-up'], u: 'mm', st: 10 },
    { k: 'W', lab: ['Stiegenbreite', 'Stair width'], sm: ['außen, über beide Wangen', 'outside, over both stringers'], u: 'mm', st: 10 },
    { k: 'mode', lab: ['Vorgabe', 'Input'], sel: [['room', ['Platz im Raum', 'Available run']], ['a', ['Auftritt', 'Tread going']]] },
    { k: 'Lr', lab: ['Lauflänge', 'Run length'], sm: ['waagrecht, Vorderkante 1. Stufe bis Deckenkante', 'horizontal, first nosing to slab edge'], u: 'mm', st: 10, dis: p => p.mode !== 'room' },
    { k: 'n', lab: ['Anzahl Steigungen', 'Number of risers'], u: ['Stk', 'pcs'] },
    { k: 'a', lab: ['Auftritt a', 'Going g'], sm: ['waagrecht, Vorderkante zu Vorderkante', 'horizontal, nosing to nosing'], u: 'mm', st: 5, dis: p => p.mode === 'room' },
    { btn: 'auto', lab: ['Steigungen optimieren (2s + a = 630)', 'Optimise risers (2r + g = 630)'] }] },
  { g: ['Holz', 'Timber'], f: [
    { k: 't', lab: () => isSaw() ? ['Plattendicke', 'Sheet thickness'] : ['Wangendicke', 'Stringer thickness'], sm: () => isSaw() ? ['Wangen und Stufen', 'stringers and treads'] : null, u: 'mm' },
    { k: 'd', lab: ['Stufendicke', 'Tread thickness'], u: 'mm', st: 2, show: p => p.type === 'straight' },
    { k: 'f', lab: ['Stufenfuge', 'Tread gap'], sm: ['Abstand zwischen den Stufen', 'gap between treads'], u: 'mm' },
    { k: 'B', lab: ['Wangenbreite', 'Stringer width'], sm: () => isSaw() ? ['Rohteil, Zahnspitzen bis Kante', 'blank, tooth tips to edge'] : ['rechtwinkelig zur Längskante', 'square to the long edge'], u: 'mm', st: 5 },
    { k: 'ev', lab: ['Wange über Stufenkante', 'Stringer above nosing'], sm: ['lotrecht gemessen', 'measured plumb'], u: 'mm', st: 5, show: p => p.type === 'straight' },
    { k: 'rho', lab: ['Holzdichte kg/m³', 'Timber density kg/m³'], sm: ['Fichte ≈ 470, Birke-Multiplex ≈ 680', 'spruce ≈ 470, birch ply ≈ 680'], st: 10 }] },
  { g: ['Wangenenden', 'Stringer ends'], f: [
    { k: 'oB', lab: ['Vorstand vor 1. Stufe', 'Projection before 1st riser'], sm: ' ', u: 'mm', st: 5 },
    { k: 'oT', lab: ['Überstand über Deckenkante', 'Extension past slab edge'], sm: ['waagrecht, liegt auf der Decke auf', 'horizontal, bears on the upper floor'], u: 'mm', st: 10, show: p => p.endT === 'rest' },
    { k: 'hE', lab: ['Stirnseite oben', 'End face, top'], sm: ['lotrecht über FFB oben', 'plumb above the upper floor'], u: 'mm', st: 5, show: p => p.endT === 'rest' && p.cutT === 'heel' },
    { k: 'hT', lab: ['Höhe über FFB oben max.', 'Max. height above upper floor'], sm: ['darüber waagrecht abgeschnitten', 'cut level above this'], u: 'mm', st: 10, show: p => p.endT === 'rest' }] },
  { g: ['Scharniere', 'Hinges'], show: p => p.type !== 'axle', f: [
    { k: 'be', lab: ['Abstand zu Stufenkanten', 'Distance to tread edges'], sm: ['vorne und hinten', 'front and back'], u: 'mm' },
    { k: 'bl', lab: ['Lappenbreite', 'Leaf width'], sm: ['je Lappen, ab Bandachse', 'per leaf, from the knuckle'], u: 'mm' }] },
  { g: ['Achsen', 'Axles'], show: p => p.type === 'axle', f: [
    { k: 'dA', lab: ['Achsdurchmesser', 'Axle diameter'], sm: ['Rundstahl, je Stufe zwei, stramm in den Knaggen', 'round steel bar, two per tread, tight in the lugs'], u: 'mm' },
    { k: 'dL', lab: ['Lager Außen-Ø', 'Bearing outer Ø'], sm: ['Gleitlager im Zapfen, 0 = ohne (Achse + 0,5)', 'plain bearing in the tenon, 0 = none (axle + 0.5)'], u: 'mm', st: .5 }] },
  { g: ['Gasdruckfedern', 'Gas springs'], show: p => p.lift === 'gas', f: [
    { k: 'nf', lab: ['Anzahl Federn', 'Number of springs'], u: ['Stk', 'pcs'] },
    { k: 'gm', lab: ['Kolbenstange an', 'Rod end on'], sel: [['free', ['Freiwange (lange Feder)', 'outer stringer (long spring)']], ['tread', ['Stufe (kurze Feder)', 'tread (short spring)']]] },
    { k: 'gl', lab: ['Hebel an der Stufe', 'Lever on the tread'], sm: ['waagrecht ab Drehachse an der Wand', 'horizontal from the wall-side pivot'], u: 'mm', st: 10, show: p => p.gm === 'tread' },
    { k: 'gd', lab: ['Zylinderpunkt unter Drehachse', 'Cylinder point below pivot'], sm: ['lotrecht, 0 = so tief wie die Wandwange erlaubt', 'plumb, 0 = as deep as the wall stringer allows'], u: 'mm', st: 10, show: p => p.gm === 'tread' },
    { k: 'gS', lab: ['Hub laut Katalog', 'Catalogue stroke'], sm: ['gewählte Feder, 0 = noch offen', 'chosen spring, 0 = not chosen yet'], u: 'mm', st: 10 },
    { k: 'gR', lab: ['Länge eingefahren laut Katalog', 'Catalogue retracted length'], sm: ['Mitte Auge zu Mitte Auge, 0 = offen', 'eye centre to eye centre, 0 = open'], u: 'mm', st: 5 }] },
  { g: ['Handlauf', 'Handrail'], show: p => p.rail !== 'off', f: [
    { k: 'Hh', lab: ['Handlaufhöhe', 'Handrail height'], sm: ['lotrecht über Stufenvorderkante', 'plumb above nosing'], u: 'mm', st: 10 },
    { k: 'hh', lab: ['Handlauf Höhe', 'Handrail depth'], u: 'mm', st: 5 },
    { k: 'hw', lab: ['Handlauf Breite', 'Handrail width'], u: 'mm', st: 5 },
    { k: 'pw', lab: ['Pfosten Breite', 'Post width'], u: 'mm', st: 5, show: p => p.rail === 'free' },
    { k: 'pp', lab: ['Pfosten Dicke', 'Post thickness'], u: 'mm', st: 5, show: p => p.rail === 'free' },
    { k: 'ps', lab: ['Pfostenabstand max.', 'Max. post spacing'], u: 'mm', st: 50, show: p => p.rail === 'free' },
    { k: 'gapW', lab: ['Abstand zur Wand', 'Clearance to wall'], sm: ['Wand bis Innenkante Handlauf', 'wall to inner face of rail'], u: 'mm', st: 5, show: p => p.rail === 'wall' },
    { k: 'bs', lab: ['Halterabstand max.', 'Max. bracket spacing'], u: 'mm', st: 50, show: p => p.rail === 'wall' }] },
];
const FIELDS: { el: HTMLElement; show?: Show; dis?: Show; k?: string }[] = [];
const ctrlHTML = (fd: Field) => fd.sel ? `<select id="${fd.k}">${fd.sel.filter(o => !o[2] || o[2]()).map(o => `<option value="${o[0]}">${pick(o[1])}</option>`).join('')}</select>`
  : `<input id="${fd.k}" type="number" step="${fd.st || 1}" inputmode="decimal">${fd.u ? `<span>${pick(fd.u)}</span>` : ''}`;
function buildForm() {
  const f = $('form'), ob = $('opts'); f.innerHTML = ''; ob.innerHTML = ''; FIELDS.length = 0;
  ob.setAttribute('aria-label', L('Ausführung', 'Configuration'));
  BAR.forEach(fd => {
    const d = document.createElement('div'); d.className = 'opt'; d.innerHTML = `<label for="${fd.k}">${pick(fd.lab!)}</label><div class="in">${ctrlHTML(fd)}</div>`;
    ob.appendChild(d); if (fd.show) FIELDS.push({ el: d, show: fd.show });
  });
  FORM.forEach(gr => {
    const fs = document.createElement('fieldset'); if (gr.show) FIELDS.push({ el: fs, show: gr.show });
    const lg = document.createElement('legend'); lg.textContent = pick(gr.g); fs.appendChild(lg);
    gr.f.forEach(fd => {
      let row: HTMLElement;
      if (fd.btn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost small'; b.id = fd.btn; b.textContent = pick(fd.lab!); row = b; }
      else if (fd.note) { row = document.createElement('p'); row.className = 'fnote'; row.textContent = pick(fd.note); }
      else {
        row = document.createElement('div'); row.className = 'f';
        const smt = fd.sm ? pick(fd.sm) : null, sm = smt ? `<small>${smt}</small>` : '';
        row.innerHTML = `<label for="${fd.k}">${pick(fd.lab!)}${sm}</label><div class="in">${ctrlHTML(fd)}</div>`;
      }
      fs.appendChild(row); if (fd.show || fd.dis) FIELDS.push({ el: row, show: fd.show, dis: fd.dis, k: fd.k });
    });
    f.appendChild(fs);
  });
  const h = document.createElement('p'); h.className = 'hint'; h.textContent = L('Werte sind Beispielwerte. Jede Änderung rechnet Modell, Pläne und Zuschnitt sofort neu. Eingaben bleiben in diesem Browser gespeichert.', 'Values are examples. Every change recalculates model, drawings and cut list at once. Inputs are kept in this browser.'); f.appendChild(h);
  for (const k in NUM) $<HTMLInputElement>(k).value = V[k as NumKey];
  for (const k in SELD) { const e = $<HTMLSelectElement>(k); e.value = V[k]; if (e.value !== V[k]) { e.selectedIndex = 0; V[k] = e.value; } } // option not offered for this type
  $('auto').addEventListener('click', autoOpt);
}
function applyVis(p: Params) { FIELDS.forEach(F => { if (F.show) F.el.hidden = !F.show(p); if (F.dis && F.k) $<HTMLInputElement>(F.k).disabled = F.dis(p); }); }

/* ---------- Update loop ---------- */
const cssVar = (k: string) => getComputedStyle(document.documentElement).getPropertyValue('--' + k);
const viewer = createViewer($('cv'), cssVar);
viewer?.recolor();
let G: Geom;
function syncTheta() {
  $<HTMLInputElement>('theta').value = String(S.theta); $('ang').textContent = Math.round(S.theta) + '°';
  $('play').textContent = S.theta < 45 ? L('Hochklappen', 'Fold up') : L('Abklappen', 'Fold down');
  viewer?.setTheta(S.theta); renderSection(G); renderForce(G);
}
function syncMode() {
  if (G.p.mode === 'room') { V.a = String(Math.round(G.a * 10) / 10); $<HTMLInputElement>('a').value = V.a; }
  else { V.Lr = String(Math.round(G.L)); $<HTMLInputElement>('Lr').value = V.Lr; }
}
function update() {
  const p = readParams(V, S.type); applyVis(p); G = geom(p); syncMode();
  $('intro').textContent = pick(INTRO[S.type]);
  // one front line for both stringers: show the face heights it gives
  const smB = document.querySelector('label[for="oB"] small'), [fw, ff] = G.faceB.map(v => Math.round(v).toLocaleString(S.lang === 'en' ? 'en-GB' : 'de-AT'));
  if (smB) smB.textContent = p.endB === 'square' && !G.saw ? L('rechtwinkelig abgeschnitten', 'cut square') : G.saw ? L(`Stirnseite: Wandwange ${fw}, Freiwange ${ff} mm`, `End face: wall stringer ${fw}, outer stringer ${ff} mm`) : L(`Stirnseite ${fw} mm (0 = spitz)`, `End face ${fw} mm (0 = pointed)`);
  renderCuts(G); renderBlocks(G); renderFigures(G); viewer?.setModel(G); renderSide(G); renderDetails(G); renderSection(G); renderFold(G); renderForce(G);
  $('play').textContent = S.theta < 45 ? L('Hochklappen', 'Fold up') : L('Abklappen', 'Fold down');
  save();
}
function autoOpt() {
  const r = optimiseRisers(parseFloat(V.H) || NUM.H[0], V.mode, parseFloat(V.Lr) || NUM.Lr[0]);
  V.n = String(r.n); if (r.a !== undefined) V.a = String(r.a);
  $<HTMLInputElement>('n').value = V.n; $<HTMLInputElement>('a').value = V.a; update();
}
function renderTypes() {
  $('types').setAttribute('aria-label', L('Bauart', 'Construction type'));
  $('types').innerHTML = TYPES.map(t => `<button type="button" class="type" role="radio" aria-checked="${t.k === S.type}" tabindex="${t.k === S.type ? 0 : -1}" data-type="${t.k}"><svg viewBox="0 0 86 60" aria-hidden="true">${t.ic}</svg><span><b>${pick(t.t)}</b><small>${pick(t.d)}</small></span></button>`).join('');
}
function setType(k: typeof S.type, focus?: boolean) {
  if (k === S.type) return;
  S.type = k; renderTypes(); buildForm(); update();
  if (focus) { const b = $('types').querySelector<HTMLElement>(`[data-type="${k}"]`); if (b) b.focus(); }
}
$('types').addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-type]'); if (b) setType(b.dataset.type as typeof S.type); });
$('types').addEventListener('keydown', e => {
  const ks = TYPES.map(t => t.k), i = ks.indexOf(S.type);
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setType(ks[(i + 1) % ks.length], true); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setType(ks[(i + ks.length - 1) % ks.length], true); }
});
let dimsOn = true;
const dimsLabel = () => dimsOn ? L('Maße', 'Dims') : L('Maße aus', 'Dims off');
function applyLang() {
  document.documentElement.lang = S.lang; document.title = pick(I.title);
  document.querySelectorAll<HTMLElement>('[data-i]').forEach(e => { e.textContent = pick(I[e.dataset.i!]); });
  document.querySelectorAll<HTMLElement>('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === S.lang)));
  $('cv').setAttribute('aria-label', L('3D-Modell der Klappstiege', '3D model of the folding stair'));
  $('zin').setAttribute('aria-label', L('Vergrößern', 'Zoom in')); $('zout').setAttribute('aria-label', L('Verkleinern', 'Zoom out'));
  $('vdims').textContent = dimsLabel();
  $('vreset').setAttribute('aria-label', L('Ansicht zurücksetzen', 'Reset view'));
  $('vstep').title = L('3D-Modell in der gezeigten Klappstellung als STEP herunterladen: ein Volumenkörper je Teil, für Fusion 360, FreeCAD, Onshape …', 'Download the 3D model at the shown fold angle as STEP: one solid per part, for Fusion 360, FreeCAD, Onshape …');
  renderTypes(); buildForm(); update();
}
document.querySelectorAll<HTMLElement>('[data-lang]').forEach(b => b.addEventListener('click', () => { if (S.lang === b.dataset.lang) return; S.lang = b.dataset.lang as typeof S.lang; applyLang(); }));
const onField = (e: Event) => { const t = e.target as HTMLInputElement, id = t.id; if (!id || !(id in V)) return; V[id] = t.value; update(); };
['form', 'opts'].forEach(id => { $(id).addEventListener('input', onField); $(id).addEventListener('change', onField); });

/* ---------- Fold animation ---------- */
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
let anim: { from: number; to: number; t0: number; dur: number } | null = null;
function step(now: number) {
  if (!anim) return;
  const k = Math.min(1, (now - anim.t0) / anim.dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  S.theta = anim.from + (anim.to - anim.from) * e; syncTheta(); if (k < 1) requestAnimationFrame(step); else anim = null;
}
$('play').addEventListener('click', () => {
  const to = S.theta < 45 ? 90 : 0;
  if (reduce.matches) { S.theta = to; anim = null; syncTheta(); return; }
  anim = { from: S.theta, to, t0: performance.now(), dur: Math.max(400, Math.abs(to - S.theta) / 90 * 2800) }; requestAnimationFrame(step);
});
$('theta').addEventListener('input', e => { anim = null; S.theta = parseFloat((e.target as HTMLInputElement).value) || 0; syncTheta(); });

/* ---------- 3D view buttons, theme ---------- */
$('zin').addEventListener('click', () => viewer?.zoom(1.2));
$('zout').addEventListener('click', () => viewer?.zoom(1 / 1.2));
$('vdims').addEventListener('click', e => { if (viewer) dimsOn = viewer.toggleDims(); const b = e.currentTarget as HTMLElement; b.setAttribute('aria-pressed', String(dimsOn)); b.textContent = dimsLabel(); });
$('vreset').addEventListener('click', () => viewer?.reset());
$('vstep').addEventListener('click', () => { // the stair as shown (fold angle, wall side) as a STEP assembly, one solid per part
  const file = `${L('klappstiege', 'folding-stair')}-${S.type}-${Math.round(S.theta)}.step`, a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toStep(G, S.theta, L('Klappstiege', 'Folding stair'), file)], { type: 'model/step' }));
  a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => viewer?.recolor());
new MutationObserver(() => viewer?.recolor()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* ---------- Print / PDF: the browser's print dialog ("Save as PDF"), styled by @media print ---------- */
let themeBefore: string | null = null;
window.addEventListener('beforeprint', () => {
  themeBefore = document.documentElement.getAttribute('data-theme'); document.documentElement.dataset.theme = 'light';
  const type = TYPES.find(t => t.k === S.type)!;
  $('print-head').textContent = `${pick(I.title)} · ${pick(type.t)} · ${$('stamp').textContent} · ${new Date().toLocaleDateString(S.lang === 'en' ? 'en-GB' : 'de-AT')}`;
});
window.addEventListener('afterprint', () => {
  if (themeBefore === null) document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = themeBefore;
  document.body.classList.remove('print-one'); document.querySelector('.print-target')?.classList.remove('print-target');
});
$('printAll').addEventListener('click', () => window.print());
document.addEventListener('click', e => {
  const card = (e.target as Element).closest('.pbtn')?.closest('.card'); if (!card) return;
  card.classList.add('print-target'); document.body.classList.add('print-one'); window.print();
});
applyLang();
