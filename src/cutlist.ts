/* Cut list (table + part drawings) and modular blocks. */
import { D2R, rect, centroid, platesFor, tenonPts, type Geom, type Poly, type Pt } from './geometry';
import { $, L, mm, mmx, d1, d2, STK } from './app';
import { el, sheet, LBL } from './drawings';

function cardMaker(wrap: HTMLElement) {
  return (pos: string | number, title: string, qty: number, wide: boolean) => {
    const a = document.createElement('article'); a.className = 'card' + (wide ? ' wide' : '');
    a.innerHTML = `<header><span class="pos">${pos}</span><h3></h3><span class="qty">${qty} ${STK()}</span><button class="btn ghost small pbtn" type="button">${L('Drucken', 'Print')}</button></header>`; a.querySelector('h3')!.textContent = title;
    const svg = el('svg', { class: 'sv', role: 'img', 'aria-label': L('Zuschnitt ', 'Cutting ') + title }, a);
    const notes = document.createElement('div'); notes.className = 'notes'; a.appendChild(notes); wrap.appendChild(a);
    return { svg, notes };
  };
}
function ranges(ids: number[]) {
  const o: string[] = []; let a = ids[0], b = ids[0];
  for (let i = 1; i <= ids.length; i++) { if (ids[i] === b + 1) { b = ids[i]; continue; } o.push(a === b ? `${a}` : `${a}–${b}`); a = b = ids[i]; }
  return o.join(', ');
}

export function renderCuts(g: Geom) {
  const p = g.p, A = d1(g.al / D2R), A90 = d1(90 - g.al / D2R), k = g.posts.length, E = g.E;
  const SW = g.SW, SF = g.SF;
  let Lr = 0, LrEdge = 0, RU: ((q: Pt) => Pt) | null = null;
  if (g.railPoly) {
    const rr = g.railPoly.map(g.uv), ru0 = Math.min(...rr.map(r => r[0])), rv0 = Math.min(...rr.map(r => r[1]));
    RU = q => { const r = g.uv(q); return [r[0] - ru0, r[1] - rv0]; }; Lr = Math.max(...rr.map(r => r[0])) - ru0; LrEdge = (g.xr1 - g.xr0) / g.ca;
  }
  const D = g.a - p.f, postRaw = p.rail === 'free' ? g.Lp + p.pw * g.ta : 0;
  const anchors = Math.ceil(SW.Lb / 600) + 1;
  const NS_ = g.slots.length, D2_ = g.a - g.sw, hl2 = D2_ - 2 * p.be;
  const maxW = g.maxW, maxF = g.maxF;
  const nb = g.blocks.length, tLen = g.lt + (g.ax ? 4 * E + 4 : 0);
  const sawNote = g.saw ? L(`Ausschnitte: Auftritt ${d1(g.a)}, Steigung ${d1(g.s)}. `, `Notches: going ${d1(g.a)}, rise ${d1(g.s)}. `) : '';
  const strRow = (pos: number, name: string, S_: Geom['SW'], mx: number) => g.mod
    ? `<tr><td class="n">${pos}</td><td>${name}</td><td class="n">${nb}</td><td class="n">≤ ${mm(mx)}</td><td class="n">${mm(S_.Wd)}</td><td class="n">${mm(p.t)}</td><td>${L(`${nb} Blöcke, Teilung alle ${p.kb} Stufen (siehe Blöcke)`, `${nb} blocks, split every ${p.kb} steps (see Blocks)`)}</td></tr>`
    : `<tr><td class="n">${pos}</td><td>${name}</td><td class="n">1</td><td class="n">${mm(S_.Lb)}</td><td class="n">${mm(S_.Wd)}</td><td class="n">${mm(p.t)}</td><td>${sawNote}${L(`waagrechte Schnitte ∠ ${A}°, lotrechte Schnitte ∠ ${A90}°`, `level cuts ∠ ${A}°, plumb cuts ∠ ${A90}°`)}</td></tr>`;
  const hw = (pos: string, name: string, qty: number, note: string) => `<tr><td class="n">${pos}</td><td>${name}</td><td class="n">${qty}</td><td colspan="3"></td><td>${note}</td></tr>`;
  const part = (pos: string | number, name: string, qty: number, l: number, w: number, t: number, note: string) => `<tr><td class="n">${pos}</td><td>${name}</td><td class="n">${qty}</td><td class="n">${mm(l)}</td><td class="n">${mm(w)}</td><td class="n">${mm(t)}</td><td>${note}</td></tr>`;
  const tNote = g.ax ? L(`beidseitig Zapfen ${mm(g.D - 2 * g.lug - 6)} mm breit über die ganze Dicke, Enden rund R ${mmx(E)}`, `tenons both ends ${mm(g.D - 2 * g.lug - 6)} mm wide over the full thickness, ends rounded R ${mmx(E)}`) : g.saw ? L('aus derselben Platte wie die Wangen', 'from the same sheet as the stringers') : L('rechtwinkelig', 'square');
  let rows = strRow(1, L('Wange Wandseite', 'Wall stringer'), SW, maxW) + strRow(2, L('Wange Freiseite', 'Outer stringer'), SF, maxF);
  rows += part(3, L('Stufe', 'Tread'), g.n - 1 - NS_, tLen, D, p.d, tNote);
  if (NS_) rows += part('3a', L('Stufe mit Federfach', 'Tread with spring bay'), NS_, tLen, D2_, p.d, L(`Stufe ${g.slots.join(', ')}, sonst wie Pos. 3`, `tread ${g.slots.join(', ')}, otherwise as item 3`));
  if (p.rail !== 'off') rows += part(4, L('Handlauf', 'Handrail'), 1, Lr, p.hh, p.hw, L(`beide Enden lotrecht ∠ ${A90}°`, `both ends plumb ∠ ${A90}°`));
  if (p.rail === 'free') rows += part(5, L('Pfosten', 'Post'), k, postRaw, p.pw, p.pp, L(`beide Enden parallel ∠ ${A90}°`, `both ends parallel ∠ ${A90}°`));
  const plates = g.mod && p.joint === 'butt' ? [...platesFor(g, false), ...platesFor(g, true)].filter(q => q.ok) : [];
  if (plates.length) { const hs = plates.map(q => q.z1 - q.z0); rows += part(6, L('Lasche (Multiplex)', 'Splice plate (plywood)'), plates.length, plates[0].x1 - plates[0].x0, Math.max(...hs), 18, L(`Höhe ${mm(Math.min(...hs))}–${mm(Math.max(...hs))} mm je nach Stoß`, `height ${mm(Math.min(...hs))}–${mm(Math.max(...hs))} mm depending on the joint`)); }
  if (!g.ax) {
    rows += hw('B1', L(`Stangenscharnier (Klavierband) ${mm(g.hl)} mm, Lappen ${mm(p.bl)} mm`, `Piano hinge ${mm(g.hl)} mm, leaf ${mm(p.bl)} mm`), 2 * (g.n - 1 - NS_), g.saw ? L('je Stufe 1 × auf der Wandwange, 1 × unter der Freiwange', 'per tread 1 × on the wall stringer, 1 × under the outer stringer') : L('je Stufe 1 × oben Wandseite, 1 × unten Freiseite', 'per tread 1 × top wall side, 1 × bottom outer side'));
    if (NS_) rows += hw('B1a', L(`Stangenscharnier ${mm(hl2)} mm, Lappen ${mm(p.bl)} mm`, `Piano hinge ${mm(hl2)} mm, leaf ${mm(p.bl)} mm`), 2 * NS_, L('Stufen mit Federfach', 'treads with spring bay'));
  } else rows += hw('B7', L(`Achse Rundstahl Ø ${mm(p.dA)} × ${mm(D + 6)} mm`, `Axle, round steel Ø ${mm(p.dA)} × ${mm(D + 6)} mm`), 2 * (g.n - 1), L('je Stufe 2, verzinkt, stramm in den Knaggen, beidseitig Sicherungsring', '2 per tread, galvanised, tight in the lugs, retaining ring both ends'));
  if (g.ax && p.dL > 0) rows += hw('B10', L(`Gleitlager mit Bund, Ø ${mmx(p.dA)} innen / ${mmx(p.dL)} außen`, `Flanged plain bearing, Ø ${mmx(p.dA)} bore / ${mmx(p.dL)} outside`), 4 * (g.n - 1), L('2 je Zapfen, von beiden Seiten eingepresst, Bund zur Knagge', '2 per tenon, pressed in from both ends, flange towards the lug'));
  if (p.rail === 'free') rows += hw('B2', L('Schlossschraube M10 mit Scheibe', 'Carriage bolt M10 with washer'), 2 * k, L('Pfosten an Freiwange', 'posts to outer stringer'));
  if (p.rail === 'wall') rows += hw('B8', L('Handlaufhalter', 'Handrail bracket'), g.brackets.length, L(`Abstand ≤ ${mm(p.bs)} mm, in die Wand dübeln`, `spacing ≤ ${mm(p.bs)} mm, anchored to the wall`));
  rows += hw('B3', L('Schwerlastanker Wandwange', 'Heavy-duty anchor, wall stringer'), anchors, L('Abstand ≤ 600 mm, Untergrund prüfen', 'spacing ≤ 600 mm, check the wall'));
  rows += hw('B4', L('Verriegelung offen / geklappt', 'Lock open / folded'), 1, g.gas ? L('Riegel', 'bolt') : L('Riegel oder Gasdruckfeder mit Arretierung', 'bolt or locking gas spring'));
  if (g.mod) rows += hw('B9', p.joint === 'butt' ? L('Schrauben 4 × 30 + Leim für Laschen', 'Screws 4 × 30 + glue for splice plates') : L('Stoß verleimen + 2 Schrauben 5 × 50', 'Glue joint + 2 screws 5 × 50'), p.joint === 'butt' ? plates.length * 8 : g.splits.length * 2, p.joint === 'butt' ? L('8 Schrauben je Lasche', '8 screws per plate') : L('je Stoß, Schrauben quer durch den Zapfen', 'per joint, screws across the tab'));
  if (g.gas) {
    const spec = g.cat ? L(`Hub ${mm(p.gS)} mm, eingefahren ${mm(p.gR)} mm`, `stroke ${mm(p.gS)} mm, retracted ${mm(p.gR)} mm`) : L(`Hub ≥ ${mm(g.stroke)} mm`, `stroke ≥ ${mm(g.stroke)} mm`);
    rows += hw('B5', L(`Gasdruckfeder P1 ≈ ${mm(g.P1)} N, ${spec}, Einbaulänge ${mm(g.L0)}–${mm(g.L90)} mm`, `Gas spring P1 ≈ ${mm(g.P1)} N, ${spec}, length ${mm(g.L0)}–${mm(g.L90)} mm`), NS_, g.tm ? L('Zylinder an Wandwange, Kolbenstange an der Stufe', 'cylinder on wall stringer, rod on the tread') : L('Zylinder an Wandwange, Kolbenstange an Freiwange', 'cylinder on wall stringer, rod on outer stringer'));
    if (g.cat && g.ext > 5) rows += hw('B5a', L(`Starre Verlängerung ${mm(g.ext)} mm`, `Rigid extension ${mm(g.ext)} mm`), NS_, L('Stahlrohr mit Gewinde, fest am Zylinder, Kugelpfanne am Ende', 'threaded steel tube, fixed to the cylinder, ball socket at its end'));
    rows += hw('B6', L('Kugelzapfen M8 mit Montagewinkel', 'Ball stud M8 with bracket'), 2 * NS_, g.tm ? L(`Punkte F auf Pos. 1, Winkel am Stufenende ${g.slots.join(', ')}`, `points F on item 1, bracket on the end of tread ${g.slots.join(', ')}`) : L('Punkte F auf Pos. 1 und 2', 'points F on items 1 and 2'));
  }
  $('cutlist').innerHTML = `<thead><tr><th>Pos</th><th>${L('Bauteil', 'Part')}</th><th>${STK()}</th><th>${L('Länge', 'Length')}</th><th>${L('Breite', 'Width')}</th><th>${L('Dicke', 'Thick.')}</th><th>${L('Zuschnitt', 'Cutting')}</th></tr></thead><tbody>${rows}</tbody>`;

  const wrap = $('cuts'); wrap.innerHTML = ''; const card = cardMaker(wrap);

  // Stringers
  ([[false, SW, g.blocks, g.strPoly], [true, SF, g.fBlocks, g.fPoly]] as const).forEach(([free, S_, blocks, poly], idx) => {
    const { SU, Lb, Wd, pts } = S_;
    const c = card(idx + 1, free ? L('Wange Freiseite', 'Outer stringer') : L('Wange Wandseite', 'Wall stringer'), 1, true);
    if (g.mod) c.svg.closest('article')!.querySelector('.qty')!.textContent = `${nb} ${L('Blöcke', 'blocks')}`;
    const fs = Lb * .016, K = sheet(c.svg, -fs * 4, Lb + fs * 3, -fs * 4.6, Wd + fs * 3.9, fs);
    K.poly(rect(0, Lb, 0, Wd), 'blank');
    if (g.mod) {
      blocks.forEach(b => K.poly(b.poly.map(SU), 'piece'));
      blocks.forEach((b, i) => { const cc = SU(centroid(b.poly)); K.text([cc[0], Math.min(Wd * .35, cc[1])], `${free ? 'F' : 'W'}${i + 1}`, { k: .8, cls: 'blklbl' }); });
      if (p.joint === 'butt') platesFor(g, free).forEach(pl => { if (pl.ok) K.poly(rect(pl.x0, pl.x1, pl.z0, pl.z1).map(SU), 'postfoot'); });
    } else K.poly(pts, 'piece');
    let HP: { i: number; a: Pt; b: Pt }[] = [];
    if (!g.ax) {
      HP = g.treads.map(tr => {
        const z = g.hingeZ(tr, free), xa = tr.x0 + p.be, xb = tr.x1 - p.be, z2 = free ? z + p.bl : z - p.bl;
        K.poly(([[xa, z], [xb, z], [xb, z2], [xa, z2]] as Poly).map(SU), 'leaf'); const a = SU([xa, z]), b = SU([xb, z]); K.line(a, b, 'hinge'); return { i: tr.i, a, b };
      });
    } else g.treads.forEach(tr => { const z = g.axleZ(tr, free); K.line(SU([tr.x0, z]), SU([tr.x1o, z]), 'axle'); });
    if (free && p.rail === 'free') g.posts.forEach(x => {
      K.poly(([[x, g.zpb(x)], [x + p.pw, g.zpb(x + p.pw)], [x + p.pw, g.fTopAt(x + p.pw)], [x, g.fTopAt(x)]] as Poly).map(SU), 'postfoot');
      const xc = x + p.pw / 2; [.3, .72].forEach(f => K.circle(SU([xc, g.zpb(xc) + (g.fTopAt(xc) - g.zpb(xc)) * f]), 6, 'bolt'));
    });
    if (!g.mod && pts.length <= 14) {
      const cu = pts.reduce((s_, q) => s_ + q[0], 0) / pts.length, cv_ = Wd / 2;
      pts.forEach((q, i) => { const dx = q[0] - cu, dy = (q[1] - cv_) * 6, l = Math.hypot(dx, dy) || 1; K.text([q[0] + dx / l * fs * .95, q[1] + dy / l * fs * .95], LBL(i), { k: .85, cls: 'vx' }); });
    }
    K.dim([0, 0], [Lb, 0], -fs * 2.5, mm(Lb)); K.dim([0, 0], [0, Wd], fs * 1.7, mm(Wd));
    if (!g.saw && !g.mod) K.cutAngles(pts, Wd);
    const ordZ = Wd + fs * .9;
    const ordPt = (q: Pt, start: boolean) => { K.line([q[0], q[1]], [q[0], ordZ], 'ordl'); K.text([q[0], ordZ + fs * .25], mm(q[0]), { k: .68, anchor: 'start', rot: -90, cls: 'ord' + (start ? '' : ' end') }); };
    K.text([0, ordZ + fs * .25], '0', { k: .68, anchor: 'start', rot: -90, cls: 'ord' }); K.line([0, Wd], [0, ordZ], 'ordl');
    if (!g.ax) HP.forEach(h => { ordPt(h.a, true); ordPt(h.b, false); });
    else g.treads.forEach(tr => ordPt(SU([tr.x0, g.axleZ(tr, free)]), true));
    if (!g.ax) { const h1 = HP[0]; K.dim([h1.a[0], 0], h1.a, -fs * 1.0, mm(h1.a[1])); K.dim([h1.b[0], 0], h1.b, -fs * 1.0, mm(h1.b[1])); }
    let gasLi = '';
    if (g.gas && !(free && g.tm)) {
      const fp = g.slots.map(i => { const sp = g.springAt(i), q = SU([sp.xs, free ? sp.zm : sp.za]); K.circle(q, 9, 'gaspt'); K.text([q[0], q[1] - fs * .9], 'F', { k: .7, cls: 'vx' }); return q; });
      gasLi = `<li>${L(`Federpunkte F (Kugelzapfen M8, Innenseite, ${free ? 'Kolbenstange' : 'Zylinder'})`, `Spring points F (ball stud M8, inner face, ${free ? 'rod' : 'cylinder'})`)}: ${fp.map(q => `U ${mm(q[0])} / V ${mm(q[1])}`).join(' · ')}.</li>`;
    }
    const edges: string[] = [];
    if (!g.saw && !g.mod) {
      const wp = poly, xEnd = free ? g.xE : g.L, under = !free && g.xU > g.L + 1; // only the outer stringer may rest on the upper floor
      for (let i = 0; i < wp.length; i++) {
        const j = (i + 1) % wp.length, a = wp[i], b = wp[j], len = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]); let name: string | null = null;
        if (Math.abs(a[1] - b[1]) < .01) name = a[1] < 1 ? L(`Bodenschnitt waagrecht, ∠ ${A}°`, `floor cut, level, ∠ ${A}°`) : under && Math.abs(a[1] - g.zU) < 1 ? L(`Anlage an der Deckenunterseite, waagrecht, ∠ ${A}°`, `against the slab underside, level, ∠ ${A}°`) : Math.abs(a[1] - p.H) < 1 && xEnd > g.L + 1 && Math.min(a[0], b[0]) >= g.L - 1 ? L(`Auflager auf der Decke, waagrecht, ∠ ${A}°`, `bearing on the upper floor, level, ∠ ${A}°`) : L(`Kopfschnitt waagrecht, ∠ ${A}°`, `head cut, level, ∠ ${A}°`);
        else if (Math.abs(a[0] - b[0]) < .01) name = a[0] < 0 ? L(`Stirnschnitt lotrecht, ∠ ${A90}°`, `front cut, plumb, ∠ ${A90}°`) : Math.abs(a[0] - g.L) < 1 && (xEnd > g.L + 1 || under) ? L(`Anschlag Deckenkante, lotrecht, ∠ ${A90}°`, `slab edge stop, plumb, ∠ ${A90}°`) : a[0] > g.L - 1 && xEnd <= g.L + 1 ? L(`Deckenanschluss lotrecht, ∠ ${A90}°`, `slab joint, plumb, ∠ ${A90}°`) : L(`Endschnitt lotrecht, ∠ ${A90}°`, `end cut, plumb, ∠ ${A90}°`);
        else { const ang = Math.abs(Math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0]) * 180 / Math.PI); if (Math.abs(ang - 90) < .6) name = L('rechtwinkelig zur Wange', 'square to the stringer'); }
        if (name) edges.push(`<li><b>${LBL(i)}–${LBL(j)}</b> ${name}, ${mm(len)} mm</li>`);
      }
    }
    const vtab = !g.mod ? `<div class="vx-wrap"><table class="vx-tbl"><thead><tr><th>${L('Punkt', 'Point')}</th><th>U</th><th>V</th></tr></thead><tbody>${pts.map((q, i) => `<tr><td class="mono">${LBL(i)}</td><td class="n">${mm(q[0])}</td><td class="n">${mm(q[1])}</td></tr>`).join('')}</tbody></table></div>` : '';
    const tabs = free ? g.fTabs : g.tabs;
    const splitLi = g.mod ? `<li>${L('Teilungen (lotrecht), U unten / oben', 'Splits (plumb), U bottom / top')}: ${tabs.map(tb => `${mm(SU([tb.x, tb.lo])[0])} / ${mm(SU([tb.x, tb.hi])[0])}`).join(' · ')}.${p.joint === 'butt' ? L(' Laschen strichliert.', ' Splice plates dashed.') : ''}</li>` : '';
    let li = '';
    if (g.ax) {
      li += `<li>${free ? L(`Knaggen hängen vorne und hinten je Stufe ${mmx(2 * E)} mm unter den Ausschnitt. Achsbohrung Ø ${mmx(p.dA)} (stramm) längs durch beide Knaggen (gestrichelt), Mitte ${mmx(E)} mm unter dem Ausschnitt und ${mmx(E)} mm hinter der Innenseite.`, `Lugs hang ${mmx(2 * E)} mm below the notch at the front and back of each step. Axle hole Ø ${mmx(p.dA)} (tight) lengthwise through both lugs (dashed), centre ${mmx(E)} mm below the notch and ${mmx(E)} mm in from the inner face.`)
        : L(`Knaggen ragen vorne und hinten je Stufe ${mmx(2 * E)} mm über den Ausschnitt, bündig mit der Stufenoberseite. Achsbohrung Ø ${mmx(p.dA)} (stramm) längs durch beide Knaggen (gestrichelt), Mitte ${mmx(E)} mm über dem Ausschnitt und ${mmx(E)} mm vor der Innenseite.`, `Lugs rise ${mmx(2 * E)} mm above the notch at the front and back of each step, flush with the top of the tread. Axle hole Ø ${mmx(p.dA)} (tight) lengthwise through both lugs (dashed), centre ${mmx(E)} mm above the notch and ${mmx(E)} mm in from the inner face.`)} ${L(`Vordere Knagge ${g.lug} mm lang, die hintere reicht bis zur nächsten Stufe (${mm(g.lug + p.f)} mm).`, `Front lug ${g.lug} mm long, the back lug runs through to the next step (${mm(g.lug + p.f)} mm).`)}</li>`;
      li += `<li>${L('Zahlen über der Wange: U der vorderen Knaggenkante je Stufe.', 'Numbers above the stringer: U of the front lug edge per step.')}</li>`;
    } else {
      const h1 = HP[0], h2 = HP[1];
      li += `<li>${g.saw ? (free ? L(`Bänder <b>unter</b> der Freiwange: Bandachse (grüne Linie) = Unterkante des Ausschnitts = Oberkante der Stufe. Ein Lappen ${mm(p.bl)} mm nach oben an der Innenseite, der andere liegt auf der Stufe.`, `Hinges <b>under</b> the outer stringer: hinge axis (green line) = bottom edge of the notch = top of the tread. One leaf ${mm(p.bl)} mm upward on the inner face, the other lies on the tread.`)
        : L(`Bänder <b>auf</b> der Wandwange: Bandachse (grüne Linie) = Oberkante des Ausschnitts = Unterkante der Stufe. Ein Lappen ${mm(p.bl)} mm nach unten an der Innenseite, der andere unter der Stufe. Geklappt liegen beide Lappen flach in der Ebene.`, `Hinges <b>on top of</b> the wall stringer: hinge axis (green line) = top edge of the notch = underside of the tread. One leaf ${mm(p.bl)} mm downward on the inner face, the other under the tread. Folded, both leaves lie flat in one plane.`))
        : L(`Scharniere an der <b>Innenseite</b>: Bandachse (grüne Linie) = ${free ? 'Unterkante' : 'Oberkante'} der Stufe, waagrecht, ∠ ${A}° zur Längskante. Lappen (grüne Fläche) ${mm(p.bl)} mm ${free ? 'nach oben' : 'nach unten'}.`, `Hinges on the <b>inner face</b>: hinge axis (green line) = ${free ? 'bottom' : 'top'} edge of the tread, level, ∠ ${A}° to the long edge. Leaf (green area) ${mm(p.bl)} mm ${free ? 'upward' : 'downward'}.`)}</li>`;
      li += `<li>${L(`Länge je Band ${mm(g.hl)} mm, ${mm(p.be)} mm von Stufenvorder- und Hinterkante. Achse am Bandanfang V ${mm(h1.a[1])}, am Bandende V ${mm(h1.b[1])}.`, `Each hinge ${mm(g.hl)} mm long, ${mm(p.be)} mm from tread front and back. Axis at hinge start V ${mm(h1.a[1])}, at hinge end V ${mm(h1.b[1])}.`)}</li>`;
      li += `<li>${L(`Zahlen über der Wange: U ab linkem Rohteilende, <b>dunkel</b> = Bandanfang, <b>grau</b> = Bandende.${h2 ? ` Teilung von Bandanfang zu Bandanfang ${d1(Math.hypot(g.a, g.s))} mm.` : ''}`, `Numbers above the stringer: U from the left end of the blank, <b>dark</b> = hinge start, <b>grey</b> = hinge end.${h2 ? ` Pitch from hinge start to hinge start ${d1(Math.hypot(g.a, g.s))} mm.` : ''}`)}</li>`;
    }
    if (free && p.rail === 'free') li += `<li>${L(`${k} Pfosten außen (strichliert), je 2 Bohrungen Ø 11 für M10, Pfostenteilung waagrecht ${mm(g.postSpacing)} mm.`, `${k} posts outside (dashed), 2 holes Ø 11 each for M10, horizontal post spacing ${mm(g.postSpacing)} mm.`)}</li>`;
    if (free && !g.saw) li += `<li>${L('Spiegelbildlich zu Pos. 1 anreißen: Bänder auf der zur Wand gewandten Seite.', 'Mark out as a mirror image of item 1: hinges on the side facing the wall.')}</li>`;
    if (free && g.saw) li += `<li>${L('Die Freiwange liegt über den Stufen.', 'The outer stringer sits above the treads.')}</li>`;
    if (!free) li += `<li>${L(`Mit ${anchors} Schwerlastankern an der Wand befestigen, Wange bleibt beim Klappen fest.`, `Fix to the wall with ${anchors} heavy-duty anchors; the stringer stays put when folding.`)}${g.xU > g.L + 1 ? L(` Oben läuft sie ${mm(g.xU - g.L)} mm unter die Decke bis an die Deckenunterseite, dort ebenfalls befestigen.`, ` At the top it runs ${mm(g.xU - g.L)} mm on under the slab up to its underside; fix it there too.`) : p.endT === 'rest' ? L(' Oben endet sie an der Deckenkante.', ' At the top it ends at the slab edge.') : ''}</li>`;
    if (free && p.endT === 'rest') li += `<li>${L(`Liegt oben ${mm(p.oT)} mm auf der Decke auf${p.cutT === 'heel' ? `, lotrechtes Ende ${mm(p.hE)} mm hoch` : ''}. Nicht verschrauben: die Freiwange hebt sich beim Klappen ab.`, `Bears ${mm(p.oT)} mm on the upper floor at the top${p.cutT === 'heel' ? `, plumb end ${mm(p.hE)} mm high` : ''}. Do not screw it down: the outer stringer lifts off when folding.`)}</li>`;
    if (g.saw) { const hF = g.faceB[free ? 1 : 0], xF = Math.min(...poly.map(q => q[0])); li += `<li>${hF > .5 ? L(`Unten lotrechter Schnitt ${mm(-xF)} mm vor der 1. Stufe, Stirnseite ${mm(hF)} mm hoch, dazu Bodenschnitt.`, `At the bottom a plumb cut ${mm(-xF)} mm before the 1st riser, end face ${mm(hF)} mm high, plus a floor cut.`) : L(`Unten läuft die Wange spitz auf den Boden aus, ${mm(-xF)} mm vor der 1. Stufe.`, `At the bottom the stringer runs out to a point on the floor, ${mm(-xF)} mm before the 1st riser.`)}</li>`; }
    c.notes.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:8px 28px">${vtab}<ul style="flex:1 1 320px">${edges.join('')}${splitLi}${gasLi}${li}</ul></div>`;
  });

  // Tread
  {
    const c = card(3, L('Stufe', 'Tread'), g.n - 1, false), u0 = g.ax ? -(2 * E + 2) : 0, u1 = g.lt + (g.ax ? 2 * E + 2 : 0), fs = Math.max(u1 - u0, D) * .04;
    const K = sheet(c.svg, u0 - fs * 4, u1 + fs * 4.6, -fs * 3.6, D + fs * 2.4, fs);
    K.poly(rect(0, g.lt, 0, D), 'piece');
    if (g.ax) {
      K.poly(rect(u0, 0, g.lug + 3, D - g.lug - 3), 'piece'); K.poly(rect(g.lt, u1, g.lug + 3, D - g.lug - 3), 'piece');
      K.line([-(E + 2), -fs * .4], [-(E + 2), D + fs * .4], 'axle'); K.line([g.lt + E + 2, -fs * .4], [g.lt + E + 2, D + fs * .4], 'axle');
      K.dim([u0, D - g.lug - 3], [0, D - g.lug - 3], fs * 1.2, mm(2 * E + 2)); K.dim([u0, g.lug + 3], [u0, D - g.lug - 3], fs * 1.4, mm(g.D - 2 * g.lug - 6));
    } else {
      K.line([0, p.be], [0, D - p.be], 'hinge'); K.line([g.lt, p.be], [g.lt, D - p.be], 'hinge');
      K.dim([g.lt, 0], [g.lt, p.be], -fs * 1.4, mm(p.be)); K.dim([g.lt, p.be], [g.lt, D - p.be], -fs * 2.9, mm(g.hl));
    }
    K.text([g.lt * .5, D * .5], L('Draufsicht', 'Top view'), { k: .85, cls: 'muted' });
    const lw = g.ax ? L('Zapfen unten · Wandseite', 'tenon at bottom · wall side') : g.saw ? L('Band unten · Wandseite', 'hinge below · wall side') : L('Band oben · Wandseite', 'hinge on top · wall side');
    const lf = g.ax ? L('Zapfen oben · Freiseite', 'tenon on top · outer side') : g.saw ? L('Band oben · Freiseite', 'hinge on top · outer side') : L('Band unten · Freiseite', 'hinge below · outer side');
    K.text([u0 + fs * .5, D + fs * .9], lw, { k: .72, anchor: 'start' }); K.text([u1 - fs * .5, D + fs * .9], lf, { k: .72, anchor: 'end' });
    K.dim([0, 0], [g.lt, 0], -fs * 1.9, `${mm(g.lt)} · ${L('Vorderkante', 'front edge')}`); K.dim([u0, 0], [u0, D], fs * (g.ax ? 2.8 : 1.6), mm(D));
    const sl = g.gas ? `<li>${L(`Stufe ${g.slots.join(', ')} ist ${mm(g.sw - p.f)} mm kürzer (Tiefe ${mm(D2_)} mm, Pos. 3a): dahinter liegt das Federfach.`, `Tread ${g.slots.join(', ')} is ${mm(g.sw - p.f)} mm shorter (depth ${mm(D2_)} mm, item 3a): the spring bay sits behind it.`)}</li>` : '';
    c.notes.innerHTML = `<ul><li>${L(`Länge ${mm(g.lt)} = lichte Breite ${mm(g.c)} − 2 × 2 mm Spiel${g.ax ? `, dazu beidseitig Zapfen, gesamt ${mm(tLen)}` : ''}. Tiefe = Auftritt ${mm(g.a)} − Fuge ${mm(p.f)}.`, `Length ${mm(g.lt)} = clear width ${mm(g.c)} − 2 × 2 mm play${g.ax ? `, plus tenons both ends, ${mm(tLen)} overall` : ''}. Depth = going ${mm(g.a)} − gap ${mm(p.f)}.`)}</li>
      ${g.saw ? `<li>${L(`Aus derselben Platte wie die Wangen, ${mm(p.t)} mm dick. Geklappt füllt die Stufe den Ausschnitt zwischen den Wangen, alles liegt in einer Ebene.`, `From the same sheet as the stringers, ${mm(p.t)} mm thick. Folded, the tread fills the gap between the stringers and everything lies in one plane.`)}</li>` : ''}
      ${g.ax ? `<li>${L(`Zapfen beidseitig über die ganze Stufendicke, Enden rund mit R ${mmx(E)}. Bohrung Ø ${mmx(g.boreT)} ${p.dL > 0 ? 'für die Gleitlager ' : ''}in der Mitte der Rundung (grau).`, `Tenons at both ends over the full tread thickness, ends rounded R ${mmx(E)}. Bore Ø ${mmx(g.boreT)} ${p.dL > 0 ? 'for the plain bearings ' : ''}in the centre of the rounding (grey).`)}</li>`
        : g.saw ? `<li>${L('Wandseite: Band an der Unterseite. Freiseite: Band an der Oberseite. Umgekehrt als bei geraden Wangen.', 'Wall side: hinge on the underside. Outer side: hinge on top. The opposite of straight stringers.')}</li>`
        : `<li>${L('Wandseite: Band an der Oberseite. Freiseite: Band an der Unterseite. So legt sich die Stufe an die Wandwange und die Freiwange kommt daneben zu liegen.', 'Wall side: hinge on top. Outer side: hinge underneath. The tread then folds against the wall stringer and the outer stringer comes to rest beside it.')}</li>`}${sl}</ul>`;
  }

  // Hinge / axle detail
  if (!g.ax) {
    const c = card('B1', L('Scharnier', 'Hinge'), 2 * (g.n - 1), false), gap = D * .4, fs = (2 * D + gap) * .028, o2 = D + gap;
    const K = sheet(c.svg, -fs * 3.2, 2 * D + gap + fs * 3.4, -fs * 3.6, p.d + fs * 4.4, fs);
    ([[0, false, L('Stirnseite Wandseite', 'End face, wall side')], [o2, true, L('Stirnseite Freiseite', 'End face, outer side')]] as const).forEach(([ox, fr, title]) => {
      K.poly(rect(ox, ox + D, 0, p.d), 'piece');
      const atTop = g.saw ? fr : !fr, za = atTop ? p.d : 0;
      if (g.saw) K.poly(rect(ox + p.be, ox + D - p.be, atTop ? p.d : -3, atTop ? p.d + 3 : 0), 'leaf');
      else { const z0 = atTop ? Math.max(0, p.d - p.bl) : 0, z1 = atTop ? p.d : Math.min(p.d, p.bl); K.poly(rect(ox + p.be, ox + D - p.be, z0, z1), 'leaf'); K.dim([ox + D, z0], [ox + D, z1], -fs * 1.1, mm(z1 - z0)); }
      K.line([ox + p.be, za], [ox + D - p.be, za], 'hinge');
      K.text([ox + D / 2, p.d + fs * 3.5], title, { k: .8 });
      K.dim([ox + p.be, 0], [ox + D - p.be, 0], -fs * 1.5, mm(g.hl)); K.dim([ox, p.d], [ox + p.be, p.d], fs * 1.2, mm(p.be));
    });
    K.dim([0, 0], [0, p.d], fs * 1.2, mm(p.d));
    const tot = `${2 * (g.n - 1 - NS_)} ${L('Stück à', 'pieces of')} ${mm(g.hl)} mm${NS_ ? L(` und ${2 * NS_} Stück à ${mm(hl2)} mm`, ` and ${2 * NS_} pieces of ${mm(hl2)} mm`) : ''}, ${L('zusammen', 'in total')} ${d2((2 * (g.n - 1 - NS_) * g.hl + 2 * NS_ * hl2) / 1000)} m. ${L('Lappenbreite', 'Leaf width')} ${mm(p.bl)} mm. ${L('Links liegt die Vorderkante.', 'The front edge is on the left.')}`;
    c.notes.innerHTML = g.saw ? `<ul><li>${tot}</li>
      <li>${L('<b>Wandseite:</b> Bandrolle an der Unterkante der Stufe, auf der Oberkante des Ausschnitts. Ein Lappen unter der Stufe, einer innen an der Wandwange. Ausgeklappt steht das Band 90° offen, geklappt 180° flach.', '<b>Wall side:</b> knuckle at the bottom edge of the tread, on the top edge of the notch. One leaf under the tread, one on the inner face of the wall stringer. Unfolded the hinge is open 90°, folded it lies flat at 180°.')}</li>
      <li>${L('<b>Freiseite:</b> Bandrolle an der Oberkante der Stufe, an der Unterkante der Freiwange. Ein Lappen auf der Stufe, einer innen an der Freiwange.', '<b>Outer side:</b> knuckle at the top edge of the tread, at the bottom edge of the outer stringer. One leaf on the tread, one on the inner face of the outer stringer.')}</li>
      <li>${L('Montage: Wangen und Stufen geklappt flach auf den Boden legen, wie aus der Platte geschnitten, und die Bänder in dieser Lage anschlagen.', 'Assembly: lay stringers and treads flat on the floor in the folded layout, as cut from the sheet, and fit the hinges in that position.')}</li></ul>`
      : `<ul><li>${tot}</li>
      <li>${L('<b>Wandseite:</b> ein Lappen auf der Stufenstirn, einer auf der Innenseite der Wandwange. Bandrolle bündig mit der Stufenoberseite, beide Lappen zeigen nach unten.', '<b>Wall side:</b> one leaf on the tread end, one on the inner face of the wall stringer. Knuckle flush with the top of the tread, both leaves point down.')}</li>
      <li>${L('<b>Freiseite:</b> ein Lappen auf der Stufenstirn, einer auf der Freiwange. Bandrolle bündig mit der Stufenunterseite, beide Lappen zeigen nach oben.', '<b>Outer side:</b> one leaf on the tread end, one on the outer stringer. Knuckle flush with the underside of the tread, both leaves point up.')}</li>
      <li>${L(`Montage: zuerst alle Stufen an die Wandwange, dann die Freiwange mit Abstandsleisten (lichte Breite ${mm(g.c)} mm) anlegen und anschlagen.`, `Assembly: first hang all treads on the wall stringer, then set the outer stringer against spacer battens (clear width ${mm(g.c)} mm) and fix the hinges.`)}</li></ul>`;
  } else {
    const c = card('B7', L('Achse, Knaggen und Zapfen', 'Axle, lugs and tenon'), 2 * (g.n - 1), false);
    const tt = p.t, dd = p.d, gapX = Math.max(140, tt * 3), ox = tt + 120 + gapX, W2 = ox + D, fs = W2 * .026;
    const K = sheet(c.svg, -fs * 2.5, W2 + fs * 2.5, -80 - fs * 4.4, dd + fs * 3.2, fs);
    K.poly(rect(0, tt, -80, 0), 'stringer'); K.poly(rect(0, tt, 0, 2 * E), 'behind');
    K.poly(rect(tt + 2, tt + 120, 0, dd), 'piece'); K.poly(tenonPts(tt + 2, [tt - E, E], E, -1), 'leaf'); K.circle([tt - E, E], g.boreT / 2, 'bolt'); K.circle([tt - E, E], p.dA / 2, 'axlept');
    K.dim([tt - E, dd], [tt, dd], fs * 1.1, mmx(E)); K.dim([tt + 120, 0], [tt + 120, 2 * E], -fs * 1.1, mmx(2 * E)); K.dim([0, -80], [tt, -80], -fs * 1.0, mm(tt));
    K.text([tt / 2, -80 - fs * 3.3], L('Wandwange', 'wall stringer'), { k: .7, cls: 'muted' }); K.text([tt + 80, dd * .7], L('Stufe', 'tread'), { k: .7, cls: 'muted' });
    K.poly(rect(ox, ox + D, 0, dd), 'piece');
    K.poly(rect(ox, ox + g.lug, -30, 2 * E), 'stringer'); K.poly(rect(ox + D - g.lug, ox + D + p.f, -30, 2 * E), 'stringer');
    K.poly(rect(ox + g.lug + 3, ox + D - g.lug - 3, 0, 2 * E), 'leaf'); K.line([ox - 3, E], [ox + D + 3, E], 'axle');
    K.dim([ox, dd], [ox + g.lug, dd], fs * 1.1, mm(g.lug)); K.dim([ox + g.lug + 3, dd], [ox + D - g.lug - 3, dd], fs * 1.1, mm(g.D - 2 * g.lug - 6)); K.dim([ox, -30], [ox + D, -30], -fs * 1.4, mm(D));
    K.text([ox + D / 2, dd * .72], L('Ansicht von der Wand', 'seen from the wall'), { k: .7, cls: 'muted' });
    const brg = p.dL > 0;
    c.notes.innerHTML = `<ul><li>${L(`Je Stufe zwei Achsen Ø ${mmx(p.dA)} mm, ${mm(D + 6)} mm lang: eine in der Wandwange, eine in der Freiwange. Gezeigt ist die Wandseite.`, `Two axles Ø ${mmx(p.dA)} mm, ${mm(D + 6)} mm long per tread: one in the wall stringer, one in the outer stringer. The wall side is shown.`)}</li>
      <li>${L(`Der Zapfen ist das ganze Stufenende (${mmx(2 * E)} mm), rund mit R ${mmx(E)} um die Achse. Achsmitte in der Mitte der Stufendicke, ${mmx(E)} mm vor der Innenseite der Wange. Die Knaggen ragen ${mmx(2 * E)} mm über den Ausschnitt, bündig mit der Stufenoberseite.`, `The tenon is the whole tread end (${mmx(2 * E)} mm), rounded R ${mmx(E)} around the axle. The axle sits in the middle of the tread thickness, ${mmx(E)} mm in from the stringer's inner face. The lugs rise ${mmx(2 * E)} mm above the notch, flush with the top of the tread.`)}</li>
      <li>${L('Freiseite gleich, Knaggen hängen unter der Freiwange. Beide Achsen liegen auf gleicher Höhe, die Stufen drehen frei und liegen geklappt in der Ebene der Wangen.', 'Outer side the same, with the lugs hanging below the outer stringer. Both axles are at the same height; the treads turn freely and lie in the stringer plane when folded.')}</li>
      <li>${brg ? L(`Knaggen Ø ${mmx(p.dA)} bohren, Achse stramm. Zapfen Ø ${mmx(g.boreT)} bohren (grau) und von beiden Seiten ein Gleitlager mit Bund einpressen, Bund zur Knagge: der Spalt von 3 mm nimmt ihn auf. Achse mit Sicherungsringen sichern.`, `Drill the lugs Ø ${mmx(p.dA)}, axle a tight fit. Drill the tenon Ø ${mmx(g.boreT)} (grey) and press a flanged plain bearing in from each end, flange towards the lug: the 3 mm gap takes it. Secure the axle with retaining rings.`)
        : L(`Knaggen Ø ${mmx(p.dA)} bohren, Achse stramm. Zapfen Ø ${mmx(g.boreT)} bohren, damit er auf der Achse dreht. Achse mit Sicherungsringen sichern.`, `Drill the lugs Ø ${mmx(p.dA)}, axle a tight fit. Drill the tenon Ø ${mmx(g.boreT)} so it turns on the axle. Secure the axle with retaining rings.`)}</li></ul>`;
  }

  // Gas spring
  if (g.gas) {
    const c = card('B5', L('Gasdruckfeder', 'Gas spring'), NS_, false), j = g.slots[0], sp = g.springAt(j), o = sp.za, tr = g.treads[j - 1], P = g.pwOf(tr);
    const zb = g.zbot(sp.xs) - o, zt = g.topAt(sp.xs) - o, fb = g.fBotAt(sp.xs) - o, ft = g.fTopAt(sp.xs) - o, [fy, fz] = g.delta(Math.PI / 2);
    const at = (th: number): Pt => { const v = g.springVec(th); return [sp.A[0] + v[0], v[1]]; };
    const A_: Pt = [sp.A[0], 0], B0 = at(0), B9 = at(Math.PI / 2), Pr: Pt = [P[0], P[1] - o];
    // tm: only the wall side, the tread cut off a little past the rod point
    const yR = g.tm ? Math.min(p.W, B0[0] + 140) : p.W, tread: Poly = rect(p.t + 2, Math.min(p.t + 2 + g.lt, yR), tr.ztop - p.d - o, tr.ztop - o);
    const zmax = g.tm ? Math.max(zt, B9[1], Pr[1] + yR - Pr[0]) + 60 : Math.max(zt, ft + fz, B9[1]) + 60, zmin = Math.min(zb, g.tm ? 0 : fb, 0) - 60;
    const fs = Math.max(yR, zmax - zmin) * .032, K = sheet(c.svg, -fs * 3.6, yR + fs * 3.6, zmin - fs * 1.5, zmax + fs * .5, fs);
    K.poly(rect(0, p.t, zb, zt), 'stringer');
    if (!g.tm) { K.poly(rect(p.W - p.t, p.W, fb, ft), 'stringer'); K.poly(rect(p.W - p.t + fy, p.W + fy, fb + fz, ft + fz), 'ghost'); }
    if (g.tm) { K.poly(tread, 'behind'); K.poly(tread.map(([y, z]): Pt => [Pr[0] - (z - Pr[1]), Pr[1] + (y - Pr[0])]), 'ghost'); K.circle(Pr, fs * .25, 'hingept'); }
    const Lbb = Math.max(60, g.L0 - 90), Bb: Pt = [A_[0] + (B0[0] - A_[0]) / g.L0 * Lbb, (B0[1] - A_[1]) / g.L0 * Lbb];
    K.line(A_, Bb, 'gasbody'); K.line(Bb, B0, 'gasrod'); K.line(A_, B9, 'path');
    [A_, B0, B9].forEach(q => K.circle(q, fs * .22, 'gaspt'));
    K.dim(A_, B0, -fs * 1.4, `${mm(g.L0)} ${L('eingefahren', 'retracted')}`); K.dim(A_, B9, fs * 1.4, `${mm(g.L90)} ${L('ausgefahren', 'extended')}`);
    if (g.tm) { K.dim([Pr[0], B0[1]], B0, -fs * 1.6, mm(B0[0] - Pr[0])); K.dim(A_, [A_[0], Pr[1]], fs * .9, mm(Pr[1])); }
    else { K.dim([B0[0], 0], B0, -fs * 1.3, mm(g.e2)); K.dim([A_[0], zb], [A_[0], 0], -fs * .9, '40'); }
    K.text([p.t / 2, zt + fs * .8], L('Wandwange', 'wall stringer'), { k: .72 });
    if (g.tm) K.text([(p.t + yR) / 2, tr.ztop - o + fs * .6], L(`Stufe ${j}`, `tread ${j}`), { k: .72 });
    else K.text([p.W - p.t / 2, ft + fs * .8], L('Freiwange', 'outer stringer'), { k: .72 });
    const where = g.tm ? L(`Lage: im ${mm(g.sw)} mm breiten Federfach hinter Stufe ${g.slots.join(' und ')}. Zylinder an der Wandwange ${mm(g.gdE)} mm unter der Drehachse, Kolbenstange an einem Winkel am Stufenende, ${mm(B0[0] - Pr[0])} mm von der Drehachse in Stufenmitte. Die Feder dreht mit der Stufe, die Kraft geht über deren Bänder.`, `Position: in the ${mm(g.sw)} mm spring bay behind tread ${g.slots.join(' and ')}. Cylinder on the wall stringer ${mm(g.gdE)} mm below the pivot, rod on a bracket at the end of the tread, ${mm(B0[0] - Pr[0])} mm from the pivot at mid-thickness. The force goes through that tread's hinges.`)
      : L(`Lage: im ${mm(g.sw)} mm breiten Federfach hinter Stufe ${g.slots.join(' und ')}. Zylinder an der Wandwange 40 mm über deren Unterkante, Kolbenstange an der Freiwange ${mm(g.e2)} mm höher.`, `Position: in the ${mm(g.sw)} mm spring bay behind tread ${g.slots.join(' and ')}. Cylinder on the wall stringer 40 mm above its bottom edge, rod on the outer stringer ${mm(g.e2)} mm higher.`);
    const extLi = !g.cat ? L(`Lange Federn sind schwer zu bekommen: eine Feder mit Hub ≥ ${mm(g.stroke + 10)} mm und eine starre Verlängerung (Stahlrohr fest am Zylinder) tun es auch. Katalogwerte eintragen, dann rechnet der Planer die Verlängerung.`, `Long springs are hard to find: a spring with stroke ≥ ${mm(g.stroke + 10)} mm plus a rigid extension (steel tube fixed to the cylinder) works too. Enter the catalogue values and the planner works out the extension.`)
      : g.ext >= 0 && g.reserve >= 0 ? L(`Gewählte Feder: Hub ${mm(p.gS)} mm, eingefahren ${mm(p.gR)} mm. Starre Verlängerung <b>${mm(g.ext)} mm</b> fest am Zylinder, Kugelpfanne am Ende. 10 mm Reserve ausgeklappt, ${mm(g.reserve)} mm geklappt.`, `Chosen spring: stroke ${mm(p.gS)} mm, retracted ${mm(p.gR)} mm. Rigid extension <b>${mm(g.ext)} mm</b> fixed to the cylinder, ball socket at its end. 10 mm to spare unfolded, ${mm(g.reserve)} mm folded.`)
      : L(`Gewählte Feder passt nicht (Hub ${mm(p.gS)}, eingefahren ${mm(p.gR)} mm): siehe Prüfungen.`, `Chosen spring does not fit (stroke ${mm(p.gS)}, retracted ${mm(p.gR)} mm): see the checks.`);
    c.notes.innerHTML = `<ul><li>${L(`${NS_} Stück, Ausschubkraft P1 ≈ <b>${mm(g.P1)} N</b> je Feder. Gerechnet mit Progression 1,3 und 90 % des Gewichts bis 60°: ausgeklappt bleibt die Stiege liegen, kurz vor der geklappten Lage drücken die Federn sie selbst hoch. Dort verriegeln.`, `${NS_} pieces, extension force P1 ≈ <b>${mm(g.P1)} N</b> each. Sized with progression 1.3 and 90 % of the weight up to 60°: unfolded the stair stays down, shortly before the folded position the springs push it up by themselves. Lock it there.`)}</li>
      <li>${L(`Einbaulänge Mitte Kugelpfanne zu Mitte Kugelpfanne: eingefahren ${mm(g.L0)} mm (Stiege ausgeklappt), ausgefahren ${mm(g.L90)} mm (geklappt). Hub mind. ${mm(g.stroke)} mm.`, `Installed length socket centre to socket centre: retracted ${mm(g.L0)} mm (stair unfolded), extended ${mm(g.L90)} mm (folded). Stroke at least ${mm(g.stroke)} mm.`)}</li>
      <li>${where}</li><li class="added">${extLi}</li>
      <li>${L(`Hebekraft max. ohne Federn ${mm(g.handMaxNo)} N, mit Federn ${mm(g.handMaxGas)} N.`, `Max. lifting force without springs ${mm(g.handMaxNo)} N, with springs ${mm(g.handMaxGas)} N.`)}</li></ul>`;
  }

  // Post
  if (p.rail === 'free') {
    const c = card(5, L('Pfosten', 'Post'), k, false), t = g.ta, pw = p.pw, Lp = g.Lp, fs = postRaw * .032;
    const ptsP: Poly = [[0, pw], [pw * t, 0], [pw * t + Lp, 0], [Lp, pw]];
    const K = sheet(c.svg, -fs * 3, postRaw + fs * 3.6, -fs * 3.6, pw + fs * 3, fs);
    K.poly(rect(0, postRaw, 0, pw), 'blank'); K.poly(ptsP, 'piece'); K.cutAngles(ptsP, pw);
    const ov = Math.max(40, Math.min(...g.posts.map(x => Math.min(g.fTopAt(x), g.fTopAt(x + p.pw)) - g.zpb(x + p.pw / 2)))); [.3, .72].forEach(f => K.circle([ov * f + pw * t / 2, pw / 2], 6, 'bolt'));
    K.dim([0, pw], [Lp, pw], fs * 1.4, mm(Lp)); K.dim([0, 0], [postRaw, 0], -fs * 2, mm(postRaw)); K.dim([postRaw, 0], [postRaw, pw], -fs * 1.4, mm(pw));
    K.text([fs * 1.1, -fs * .9], L('unten', 'bottom'), { k: .75, cls: 'muted', anchor: 'start' }); K.text([postRaw - fs * .6, pw + fs * .9], L('oben', 'top'), { k: .75, cls: 'muted', anchor: 'end' });
    c.notes.innerHTML = `<ul><li>${L(`Beide Schnitte parallel, ∠ ${A90}° zur Längskante (folgen der Stiegenneigung ${A}°).`, `Both cuts parallel, ∠ ${A90}° to the long edge (they follow the stair pitch ${A}°).`)}</li><li>${L(`Unten mind. ${mm(ov)} mm Überdeckung mit der Freiwange, Bohrungen Ø 11 auf Mitte.`, `At least ${mm(ov)} mm overlap with the outer stringer at the bottom, Ø 11 holes on the centre line.`)}</li><li>${L('Oben Handlauf aufschrauben.', 'Screw the handrail on top.')}</li></ul>`;
  }

  // Handrail
  if (p.rail !== 'off') {
    const c = card(4, L('Handlauf', 'Handrail'), 1, true), ptsR = g.railPoly!.map(RU!), fs = Lr * .016;
    const K = sheet(c.svg, -fs * 3, Lr + fs * 3, -fs * 4.2, p.hh + fs * 3.4, fs);
    K.poly(rect(0, Lr, 0, p.hh), 'blank'); K.poly(ptsR, 'piece'); K.cutAngles(ptsR, p.hh);
    const marks = (p.rail === 'free' ? g.posts.map(x => x + p.pw / 2) : g.brackets).map(xc => RU!([xc, g.zpt(xc)])[0]);
    marks.forEach(u => K.line([u, -fs * .5], [u, p.hh + fs * .5], 'mark'));
    K.dim(ptsR[1], ptsR[2], fs * 1.5, mm(LrEdge)); K.dim([0, 0], [Lr, 0], -fs * 2.4, mm(Lr));
    c.notes.innerHTML = `<ul><li>${L(`Beide Enden lotrecht, ∠ ${A90}° zur Längskante. Kantenlänge ${mm(LrEdge)} mm, Rohlänge ${mm(Lr)} mm.`, `Both ends plumb, ∠ ${A90}° to the long edge. Edge length ${mm(LrEdge)} mm, blank length ${mm(Lr)} mm.`)}</li>
      <li>${p.rail === 'free' ? L('Pfostenmitten', 'Post centres') : L('Haltermitten', 'Bracket centres')} (${L('grün', 'green')}) ${L('ab linkem Ende unten', 'from the left end, bottom')}: ${marks.map(m => mm(m)).join(' · ')} mm.</li>
      <li>${p.rail === 'free' ? L(`Handlauf und Pfosten heben sich beim Klappen mit der Freiwange um ${mm(g.lift)} mm und rücken an die Wand.`, `Handrail and posts lift ${mm(g.lift)} mm with the outer stringer when folding and move toward the wall.`)
        : L(`Fest an der Wand, Innenkante ${mm(p.gapW)} mm vor der Wand. ${g.brackets.length} Halter.`, `Fixed to the wall, inner face ${mm(p.gapW)} mm off the wall. ${g.brackets.length} brackets.`)}</li></ul>`;
  }
}

/* ---------- Blocks ---------- */
function jointNote(g: Geom) {
  const p = g.p, tb = g.tabs[0] || g.fTabs[0]; if (!tb) return '';
  if (p.joint === 'dove') return L(`Schwalbenschwanz: Hals ${mm(2 * tb.w2)} mm, außen ${mm(2 * tb.w3)} mm, ${mm(tb.ln)} mm lang. Nur gerade Schnitte: Stichsäge oder Handsäge und Stemmeisen.`, `Dovetail: neck ${mm(2 * tb.w2)} mm, outer ${mm(2 * tb.w3)} mm, ${mm(tb.ln)} mm long. Straight cuts only: jigsaw or hand saw and chisel.`);
  if (p.joint === 'tenon') return L(`Rechteckzapfen ${mm(2 * tb.w2)} × ${mm(tb.ln)} mm. Nur gerade Schnitte. Der Zapfen hält nicht von selbst: verleimen und mit zwei Dübeln oder Schrauben quer sichern.`, `Square tenon ${mm(2 * tb.w2)} × ${mm(tb.ln)} mm. Straight cuts only. The tenon does not lock by itself: glue it and secure with two cross dowels or screws.`);
  if (p.joint === 'butt') return L(`Gerader Stoß, nur ein lotrechter Schnitt. Lasche aus 18 mm Multiplex, ${mm(tb.pl)} mm lang, über den Stoß leimen und mit 8 Schrauben setzen: an der Wandwange innen unter den ${g.ax ? 'Knaggen' : 'Bändern'}, an der Freiwange außen.`, `Butt joint, just one plumb cut. Splice plate of 18 mm plywood, ${mm(tb.pl)} mm long, glued across the joint with 8 screws: on the inside of the wall stringer below the ${g.ax ? 'lugs' : 'hinges'}, on the outside of the outer stringer.`);
  return L(`Puzzle-Zapfen: Hals ${mm(2 * tb.w2)} mm, Kopf Ø ${mm(2 * tb.rh)} mm. Am besten mit Fräse oder Oberfräse nach Schablone, Stichsäge geht mit Geduld. Spielfrei fräsen, verleimen, zwei Schrauben quer.`, `Puzzle tab: neck ${mm(2 * tb.w2)} mm, head Ø ${mm(2 * tb.rh)} mm. Best on a CNC or with a router and template; a jigsaw works with patience. Mill to a snug fit, glue, two cross screws.`);
}
interface Feat { c: string; pts: Poly }
interface Group { sig: string; pre: string; free: boolean; nm: string; loc: Poly; feats: Feat[]; Wd: number; len: number; ids: number[]; lab?: string }
export function renderBlocks(g: Geom) {
  const p = g.p, sec = $('blk-sec'); sec.hidden = !g.mod; if (!g.mod) return;
  const sides = [['W', false, L('Wandwange', 'Wall stringer'), g.blocks, g.SUw, g.Wd], ['F', true, L('Freiwange', 'Outer stringer'), g.fBlocks, g.SUf, g.WdF]] as const;
  const groups: Group[] = [];
  sides.forEach(([pre, free, nm, blocks, SU, Wd]) => {
    const plates = p.joint === 'butt' ? platesFor(g, free) : [];
    blocks.forEach((b, bi) => {
      const P = b.poly.map(SU), u0 = Math.min(...P.map(q => q[0])), loc = P.map((q): Pt => [q[0] - u0, q[1]]), T_ = (q: Pt): Pt => { const r = SU(q); return [r[0] - u0, r[1]]; };
      const inB = (x: number) => x > b.lo && x < b.hi, feats: Feat[] = [];
      g.treads.forEach(tr => {
        if (!inB((tr.x0 + tr.x1) / 2)) return;
        if (!g.ax) { const z = g.hingeZ(tr, free), xa = tr.x0 + p.be, xb = tr.x1 - p.be, z2 = free ? z + p.bl : z - p.bl; feats.push({ c: 'leaf', pts: ([[xa, z], [xb, z], [xb, z2], [xa, z2]] as Poly).map(T_) }, { c: 'hinge', pts: ([[xa, z], [xb, z]] as Poly).map(T_) }); }
        else { const z = g.axleZ(tr, free); feats.push({ c: 'axle', pts: ([[tr.x0, z], [tr.x1o, z]] as Poly).map(T_) }); }
      });
      if (free && p.rail === 'free') g.posts.forEach(x => { if (inB(x + p.pw / 2)) feats.push({ c: 'postfoot', pts: ([[x, g.zpb(x)], [x + p.pw, g.zpb(x + p.pw)], [x + p.pw, g.fTopAt(x + p.pw)], [x, g.fTopAt(x)]] as Poly).map(T_) }); });
      if (g.gas && !(free && g.tm)) g.slots.forEach(i => { const sp = g.springAt(i); if (inB(sp.xs)) feats.push({ c: 'gaspt', pts: [T_([sp.xs, free ? sp.zm : sp.za])] }); });
      plates.forEach(pl => { if (!pl.ok) return; const xa = Math.max(pl.x0, b.lo), xb = Math.min(pl.x1, b.hi); if (xb - xa > 5) feats.push({ c: 'postfoot', pts: rect(xa, xb, pl.z0, pl.z1).map(T_) }); });
      const r = (q: Pt) => Math.round(q[0]) + ',' + Math.round(q[1]);
      const sig = pre + '|' + loc.map(r).join(';') + '|' + feats.map(f => f.c + ':' + f.pts.map(r).join(';')).join('|');
      let gr = groups.find(x => x.sig === sig);
      if (!gr) { gr = { sig, pre, free, nm, loc, feats, Wd, len: Math.max(...loc.map(q => q[0])), ids: [] }; groups.push(gr); }
      gr.ids.push(bi + 1);
    });
  });
  const cnt: Record<string, number> = {}; groups.forEach(gr => { cnt[gr.pre] = (cnt[gr.pre] || 0) + 1; gr.lab = `${gr.pre}-${LBL(cnt[gr.pre] - 1)}`; });
  $('blk-note').textContent = L(`${g.blocks.length} Blöcke je Wange, beide Wangen an denselben Stellen geteilt, alle ${p.kb} Stufen. Gleiche Blöcke sind zusammengefasst. `, `${g.blocks.length} blocks per stringer, both stringers split at the same places, every ${p.kb} steps. Identical blocks are grouped. `) + jointNote(g);
  $('blklist').innerHTML = `<thead><tr><th>${L('Block', 'Block')}</th><th>${L('Wange', 'Stringer')}</th><th>${L('Nummern', 'Numbers')}</th><th>${STK()}</th><th>${L('Rohteil', 'Blank')}</th><th>${L('Dicke', 'Thick.')}</th></tr></thead><tbody>${groups.map(gr => `<tr><td class="mono">${gr.lab}</td><td>${gr.nm}</td><td class="mono">${gr.pre}${ranges(gr.ids).replace(/, /g, `, ${gr.pre}`)}</td><td class="n">${gr.ids.length}</td><td class="n">${mm(gr.len)} × ${mm(gr.Wd)}</td><td class="n">${mm(p.t)}</td></tr>`).join('')}</tbody>`;
  const wrap = $('blks'); wrap.innerHTML = ''; const card = cardMaker(wrap);
  groups.forEach(gr => {
    const c = card(gr.lab!, `${gr.nm} · ${gr.pre}${ranges(gr.ids)}`, gr.ids.length, false), Wd = gr.Wd;
    const fs = Math.max(gr.len, Wd) * .045, K = sheet(c.svg, -fs * 3, gr.len + fs * 3, -fs * 3.6, Wd + fs * 2.4, fs);
    K.poly(rect(0, gr.len, 0, Wd), 'blank'); K.poly(gr.loc, 'piece');
    gr.feats.forEach(f => { if (f.c === 'gaspt') { K.circle(f.pts[0], 9, 'gaspt'); return; } if (f.c === 'hinge' || f.c === 'axle') { K.line(f.pts[0], f.pts[1], f.c); return; } K.poly(f.pts, f.c); });
    K.dim([0, 0], [gr.len, 0], -fs * 1.7, mm(gr.len)); K.dim([0, 0], [0, Wd], fs * 1.3, mm(Wd));
    c.notes.innerHTML = `<ul><li>${L(`Rohteil ${mm(gr.len)} × ${mm(Wd)} × ${mm(p.t)} mm. Schnitte wie Pos. ${gr.free ? 2 : 1}.`, `Blank ${mm(gr.len)} × ${mm(Wd)} × ${mm(p.t)} mm. Cuts as item ${gr.free ? 2 : 1}.`)}</li>
      ${gr.feats.some(f => f.c === 'hinge') ? `<li>${L(`Bänder wie auf Pos. ${gr.free ? 2 : 1}: Bandachse grün, Lappen ${gr.free ? 'nach oben' : 'nach unten'}.`, `Hinges as on item ${gr.free ? 2 : 1}: hinge axis green, leaf ${gr.free ? 'upward' : 'downward'}.`)}</li>` : ''}
      ${gr.feats.some(f => f.c === 'axle') ? `<li>${L('Achsbohrungen längs durch die Knaggen (gestrichelt), siehe B7.', 'Axle holes lengthwise through the lugs (dashed), see B7.')}</li>` : ''}
      ${p.joint === 'butt' ? `<li>${L('Laschen strichliert.', 'Splice plates dashed.')}</li>` : ''}</ul>`;
  });
}
