/* Key figures and plausibility checks. */
import { D2R, type Geom } from './geometry';
import { $, L, mm, mmx, d1, d2 } from './app';

export function renderFigures(g: Geom) {
  const p = g.p, al = g.al / D2R, sm = 2 * g.s + g.a;
  const figs: [string, string, string, string?][] = [
    [L('Steigung', 'Rise'), `${g.n} × ${d1(g.s)}`, 'mm'], [L('Auftritt', 'Going'), d1(g.a), 'mm'], [L('Schrittmaß 2s + a', 'Step 2r + g'), mm(sm), 'mm'], [L('Neigung', 'Pitch'), d1(al), '°'],
    [L('Lauflänge', 'Run'), mm(g.L), 'mm'], [L('Platzbedarf Boden', 'Floor space'), `${mm(g.L - g.xMin)} × ${mm(g.wTot)}`, 'mm'], [L('Lichte Laufbreite', 'Clear width'), mm(g.c), 'mm'],
    g.mod ? [L('Größter Block', 'Largest block'), mm(g.maxBlk), 'mm'] : [L('Wangenlänge', 'Stringer length'), mm(g.Lb), 'mm'],
    [L('Tiefe geklappt', 'Folded depth'), mm(g.depthFold), 'mm', 'fold'],
    [L('Hub Freiwange', 'Outer stringer lift'), mm(g.lift), 'mm', 'fold'],
    [L('Freie Bodenfläche', 'Floor area gained'), d2(Math.max(0, g.freed)), 'm²', 'fold'],
    [L('Hebekraft max', 'Max lifting force'), mm(g.handMaxGas), 'N', 'fold'],
  ];
  if (g.gas) figs.push([L('Federkraft je Feder', 'Force per spring'), mm(g.P1), 'N', 'fold']);
  $('figs').innerHTML = figs.map(f => `<div class="fig ${f[3] || ''}"><b>${f[0]}</b><span>${f[1]}<i>${f[2]}</i></span></div>`).join('');

  const C: string[] = [];
  const add = (l: 'ok' | 'warn' | 'bad' | 'info', t: string) => C.push(`<li><span class="pill ${l}">${{ ok: 'ok', warn: L('prüfen', 'check'), bad: L('falsch', 'wrong'), info: L('hinweis', 'note') }[l]}</span><span>${t}</span></li>`);
  add(sm >= 600 && sm <= 650 ? 'ok' : sm >= 580 && sm <= 670 ? 'warn' : 'bad', L(`Schrittmaß ${mm(sm)} mm (Richtwert 600–650, ideal 630).`, `Step length ${mm(sm)} mm (guide 600–650, ideal 630).`));
  add(g.s <= 190 ? 'ok' : g.s <= 210 ? 'warn' : 'bad', L(`Steigung ${d1(g.s)} mm: ${g.s <= 190 ? 'bequem begehbar' : g.s <= 210 ? 'steil, für Nebenstiegen üblich' : 'zu steil'}.`, `Rise ${d1(g.s)} mm: ${g.s <= 190 ? 'comfortable' : g.s <= 210 ? 'steep, usual for secondary stairs' : 'too steep'}.`));
  add(g.a >= 240 && g.a <= 320 ? 'ok' : g.a >= 200 ? 'warn' : 'bad', L(`Auftritt ${d1(g.a)} mm`, `Going ${d1(g.a)} mm`) + (p.mode === 'room' ? L(` (Lauflänge ${mm(g.L)} mm ÷ ${g.n - 1} Auftritte)`, ` (run ${mm(g.L)} mm ÷ ${g.n - 1} goings)`) : '') + '.');
  if (p.mode === 'room' && Math.abs(g.L - p.Lr) > 1) add('bad', L(`Die Lauflänge ${mm(p.Lr)} mm ergibt keinen sinnvollen Auftritt: Anzahl Steigungen ändern.`, `The run ${mm(p.Lr)} mm gives no sensible going: change the number of risers.`));
  add(al <= 40 ? 'ok' : al <= 45 ? 'warn' : 'bad', L(`Neigung ${d1(al)}°.`, `Pitch ${d1(al)}°.`));
  add(g.c >= 700 ? 'ok' : g.c >= 550 ? 'warn' : 'bad', L(`Lichte Laufbreite ${mm(g.c)} mm.`, `Clear width ${mm(g.c)} mm.`));
  if (!g.saw) {
    const need = p.ev + g.s + p.d + 20;
    add(g.Bv >= need ? 'ok' : 'bad', g.Bv >= need ? L(`Wange fasst alle Bänder (lotrecht ${mm(g.Bv)} mm, nötig ${mm(need)} mm).`, `Stringer takes all hinges (plumb ${mm(g.Bv)} mm, needed ${mm(need)} mm).`)
      : L(`Wange zu schmal: lotrecht ${mm(g.Bv)} mm, nötig ${mm(need)} mm. Wangenbreite erhöhen.`, `Stringer too narrow: plumb ${mm(g.Bv)} mm, needed ${mm(need)} mm. Increase the stringer width.`));
  } else {
    const th = (g.Bv - g.s) * g.ca;
    add(th >= 100 ? 'ok' : th >= 70 ? 'warn' : 'bad', L(`Restbreite der Wangen neben den Ausschnitten ${mm(th)} mm${th < 100 ? ': Wangenbreite erhöhen' : ''}.`, `Remaining stringer width beside the notches ${mm(th)} mm${th < 100 ? ': increase the stringer width' : ''}.`));
    add('ok', L(`Geklappt liegen Wandwange, Stufen und Freiwange in einer Ebene, ${mm(p.t)} mm tief${p.rail === 'free' ? `, mit Pfosten ${mm(g.depthFold)} mm` : ''}. Die Stufen sind so dick wie die Wangen.`, `Folded, wall stringer, treads and outer stringer lie in one plane, ${mm(p.t)} mm deep${p.rail === 'free' ? `, ${mm(g.depthFold)} mm with posts` : ''}. Treads are as thick as the stringers.`));
  }
  if (p.rail !== 'off') add(p.Hh >= 900 && p.Hh <= 1100 ? 'ok' : 'warn', L(`Handlaufhöhe ${mm(p.Hh)} mm über Stufenvorderkante.`, `Handrail height ${mm(p.Hh)} mm above the nosing.`));
  else add('warn', L('Ohne Handlauf. Die Bauordnung verlangt meist mindestens einen Handlauf.', 'No handrail. Building codes usually require at least one handrail.'));
  if (p.rail !== 'free') add('info', L('Die freie Seite hat kein Geländer: Absturzsicherung je nach Fallhöhe prüfen.', 'The open side has no guard: check fall protection for the drop height.'));
  if (p.rail === 'wall') {
    let clr = Infinity;
    const fy0 = p.W - p.t + g.delta(Math.PI / 2)[0];
    g.treads.forEach(tr => {
      const P = g.pwOf(tr); let topM = P[1] + (p.t + 2 + g.lt + (g.ax ? 2 * g.E : 0) - P[0]);
      if (fy0 < g.yr1) topM = Math.max(topM, g.fTopAt(tr.x0) + g.lift);
      if (tr.x0 < g.xr0 || tr.x0 > g.xr1) return; clr = Math.min(clr, g.zpt(tr.x0) - 58 - topM);
    });
    if (isFinite(clr)) add(clr >= 20 ? 'ok' : clr >= 0 ? 'warn' : 'bad', clr >= 0 ? L(`Wandhandlauf: geklappt ${mm(clr)} mm Luft unter den Haltern.`, `Wall handrail: ${mm(clr)} mm clearance below the brackets when folded.`)
      : L(`Wandhandlauf: geklappt stößt die Stiege ${mm(-clr)} mm an die Halter. Handlauf höher, Wandabstand größer oder Stiege schmäler.`, `Wall handrail: when folded the stair hits the brackets by ${mm(-clr)} mm. Raise the rail, increase the wall clearance or narrow the stair.`));
  }
  if (!g.ax) {
    if (!g.saw) add(p.bl <= p.d - 5 ? 'ok' : 'warn', p.bl <= p.d - 5 ? L(`Scharnierlappen ${mm(p.bl)} mm passt auf die Stufenstirn (${mm(p.d)} mm).`, `Hinge leaf ${mm(p.bl)} mm fits the tread end (${mm(p.d)} mm).`)
      : L(`Scharnierlappen ${mm(p.bl)} mm ist zu breit für die Stufenstirn (${mm(p.d)} mm). Lappen schmäler oder Stufe dicker.`, `Hinge leaf ${mm(p.bl)} mm is too wide for the tread end (${mm(p.d)} mm). Use a narrower leaf or a thicker tread.`));
    else add(p.bl <= (g.Bv - g.s) * g.ca - 20 ? 'ok' : 'warn', L(`Lappen ${mm(p.bl)} mm an der Innenseite der Wangen.`, `Leaf ${mm(p.bl)} mm on the inner face of the stringers.`));
  } else {
    const wall = p.t - g.E - p.dA / 2, rim = g.E - g.boreT / 2;
    add(wall >= 8 ? 'ok' : wall >= 4 ? 'warn' : 'bad', L(`Holz hinter der Achse in der Knagge ${d1(wall)} mm${wall < 8 ? ': dickere Platte oder dünnere Achse' : ''}.`, `Timber behind the axle in the lug ${d1(wall)} mm${wall < 8 ? ': thicker sheet or thinner axle' : ''}.`));
    add(rim >= 8 ? 'ok' : rim >= 5 ? 'warn' : 'bad', L(`Zapfen über die ganze Stufendicke, rund mit R ${mmx(g.E)} um die Achse: ${d1(rim)} mm Holz um die ${p.dL > 0 ? 'Lagerbohrung' : 'Bohrung'} Ø ${mmx(g.boreT)}${rim < 8 ? ': dickere Platte oder kleineres Lager' : ''}.`, `Tenon over the full tread thickness, rounded R ${mmx(g.E)} around the axle: ${d1(rim)} mm of timber around the ${p.dL > 0 ? 'bearing bore' : 'bore'} Ø ${mmx(g.boreT)}${rim < 8 ? ': thicker sheet or smaller bearing' : ''}.`));
    add(g.D - 2 * g.lug - 6 >= 40 ? 'ok' : 'bad', L(`Zapfen ${mm(g.D - 2 * g.lug - 6)} mm lang zwischen Knaggen à ${g.lug} mm.`, `Tenon ${mm(g.D - 2 * g.lug - 6)} mm long between lugs of ${g.lug} mm.`));
  }
  add(p.f >= 3 ? 'ok' : 'warn', L(`Stufenfuge ${mm(p.f)} mm. Geklappt stoßen die Stufen hier aneinander.`, `Tread gap ${mm(p.f)} mm. When folded the treads meet here.`));
  if (g.gas) {
    if (!g.tm) add(g.e2 >= 60 ? 'ok' : 'bad', g.e2 >= 60 ? L(`Federanlenkung: ${mm(g.e2)} mm Höhenversatz zwischen den Kugelzapfen.`, `Spring geometry: ${mm(g.e2)} mm height offset between the ball studs.`)
      : L(`Federanlenkung zu flach (${mm(g.e2)} mm Versatz): Wange breiter oder Stufe dünner.`, `Spring geometry too flat (${mm(g.e2)} mm offset): wider stringer or thinner tread.`));
    else add(g.aIn ? 'ok' : 'warn', g.aIn ? L(`Kolbenstange an Stufe ${g.slots.join(', ')}, ${mm(p.gl)} mm von der Drehachse, Zylinder an der Wandwange ${mm(g.gdE)} mm unter der Achse.`, `Rod on tread ${g.slots.join(', ')}, ${mm(p.gl)} mm from the pivot, cylinder on the wall stringer ${mm(g.gdE)} mm below the pivot.`)
      : L(`Zylinderpunkt ${mm(g.gdE)} mm unter der Achse liegt unter der Wandwange (dort max. ${mm(g.gdMax)} mm): Konsole an der Wand oder kleineres Maß.`, `Cylinder point ${mm(g.gdE)} mm below the pivot lies below the wall stringer (max. ${mm(g.gdMax)} mm there): bracket on the wall or a smaller value.`));
    add(g.P1 > 0 && g.P1 <= 1200 ? 'ok' : 'warn', g.P1 > 0 ? L(`Federkraft ${mm(g.P1)} N je Feder${g.P1 > 1200 ? ': über 1200 N, mehr Federn vorsehen' : ''}.`, `Spring force ${mm(g.P1)} N each${g.P1 > 1200 ? ': above 1200 N, add more springs' : ''}.`) : L('Federkraft nicht berechenbar: Geometrie prüfen.', 'Spring force cannot be calculated: check the geometry.'));
    if (g.cat) {
      add(g.ext >= 0 ? 'ok' : 'bad', g.ext >= 0 ? L(`Feder ${mm(p.gR)} mm eingefahren + starre Verlängerung ${mm(g.ext)} mm = ${mm(p.gR + g.ext)} mm, 10 mm vor dem Anschlag bei ausgeklappter Stiege.`, `Spring ${mm(p.gR)} mm retracted + rigid extension ${mm(g.ext)} mm = ${mm(p.gR + g.ext)} mm, 10 mm short of bottoming out with the stair unfolded.`)
        : L(`Feder eingefahren ${mm(p.gR)} mm, Einbaulänge nur ${mm(g.L0)} mm: Feder zu lang.`, `Spring retracted ${mm(p.gR)} mm, installed length only ${mm(g.L0)} mm: spring too long.`));
      add(g.reserve >= 0 ? 'ok' : 'bad', g.reserve >= 0 ? L(`Hub ${mm(p.gS)} mm reicht, ${mm(g.reserve)} mm Reserve in der geklappten Lage.`, `Stroke ${mm(p.gS)} mm is enough, ${mm(g.reserve)} mm to spare when folded.`)
        : L(`Hub ${mm(p.gS)} mm zu kurz: die Feder ist ${mm(-g.reserve)} mm vor der geklappten Lage ganz ausgefahren und blockiert.`, `Stroke ${mm(p.gS)} mm too short: the spring is fully extended ${mm(-g.reserve)} mm before the folded position and blocks it.`));
    } else add(g.L0 >= g.stroke + 80 ? 'ok' : 'warn', L(`Feder ${mm(g.L0)} mm eingefahren, ${mm(g.L90)} mm ausgefahren, Hub ${mm(g.stroke)} mm${g.L0 >= g.stroke + 80 ? '' : ': die eingefahrene Länge reicht für diesen Hub kaum'}.`, `Spring ${mm(g.L0)} mm retracted, ${mm(g.L90)} mm extended, stroke ${mm(g.stroke)} mm${g.L0 >= g.stroke + 80 ? '' : ': the retracted length barely allows this stroke'}.`));
  }
  const fmax = g.handMaxGas;
  add(fmax <= 150 ? 'ok' : fmax <= 300 ? 'warn' : 'bad', L(`Hebekraft an der Freiwange bis ${mm(fmax)} N (≈ ${mm(fmax / 9.81)} kg)${g.gas ? ' mit Gasdruckfedern' : ' ohne Hebehilfe'}.`, `Lifting force at the outer stringer up to ${mm(fmax)} N (≈ ${mm(fmax / 9.81)} kg)${g.gas ? ' with gas springs' : ' without lift assist'}.`));
  add('info', L(`Geklappt ragt die Stiege bis ${mm(Math.max(0, g.peakFold))} mm über FFB oben: die Deckenöffnung muss über die ganze Lauflänge frei sein.`, `Folded, the stair rises up to ${mm(Math.max(0, g.peakFold))} mm above the upper floor: the ceiling opening must be clear along the whole run.`));
  if (p.endT === 'rest') add('info', L(`Die Freiwange liegt ${mm(p.oT)} mm auf der Decke auf und hebt sich beim Klappen ab, dort muss der Boden frei bleiben.${g.xU > g.L + 1 ? '' : ' Die Wandwange endet an der Deckenkante.'}`, `The outer stringer bears ${mm(p.oT)} mm on the upper floor and lifts off when folding; keep that area clear.${g.xU > g.L + 1 ? '' : ' The wall stringer ends at the slab edge.'}`));
  const SHEET = 2500, SHW = 1250, big = g.mod ? g.maxBlk : g.Lb;
  if (big > SHEET) add(g.mod ? 'warn' : 'info', g.mod ? L(`Größter Block ${mm(big)} mm ist länger als eine Platte (${SHEET} mm): weniger Stufen je Block.`, `Largest block ${mm(big)} mm is longer than a sheet (${SHEET} mm): fewer steps per block.`)
    : L(`Wange ${mm(big)} mm lang, länger als eine Platte ${SHEET} × ${SHW}: modular bauen oder Leimholz verwenden.`, `Stringer ${mm(big)} mm long, longer than a ${SHEET} × ${SHW} sheet: build it modular or use glulam board.`));
  else if (g.mod) add('ok', L(`Alle Blöcke passen auf eine Platte ${SHEET} × ${SHW} (größter ${mm(big)} × ${mm(g.Wd)} mm).`, `All blocks fit a ${SHEET} × ${SHW} sheet (largest ${mm(big)} × ${mm(g.Wd)} mm).`));
  if (g.mod && p.joint !== 'butt') {
    const what: Record<string, string> = { edge: L('zu wenig Holz rundum', 'too little timber around it'), axle: L('Achse/Knagge', 'axle/lug'), hinge: L('Band', 'hinge'), spring: L('Federpunkt', 'spring point'), post: L('Pfostenschraube', 'post bolt') };
    const fails = (['W', 'F'] as const).flatMap(pre => (pre === 'W' ? g.tabs : g.fTabs).flatMap((t, j) => t.ok ? [] : [`${pre}${j + 1}/${pre}${j + 2} (${what[t.hit] ?? t.hit})`]));
    if (fails.length) add('bad', L(`Blockverbindung passt nicht: ${fails.join(', ')}. Wangenbreite erhöhen, Stufen je Block ändern oder geraden Stoß mit Lasche wählen.`, `Block joint does not fit: ${fails.join(', ')}. Increase the stringer width, change the steps per block or use a butt joint with splice plate.`));
    else add('ok', L('Blockverbindungen mit mind. 10 mm Abstand zu Bändern, Achsen, Federpunkten und Pfostenschrauben und genug Holz rundum.', 'Block joints keep at least 10 mm from hinges, axles, spring points and post bolts, with enough timber around them.'));
  }
  add('info', L('Stiege in beiden Endlagen verriegeln. Richtwerte vor dem Bau mit der Bauordnung (z. B. OIB-Richtlinie 4) abgleichen.', 'Lock the stair in both end positions. Check the guide values against your building code before building (e.g. OIB guideline 4 in Austria).'));
  $('checks').innerHTML = C.join('');
  $('stamp').textContent = `${g.n} ${L('STG', 'R')} · ${d1(g.s)}/${mm(g.a)} · ${d1(al)}°`;
}
