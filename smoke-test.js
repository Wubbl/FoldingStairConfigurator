// Drives the original single-file app (legacy/index.html) and the new build (dist/index.html) in jsdom
// with the same inputs and compares every rendered output (SVG drawings, cut list, blocks, figures, checks,
// texts, form state; the new end details and notes marked .added are checked for NaN only). The 3D view is excluded: the old one was a hand-written canvas, the new one is three.js
// (no WebGL in jsdom). Print buttons and the form markup are ignored. Only one-piece straight stairs ending at
// the slab edge are compared: block joints, axle lugs, stringer ends and the top bearing changed on purpose
// since the original (unit-tested in src/geometry.test.ts).
// Every case is checked for NaN/Infinity/undefined. Run `npm run build` first.
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');

function load(file, isNew) {
  let html = fs.readFileSync(path.join(__dirname, file), 'utf8');
  // jsdom does not run ES modules; the single-file bundle has no imports, so run it as a classic script
  // at the end of <body> (where a deferred module would run).
  if (isNew) {
    let js = '';
    html = html.replace(/<script type="module" crossorigin>([\s\S]*?)<\/script>/, (_, s) => { js = s; return ''; });
    html = html.replace('</body>', () => `<script>(function(){"use strict";${js}\n})()</script></body>`);
  }
  const errs = [], virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', e => errs.push(`${file}: ${e.message}`));
  virtualConsole.on('error', (...a) => { const m = a.join(' '); if (!/WebGL/.test(m)) errs.push(`${file}: ${m}`); });
  const dom = new JSDOM(html, { url: 'https://example.org/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole, beforeParse(w) {
    const ctxStub = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
    w.HTMLCanvasElement.prototype.getContext = type => type === '2d' ? ctxStub : null; // no WebGL
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 800; } });
    Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 500; } });
    w.requestAnimationFrame = f => setTimeout(() => f(Date.now()), 0);
    w.ResizeObserver = class { observe() {} };
  } });
  if (!dom.window.document.getElementById('figs').children.length) throw new Error(`${file}: app did not render`);
  return { w: dom.window, d: dom.window.document, errs };
}

const OUT = ['#intro', '#stamp', '#types', '#opts', '#form', '#figs', '#checks', '#side-v', '#sec', '#sec-cap', '#sec-note', '#fold-v', '#fold-cap', '#fold-note',
  '#force', '#force-cap', '#force-note', '#blk-sec', '#cutlist', '#cuts', '.hud', '.sec-head'];
function snap({ d }) {
  const o = { title: d.title, lang: d.documentElement.lang, h1: d.querySelector('h1').textContent }; // h1 has a logo now
  const html = e => { const c = e.cloneNode(true); c.querySelectorAll('.pbtn,.added').forEach(b => b.remove()); return c.innerHTML; };
  for (const s of OUT) o[s] = [...d.querySelectorAll(s)].map(e => e.hidden ? '[hidden]' : html(e)).join('\n');
  o.fields = [...d.querySelectorAll('input,select')].map(e => `${e.id}=${e.value}${e.disabled ? ' disabled' : ''}${e.closest('[hidden]') ? ' hidden' : ''}`).join(' ');
  return o;
}
function nonFinite({ d }) {
  const bad = [];
  d.querySelectorAll('svg *').forEach(e => { for (const a of e.attributes) if (/NaN|Infinity|undefined/.test(a.value)) bad.push(e.tagName + ' ' + a.name + '=' + a.value.slice(0, 60)); });
  const t = [...d.body.querySelectorAll('.wrap')].map(e => e.textContent).join(' '), m = t.match(/.{30}(NaN|Infinity|undefined).{30}/g);
  if (m) bad.push(...m.slice(0, 4));
  return bad;
}

// A fresh window pair per combination: jsdom keeps too much alive across thousands of re-renders.
let apps = [], errs = [];
function fresh(lang) {
  apps.forEach(a => { errs.push(...a.errs); a.w.close(); });
  apps = [load('legacy/index.html', false), load('dist/index.html', true)];
  click(`[data-lang="${lang}"]`);
}
const each = f => apps.forEach(f);
const set = (id, v) => each(({ w, d }) => { const e = d.getElementById(id); if (!e) return; e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); });
const click = sel => each(({ d }) => d.querySelector(sel).click());

let steps = 0, diffs = 0, problems = 0;
function compare(label, strict = true) {
  steps++;
  const [a, b] = strict ? apps.map(snap) : [{}, {}];
  for (const k in a) {
    if (a[k] === b[k] || ['#form', '#opts', 'fields'].includes(k)) continue;
    if (++diffs <= 8) {
      let i = 0; while (a[k][i] === b[k][i]) i++;
      console.log(`DIFF ${label} ${k} @${i}
  old: …${a[k].slice(Math.max(0, i - 60), i + 80)}
  new: …${b[k].slice(Math.max(0, i - 60), i + 80)}`);
    }
  }
  const bad = nonFinite(apps[1]);
  if (bad.length) { problems++; if (problems <= 8) console.log('NONFINITE', label, bad.slice(0, 5)); }
}

const combos = [];
for (const type of ['straight', 'saw', 'axle']) for (const build of ['one', 'mod']) for (const rail of ['free', 'wall', 'off']) for (const endT of ['edge', 'rest']) combos.push({ type, build, rail, endT });
const EXTRAS = [{}, { endB: 'square' }, { endB: 'point' }, { lift: 'gas' }, { cutT: 'square' }, { kb: '1' }, { kb: '3' }, { joint: 'dove' }, { joint: 'tenon' }, { joint: 'butt' },
  { joint: 'butt', lift: 'gas', kb: '1' }, { wall: 'links' }, { oB: '0' }, { oB: '200' }, { oB: '600', B: '200' },
  { cutT: 'heel', hE: '0' }, { endW: 'slab' }, { endW: 'edge', slab: '0' }, { slab: '500', B: '160' }, { cutT: 'heel', hE: '400', hT: '100' }, { mode: 'a', a: '230' }, { H: '3100', n: '9', W: '600', t: '30' }, { dA: '24', B: '220', f: '0' }, { lift: 'gas', gm: 'tread' }, { lift: 'gas', gS: '300', gR: '450' }, { lift: 'gas', gm: 'tread', gd: '600', gS: '100', gR: '200' }];
const DEF = { gm: 'free', gS: '0', gR: '0', gd: '0', slab: '250', endW: 'slab', oB: '30', hE: '60', hT: '300', endB: 'plumb', lift: 'none', cutT: 'plumb', kb: '2', joint: 'puzzle', wall: 'rechts', mode: 'room', a: '245', H: '2700', n: '14', W: '800', t: '45', dA: '16', B: '300', f: '5' };
for (const lang of ['de', 'en']) {
  for (const c of (lang === 'de' ? combos : combos.filter((_, i) => i % 5 === 0))) {
    const tag = `${lang} ${JSON.stringify(c)}`;
    fresh(lang);
    try {
      // the wall stringer running on under the slab is new: compare against the original only with it ending at the slab edge
      const strictCombo = c.build === 'one' && c.type === 'straight' && c.endT === 'edge';
      DEF.endW = strictCombo ? 'edge' : 'slab';
      click(`[data-type="${c.type}"]`);
      set('build', c.build); set('rail', c.rail); set('endT', c.endT); set('endW', DEF.endW);
      for (const extra of EXTRAS) {
        for (const k in extra) set(k, extra[k]);
        for (const th of [0, 45, 90]) set('theta', th);
        const strict = strictCombo && extra.endB !== 'point' && extra.oB !== '600' && !extra.endW && !extra.gm && !extra.gS;
        compare(`${tag} ${JSON.stringify(extra)}`, strict);
        set('theta', 30); compare(`${tag} ${JSON.stringify(extra)} θ=30`, strict);
        for (const k in extra) set(k, DEF[k]);
      }
    } catch (e) { console.log('EXC', tag, e.stack); problems++; }
  }
}
click('[data-type="straight"]'); set('build', 'one'); set('endT', 'edge'); set('endW', 'edge'); click('#auto'); compare('auto optimise');
set('mode', 'a'); click('#auto'); compare('auto optimise, going mode');

const nw = apps[1];
errs.push(...apps.flatMap(a => a.errs));
console.log('EN title:', nw.d.querySelector('h1').textContent, '|', nw.d.getElementById('intro').textContent.slice(0, 60));
console.log('checks:', [...nw.d.querySelectorAll('#checks li')].map(l => l.textContent).slice(0, 3));
console.log(`steps ${steps}, output differences ${diffs}, non-finite ${problems}, script errors ${JSON.stringify(errs)}`);
process.exit(diffs || problems || errs.length ? 1 : 0);
