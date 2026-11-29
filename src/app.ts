/* Shared UI state, DE/EN texts and number formatting. */
import type { StairType } from './geometry';

export type Lang = 'de' | 'en';
export type Txt = string | [string, string] | (() => string | [string, string] | null) | null;
export const S: { lang: Lang; type: StairType; theta: number } = { lang: 'de', type: 'straight', theta: 0 };

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const loc = () => S.lang === 'en' ? 'en-GB' : 'de-AT';
export const mm = (v: number) => Math.round(v).toLocaleString(loc());
export const d1 = (v: number) => v.toLocaleString(loc(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const d2 = (v: number) => v.toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** mm, with one decimal only when needed (e.g. 22,5). */
export const mmx = (v: number) => Math.abs(v - Math.round(v)) < 1e-9 ? mm(v) : d1(v);
export const L = (de: string, en: string) => S.lang === 'en' ? en : de;
export const pick = (x: Txt): string => { if (typeof x === 'function') x = x(); return Array.isArray(x) ? (S.lang === 'en' ? x[1] : x[0]) : (x ?? ''); };
export const STK = () => L('Stk', 'pcs');

export const I: Record<string, [string, string]> = {
  title: ['Klappstiegen-Planer', 'Folding Stair Planner'],
  drag: ['Ziehen: drehen, Umschalt/rechts: verschieben, Rad: zoomen', 'Drag: rotate, Shift/right: pan, wheel: zoom'], view: ['Reset', 'Reset'], angle: ['Klappwinkel', 'Fold angle'],
  plans: ['Pläne', 'Drawings'], plansNote: ['Querschnitt folgt dem Klappwinkel.', 'The cross-section follows the fold angle.'],
  side: ['Seitenansicht', 'Side view'], sec: ['Querschnitt', 'Cross-section'], folded: ['Ansicht geklappt (flach an der Wand)', 'Folded elevation (flat against the wall)'],
  force: ['Hebekraft', 'Lifting force'], details: ['Details Antritt und Austritt', 'Details: bottom and top end'], step: ['STEP-Export', 'STEP export'], print: ['Drucken', 'Print'], printAll: ['Drucken / PDF', 'Print / PDF'], blocks: ['Blöcke', 'Blocks'],
  cuts: ['Zuschnitt', 'Cut list'], cutsNote: ['Winkel immer zur Längskante des Rohteils. U = ab linkem Ende, V = ab Unterkante.', 'Angles always to the long edge of the blank. U = from left end, V = from bottom edge.'],
};
export const INTRO: Record<StairType, [string, string]> = {
  straight: ['Gerade Wangen: die Wandwange bleibt an der Wand, die Stufen klappen an Bändern hoch, die Freiwange mit Handlauf hebt sich parallel zur Wand. Alle Maße in mm.', 'Straight stringers: the wall stringer stays on the wall, the treads fold up on hinges, the outer stringer with handrail lifts parallel to the wall. All dimensions in mm.'],
  saw: ['Ausgeschnittene Wangen: Wangen und Stufen sind aus einer Platte geschnitten. Die Stufen hängen auf der Wandwange und unter der Freiwange an Bändern. Geklappt liegt alles in einer Ebene flach an der Wand. Alle Maße in mm.', 'Cut-out stringers: stringers and treads are cut from one sheet. The treads hang on hinges on top of the wall stringer and under the outer stringer. Folded, everything lies in one plane flat against the wall. All dimensions in mm.'],
  axle: ['Ausgeschnittene Wangen mit Achsen: wie die ausgeschnittene Variante, aber jede Stufe dreht an zwei Stahlachsen. Die Achsen laufen durch Knaggen der Wangen und einen Zapfen der Stufe. Geklappt liegt alles in einer Ebene. Alle Maße in mm.', 'Cut-out stringers with axles: like the cut-out version, but each tread turns on two steel axles. The axles run through lugs on the stringers and a tenon on the tread. Folded, everything lies in one plane. All dimensions in mm.'],
};
export const TYPES: { k: StairType; t: [string, string]; d: [string, string]; ic: string }[] = [
  { k: 'straight', t: ['Gerade Wangen + Bänder', 'Straight stringers + hinges'], d: ['Durchgehende Wangen, Klavierbänder. Die Freiwange hebt sich parallel.', 'Plain stringers, piano hinges. The outer stringer lifts in parallel.'],
    ic: '<polygon class="ic-w" points="4,56 4,43 78,4 82,4 82,17 30,56"/>' + [0, 1, 2, 3, 4].map(i => `<circle class="ic-h" cx="${14 + i * 14}" cy="${41 - i * 7.3}" r="1.8"/>`).join('') },
  { k: 'saw', t: ['Ausgeschnittene Wangen + Bänder', 'Cut-out stringers + hinges'], d: ['Wangen und Stufen aus einer Platte. Geklappt eine ebene Fläche an der Wand.', 'Stringers and treads from one sheet. Folds into one flat panel.'],
    ic: '<polygon class="ic-w" points="6,56 6,47 19,47 19,38 32,38 32,29 45,29 45,20 58,20 58,11 71,11 71,3 82,3 82,18 32,56"/>' + [0, 1, 2, 3, 4].map(i => `<circle class="ic-h" cx="${8 + i * 13}" cy="${47 - i * 9}" r="1.8"/>`).join('') },
  { k: 'axle', t: ['Ausgeschnittene Wangen + Achsen', 'Cut-out stringers + axle shafts'], d: ['Wie ausgeschnitten, Stufen drehen an Stahlachsen statt Bändern.', 'As cut-out, treads turn on steel axles instead of hinges.'],
    ic: '<polygon class="ic-w" points="6,56 6,47 19,47 19,38 32,38 32,29 45,29 45,20 58,20 58,11 71,11 71,3 82,3 82,18 32,56"/>' + [0, 1, 2, 3, 4].map(i => `<circle class="ic-a" cx="${9.5 + i * 13}" cy="${45 - i * 9}" r="2.4"/>`).join('') },
];
