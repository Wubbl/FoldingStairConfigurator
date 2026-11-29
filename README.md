# <img src="docs/icon.svg" width="36" height="36" alt=""> Folding Stair Configurator (Klappstiegen-Planer)

A browser planner for wall-mounted folding stairs: enter floor height, run and timber sizes, and it draws the
stair in 3D, folds it, sizes the gas springs and produces dimensioned shop drawings and a cut list. German and English.

**Live:** https://wubbl.github.io/FoldingStairConfigurator/

![Overview](docs/overview.png)

## How it folds

All three types fold as a parallelogram. The wall stringer stays bolted to the wall. Every tread turns about a pivot
on the wall stringer, and its other edge turns about a second pivot on the outer stringer. That moves the outer
stringer (with posts and handrail) on a circular path: it rises and closes in towards the wall while staying parallel
to it. At 90° the treads stand vertical and the stair takes up only a few centimetres of floor.

## The three stair types

| | Open | Folded |
|---|---|---|
| **Straight stringers + hinges.** Plain, uncut stringers with piano hinges: on top of the tread at the wall side, underneath at the outer side. Folded, the treads stand upright between the two stringers, so the depth at the wall is about stringer + tread + stringer. Easiest to build from solid timber. | ![](docs/straight-open.png) | ![](docs/straight-folded.png) |
| **Cut-out stringers + hinges.** Stringers and treads are cut from one sheet. The treads hang on hinges on top of the wall stringer's notches and under the outer stringer. Folded, wall stringer, treads and outer stringer lie in one plane, exactly one sheet thick, like the panel they were cut from. | ![](docs/saw-open.png) | ![](docs/saw-folded.png) |
| **Cut-out stringers + axle shafts.** Same flat-folding layout, but each tread turns on two steel axles instead of hinges. The axles sit tight in lugs on the stringers and run through the tread ends, which are rounded around the axle over the full tread thickness (optionally with flanged plain bearings in the tread), so there is no visible hardware. The planner checks the timber left around axle and bearing. | ![](docs/axle-open.png) | ![](docs/axle-folded.png) |

Options for every type: one-piece or modular stringers (blocks with puzzle, dovetail, tenon or butt + splice joints, sized
to fit a 2500 × 1250 sheet or a small CNC bed), wall on the left or right, handrail on the outer stringer, on the
wall or none, and optional gas springs with spring force and stroke.

Gas springs: the rod end goes either on the outer stringer (long spring, about as long as the stair is wide, low force)
or on a bracket at the end of a tread, a lever length from its wall-side pivot (short spring, more force through that
tread's hinges). The cylinder point then defaults to as deep as the wall stringer allows. Enter a catalogue spring
(stroke and retracted length) and the planner works out the rigid extension to the installed length and checks the
stroke reserve.

Stringer ends: at the bottom both stringers end on one plumb line a given distance before the first riser, with a
floor cut; each end face height follows from that and is shown next to the input (a stringer whose top edge reaches
the floor first ends in a point there; straight stringers can also be cut square). At the
top the wall stringer runs on under the slab until its bottom edge meets the slab underside, so it bears against the
slab (or, as an option, it ends at the slab edge). The outer stringer either ends
there too or rests on the upper floor, cut plumb, square to the stringer, or angled down to a plumb end face of a
given height. Axle lugs run through to the next riser, so there are no thin slits to cut.

## What you get

- **3D model** (three.js): drag to rotate, Shift/right-drag to pan, wheel or +/− to zoom, fold slider and animation.
- **Drawings**: side view, enlarged details of the bottom and top end, cross-section that follows the fold angle, folded
  elevation, lifting force over the fold angle.
- **Cut list**: every part with blank size and cut angles, plus per-part drawings with point tables and hinge/axle positions; block drawings for modular builds.
- **Checks**: step length (2r + g), rise, pitch, clear width, hinge/axle fit, spring sizing, lifting force, sheet size, block joints.
- **STEP export** (button in the 3D view): the stair as shown (fold angle, wall side) as an AP214 assembly, one component
  per part (stringers or blocks, treads, tenons, axles, posts, handrail, plates), each a solid body, in mm with z up. Opens in
  Fusion 360, FreeCAD, Onshape, SolidWorks. Curves (tenon ends, axles) are faceted; bores are not cut, use the axle bodies
  as a cut tool (Fusion: *Combine → Cut*, keep tools). Gas springs are left out.
- **Print / PDF**: *Print / PDF* prints everything, *Print* on a card prints just that plan or part. A4 landscape, light colours,
  one sheet per plan or part, with a title line and page numbers. Choose *Save as PDF* in the print dialog for a PDF.

### Block joint rules

Modular stringers are split in the tread gaps every *n* steps, but never through a gas-spring bay or a handrail post
(the split moves one tread). Each tab starts centred and pointing up the stair. If it or its socket would come within
10 mm of a hinge leaf, an axle lug, a spring point or a post bolt, or leave too little timber around it, it moves up
or down in 2 mm steps and may point the other way. If no position works (a very narrow stringer), the checks say so.

![Drawings](docs/drawings.png)
![Cut list](docs/cutlist.png)

## Development

```sh
npm install
npm run dev          # Vite dev server
npm test             # unit tests for the geometry (vitest)
npm run build        # type-check + one self-contained dist/index.html
npm run smoke        # compare dist/ against the original single-file app (needs a build)
npm run screenshots  # regenerate docs/*.png with a local Chrome (needs a build)
```

| File | |
|---|---|
| `src/geometry.ts` | Pure geometry, no DOM: parameters, stringer outlines, block splits and joints, pivots, fold motion, masses, forces, gas springs. |
| `src/geometry.test.ts` | Unit tests for it (and a check that the 3D scene builds). |
| `src/parts.ts` | The stair as a list of prisms, shared by the 3D view and the export. |
| `src/viewer3d.ts` | three.js scene, orbit controls, room dimensions. |
| `src/step.ts` | STEP writer (planar B-rep solids, one component per part); the tests read it back with OpenCascade. |
| `src/drawings.ts`, `src/cutlist.ts`, `src/checks.ts` | SVG drawings, cut list and blocks, key figures and checks. |
| `src/app.ts`, `src/main.ts` | DE/EN texts and formatting; form, state and update loop. |
| `legacy/index.html` | The original hand-written single-file version, kept as the reference for `smoke-test.js`. |

`smoke-test.js` drives both versions in jsdom with the same inputs (all types, build modes, handrails, ends, joints,
gas springs, both languages, several fold angles) and requires every drawing, table, figure and text to be identical.

Pushing to `main` builds and deploys `dist/` to GitHub Pages (`.github/workflows/pages.yml`; set
*Settings → Pages → Source* to *GitHub Actions* once).

All values are guide values. Check them against your local building code before you build.
