---
name: docklands-3d-page
description: >-
  Work on the Docklands 3D page, cwplans/docklands/index.html and its scripts (WebGL 1):
  vertex formats (the alpha byte is not opacity; g carries building use and roof top), picking by model index, the
  drawer, card, search, routes, gestures, phone audio; the styles (map, realistic ?look=real, pixel art, photo facades in a 32-slot atlas,
  splats, glow chips, Line drawing ?lines and Vector CRT ?vectrex); Night and the photo views
  (?view=rotherhithe and others); the fp16 fault; overlays, locate, ships, river, KML, Drone,
  station models; detailed building models; WebXR; wind (?wind); the plotter SVG; building keys; the Three.js port moglob (docklands/, WebGPU/WebGL 2; memory governor) and its globe (?view=globe) with 3D Tiles places, LOD, hand-over fade; and the
  headless test recipe. Sky, clock, weather,
  tide: skill docklands-sky. Reach for it before you edit the page or scripts, add a layer or a style, change a
  shader, judge a render or plot, or push a page change. Append to the curation skill's ACTIVITY-LOG.md.
---

# The Docklands 3D page

**Current page: moglob, https://danbri.github.io/londat/docklands/ (folder `docklands/`).** The WebGL 1 page below is obsolete
(owner, 2026-11-04); give people links to `docklands/`. moglob reads the same `?view=`, `?t=`, `?kml=`, `#at=` and `#v=1`
share links. Since 2026-11-04 the old page shows a notice that links to moglob; the notice is hidden for automation
(`navigator.webdriver`) and `?capture`.

Live: https://danbri.github.io/londat/cwplans/docklands/
(night from the river: https://danbri.github.io/londat/cwplans/docklands/?view=rotherhithe).
Data and method notes: https://github.com/danbri/londat/blob/main/cwplans/docklands/README.md.
Data policy, the fault register and the activity log are in the hub skill `docklands-data-curation`
(`cwplans/skills/docklands-data-curation/`). Append what you did to its `ACTIVITY-LOG.md`.

The sections are dated: each was read from the code on its date. "Architecture" was checked again on 2026-10-07
(master a2781653). Counts marked "measured" were run with the recipe in "Testing". Commit ids from before 2026-10-07
are commits of danbri/glitchcan-minigam, where the page was `magpie/cwplans/docklands/` until it moved to this
repository that day: https://github.com/danbri/glitchcan-minigam/commits/7be94dc/magpie/cwplans .

## Ship at once, and re-read the whole line

Owner, 2026-10-03: "shipping immediately to live site is fine and urgent. Don't batch things up, as live site is my
only way to see progress." Commit and push each working change to main (since 2026-10-07; before, master of
danbri/glitchcan-minigam) as soon as it passes the load test below, then confirm that the live file is the commit:

    curl -s https://danbri.github.io/londat/cwplans/docklands/index.html | sha1sum
    git show HEAD:cwplans/docklands/index.html | sha1sum      # equal once Pages has deployed

The Pages workflow (`.github/workflows/pages.yml`) deploys each push to main; londat `CLAUDE.md`, "Always give the full
URL", says how to check that the site is on.

Other agents commit in the same working tree, often with files staged. Commit only your own content: build a temporary
index from the remote (`git fetch origin main`, `GIT_INDEX_FILE=... git read-tree origin/main`), add your blobs,
`git commit-tree -p origin/main`, and push that commit (`git push origin <commit>:refs/heads/main`; it is refused if
the remote moved, then start again). For a shared file (data-register.json, pipeline.json, ACTIVITY-LOG.md) apply your
insertion to `git show origin/main:<file>` at commit time (the coordinator's rule), never to a copy read earlier: on 2026-10-04 a copy read a few minutes before the commit undid another agent's register entries (repaired
in the next commit).

**Give your worktree a name no other agent will use.** The scratchpad directory is shared by every agent of the session:
on 2026-10-04 a worktree at `scratchpad/wt` was deleted by another agent mid-task (uncommitted edits lost; the server then
answered 404 and the tests timed out, which looked like a page fault). Use `scratchpad/<your-task>/wt`, keep each step's edits
as a re-runnable apply script (it also re-applies cleanly after `git rebase origin/main`), and commit each step at once.

Most of the page is long one-line statements. On 2026-10-03 a comment inserted in the middle of a line commented out
`gl.colorMask(true, ...)` and left the page black after "Splats only". `render()` now resets blend, depth mask,
colour mask and polygon offset at the start of every frame. After you edit a long line, read the whole line again.

## Architecture

- **One page, many scripts.** `docklands/index.html` (2,349 lines, 295 KB on 2026-10-07; 1,840 lines on 2026-10-04)
  holds the CSS, the HTML and one inline script. Script tags, in order: `vendor/earcut.min.js`, `data/area.js`,
  `data/under.js`, `opening-hours.js`, `vendor/astronomy.browser.min.js`, `vendor/satellite.min.js`, `sky.js`,
  `river-layer.js`, `ships-layer.js`, `stations-layer.js`, `roofs-layer.js`, `terrain-ring.js`, `../data-base.js`, `../live-cache.js`,
  `../feeds/london-datastore/lds-building.js`, `locate.js`, `building-keys.js`, `kml-layer.js` (module), `nav.js`,
  `drone.js`, `plotter-svg.js`, `line-styles.js`. The rest is fetched on demand (`data/indoor.js`, `data/splats/`,
  `data/tex/`, `data/towers.json`, `data/roofs.json`, `data/trees.json`, `data/building-keys.json`, `../atlas/data/atlas.json`,
  `data/music.json`, `data/pixel-palette.json`, `data/river.json`). A script tag added later in the page is not
  there when an inline timer fires (section "Line styles", fault b).
- **WebGL1.** `getContext('webgl', { antialias: true, alpha: false, stencil: true })` (the stencil marks night
  water). Required: `OES_element_index_uint` (32-bit indices; without it the page shows only the text tables).
  Optional: `EXT_shader_texture_lod` + `OES_standard_derivatives` (`FLOD`: facade mip levels),
  `ANGLE_instanced_arrays` (splats).
- **Programs.**

  | variable | draws | precision |
  |---|---|---|
  | `pr` | terrain (with the ground image), water, greens, lines, tunnels, under-ground detail, outlines, the pick pass | mediump |
  | `prF` | buildings: walls, roofs, window grid, night windows, photo facades, pixel-art materials, music deformation | `HIP` (highp where the GPU has it) |
  | `prS` | Gaussian splats, instanced quads | mediump |
  | `lpr` | light sprites: aviation lights, lamps, crowns, signs, and their reflections | `HIP` |
  | `BP.bright`, `BP.blur`, `BP.add` | night bloom | mediump |
  | `ppr` | pixel-art post pass: palette and outlines | mediump |
  | `LP` (line-styles.js) | Line drawing and Vector CRT: one instance a feature edge, widened on the screen | vertex highp, fragment mediump |
  | `PP`, `GP` (line-styles.js) | Vector CRT afterglow and glow source | mediump |
  | `S.P.sky`, `S.P.pt` (sky.js) | sky dome and sky points (stars, planets, satellites); skill `docklands-sky` | |
  | `LP`, `WP` (kml-layer.js) | My KML: screen-space lines (depth-tested against the buildings) and walls | fragment mediump |

  15 programs in all on 2026-10-07: 8 in index.html, 3 in line-styles.js, 2 in sky.js, 2 in kml-layer.js.
  `tools/check-fp16-shaders.mjs` captures the shaders that the page compiles in its test run (the line programs since
  2026-10-07) and counts uniforms, varyings and samplers; a program that is made only on demand (My KML) is in the
  check only when the run makes it.

- **Vertex formats.** `Mesh`: `[x y z]` float + `[r g b a]` bytes, 16 bytes a vertex. `MeshF` (buildings): `[x y z u]`
  float + rgba, 20 bytes, plus a second buffer `g` of 4 floats bound at attribute location 3. `u` is metres along the
  outline ring on walls and `-(1 + height)` on roofs, so the shader tells walls (`u >= 0`) from roofs and roofs of
  buildings under 40 m (`u > -41`) take the ground image.
- **The alpha byte of a building vertex is not opacity** (`alOf`): 255 plain; `100 + slot` a photo facade tile (slots
  0 to 31 since 2026-10-06); `200 + 8 x material` in pixel art (0 brick, 1 render, 2 glass, 3 ribbon windows, 4 metal, 5 glass with a
  measured facade colour). Opacity is the uniform `a` only.
- **`g` = [centre x, centre z, base m OD, night kind]** per vertex. The music deformation uses x, z and base. Night
  kind `g.w` = use x 1000 + roof top in m OD; use 0 unknown, 1 homes, 2 offices, 3 hotel, 4 Newfoundland (cwb-0451),
  5 One Canada Square (cwb-0413). Building use reaches the shader only through `g.w`, never through the alpha byte.
- **Picking.** `buildPick()` draws every building off screen in a colour that encodes its **model index** + 1 (24 bits:
  16.7 million buildings); `pickAt(x, y)` reads the pixel and returns the model index, or -1. `selectModel(i)` opens the
  registry card when `regOf[i] >= 0` (`selectBuilding(k)`), else the OpenStreetMap card (`building-keys.js`). Until
  2026-10-06 the colour was the registry ordinal, so a building outside the registry (all of Rotherhithe, Canada Water,
  Limehouse) could not be tapped. The cut-away applies, so a tap can reach underground. 28 model buildings belong to
  two registry records, and the registry card answers with the later one (README "Drone flight").
- **Coordinates.** Local metres x = E - 537550, z = -(N - 180300), y = m OD (README "Area and coordinates"). The page
  accepts `#at=x,z[,dist]`; the atlas links here that way.
- **Pixel-art frame buffer.** `pixBegin()` unbinds the frame's own texture before drawing into it: a texture that is
  bound while it is the render target is a feedback loop, and every draw fails.

URL switches: `?view=<name>` (any key of `VIEWS`: area, cw, under, plan, rotherhithe, greenland, pier, greenlandday,
plane), `?night`, `?pixel`, `?lines`, `?vectrex` (read in line-styles.js), `?look=real` (look-layer.js), `?capture` (no overlays, photo colours: drone
frames), `?t=` (page clock, sky.js; `?t=photo` also opens `rotherhithe`), `?drone=` (drone.js), `?kml=` (kml-layer.js),
`#music`, `#at=`, and the share hash `#v=1&c=…` (nav.js; `id=osm:w<id>` opens an OSM card).
Test hooks: `window.__docklands` (`cam`, `draw`, `renderNow`, `setView`, `setNight`, `setStyle`, `setSplatMode`,
`setGround`, `captureMode`, `pickAt` (model index), `selectBuilding`, `selectModel`, `MFP`, `modelAt`, `FT`, `ROOFS`, `searchItems`, `route`, `setEye`/`clearEye`, `screenOf`,
`NIGHT`, `AVL`, `BL`, `PIX`, `VIZ`, `SPL`, `AT`, `AUDst`, and `setTidal`, `relight` for sky.js).

## Interface (owner, 2026-10-03: "The city is the star not our endless word buttons")

- The screen holds the model, two round buttons at the top left (Menu, Search) and the OSM credit, which folds to an (i)
  button (see "Credits and the window lock"). Every other credit is in Menu > About > Credits.
- **Drawer** (Menu): views, then tabs Layers, Sky, Route, About (checked 2026-10-07). It closes with its cross, a
  tap on the dimmed map, Escape, or a swipe left of more than 70 px. On a phone (under 900 px) a view button closes it
  so the result shows; at 900 px and wider the map is not dimmed.
- **Record card** (`#sheet`): a tap on a building, a label or a pin opens it. Heights: 0, 38% and 80% of the screen on
  a phone; docked bottom right on a wide screen. Drag the grip to resize; a tap on the grip (moved under 6 px) steps to
  the next size; the cross closes it.
- **Card links** (registry card, last line): "full record in the atlas" (`../atlas/#map/b/cwb-NNNN`), "knowledge graph"
  (`../kg/#e=id:cwbNNNN`: the cwb id without its hyphen, added 2026-10-07), OSM, Wikidata, clear. Menu > About links
  `../kg/` after the atlas.
- **Search**: two characters or more; buildings with registry records, labelled places, and every routable place of the
  walking network (`data/indoor.js`, loaded when the box gets focus); prefix matches first; at most 14; Enter takes the
  first. A place below ground also cuts the model away above its level.
- **Press and hold** 550 ms on the model (cancelled by a move of 8 px or a second finger): "Route from here" /
  "Route to here" at the nearest mapped walkway or platform on screen.
- **Gestures** (pointer events). Map style: one finger turns and tilts, right or Shift drag pans, two fingers pinch to
  zoom, twist to turn and move to pan. Pixel art: one finger pans, two fingers up or down tilt. Wheel zooms; distance
  80 to 16,000 m. **A finger that lands on a label must still join a pinch or twist**: the label layer feeds the same
  pointer map, and a pointer that moved more than 8 px cancels the label's click (capture phase).
- **Below ground** shows the depth gauge: drag down to cut the model away above that level (60 to -40 m OD); arrow and
  Page keys move it.

### Music and phone audio

- 24 frequency bands, west (bass) to east (treble). Map style: the splat towers follow the bands (the page switches
  splats to "only"; a set with no `groups.bin.gz` cannot animate). Pixel art: the buildings themselves, in the facade
  vertex shader (stretch, swirl, noise about each building's centre and base).
- Sources: three CC BY 3.0 tracks streamed from Wikimedia Commons (`data/music.json`, credit shown while playing), the
  visitor's own file (plays only in the browser), or the microphone (nothing recorded or sent).
- **Phones play sound only as the direct result of a tap.** Create and resume the AudioContext and call `play()` in the
  tap handler, before any `await`. A file chosen in the picker arrives outside the tap, so a tap on the file button
  creates the context and plays a silent data URL on the audio element first. iOS: set
  `navigator.audioSession.type = 'playback'`, or the silent switch mutes Web Audio. The mini player retries a
  `blocked` start on its own tap.

## Styles

- **Map** (default): the facade program draws a window grid (3.6 m storeys, 1.8 m bays) that fades with distance;
  colour modes (`Colour buildings by`) use a square-root ramp.
- **Isometric pixel art** (`?pixel`): orthographic camera 30 degrees down at 45 degrees, quarter turns by the arrow
  buttons; the scene is drawn at one art pixel per 2 CSS px (1 when the camera is over 700 m away) into a frame
  buffer, then mapped to 33 palette colours (`data/pixel-palette.json`) with dark outlines (off when zoomed out, or
  small buildings become speckle). Colours come from **materials**, not height: a height ramp read as a heat map
  (owner, 2026-10-03). Measured facade colours snap to the palette's building colours, never to a tree green. Night
  is off in pixel art.
- **Photo facades**: `data/tex/facades.jpg` is 2048 x 1024, 8 x 4 tiles of 256 px: slots 0 to 15 the registry towers
  (`facades-registry.jpg/.json`, built by `tools/build-facade-atlas.py`, which cuts whole floors by whole bays so the
  tile repeats; photos and measurement: hub skill, "Trees and facades"), then contributed tiles (see "Building keys").
  On 2026-10-07, 23 of 32 slots are in use: 16 to 18 from set cwdock (the 17-storey brick tower, Decathlon, Dock Shed),
  19 to 22 from set cwlibrary (the library, Columbia and Regina Point sharing one slot, Ontario Point, The Founding).
  The compose step gives slots in set-name order, so a new set can move older tiles: refer to a tile by its OSM key,
  never by its slot number.
  `data/tex/facades.json` gives each building its slot and the tile size on the wall in metres (`w_m`, `h_m`); the
  shader reads the sizes from `uniform vec4 fslot[16]` (two slots a row: `.xy` even, `.zw` odd). Without mipmaps the far towers speckle. `fract()` on the tile coordinate makes the
  implicit mip level jump at every seam, so the level comes from `dFdx`/`dFdy` of the unwrapped coordinate
  (`texture2DLodEXT`); 256 px tiles in a power-of-two atlas keep every mip level inside its tile (level 8 is the tile's
  mean colour); the lookup is inset by half a texel of the level. Without `FLOD` the page falls back to plain
  `texture2D`.
- **Ground images** (aerial 2008, night 2012, LiDAR intensity 2020, Sentinel-2): drawn through the terrain's own x, z
  with the box in `data/tex/textures.json`, resampled to at most 2048 x 2048 on a canvas so the GPU can mipmap it.
  Sources and the ECW decoder: hub skill, "Imagery".
- **Gaussian splats** (Layers, "Gaussian splats"; off, with the model, or only). Sets: `data/splats/index.json`:
  `cw-synth` 669,306 splats synthesised by `tools/build-splats.mjs`; `cw-trained` 167,073 trained from drone frames.
  Standard 32-byte `.splat` records in model metres and axes (x east, y up, z south), gzipped, decoded with
  `DecompressionStream`. Instanced quads; a worker sorts them far to near (15 words a splat: centre, covariance,
  rgba, band, base, top, axis). Dimmed at night (splats have no lit windows).
  - "Splats only" draws the model into the depth buffer with the colour mask off and `polygonOffset(2, 8)` (splats lie
    on the walls and the ground), then the splats with the depth test and no depth write, then the glow. Without the
    offset, wall splats flicker against their own wall.
  - Synthesis (seconds, exact geometry): discs sampled straight from the model surfaces, colours from the aerial photo
    and the facade rule: ground and roof discs every 4 m, one wall disc per 3.6 m storey and 7.2 m of wall with a glass
    band in front: 669,306 splats, 20 MB, 4.5 MB gzipped. The first version (3 m ground, a disc per window) made 1.6
    million splats, 49 MB. A rotation built from three axis vectors must have determinant +1: the frame (t, up, n) with
    n = t x up flipped is a reflection and gives a wrong quaternion. Pick the normal sign for the frame and the outward
    side separately. Training on renders of our own model can only learn what the renders show: it gives a standard
    splat scene, not new information.
  - Drone frames: `tools/drone-flight.mjs` plans the flight, `tools/drone-capture.mjs` renders it with `?capture` and
    `setEye()`, about 3 s a frame on SwiftShader (README "Drone flight").
  - Training (measured 2026-10-03): OpenSplat 1.2.2 on libtorch CPU (`tools/train-splat.sh`). Poses go in as the
    nerfstudio camera-to-world matrices with no change; a wrong convention fails loudly ("No cameras see any sparse
    points"). Do not pass `--center`: without it the output stays in model metres. 480 frames at 480 x 270, 3,000
    steps: 33 min on a shared 4-core machine, 1.1 GB. With 2,000 steps or fewer set `--refine-every 250` or nothing
    densifies. `--val-render` leaks about 40 MB a render (the OOM killer stopped one run). Do not edit
    `train-splat.sh` while a run is going: bash reads the file as it runs, and the first run's conversion step died
    with a syntax error that the finished file does not have.
  - Trained output has floaters out to 2 km (OpenSplat trains on a black background, so sky becomes splats at random
    depths). `tools/publish-trained-splat.mjs` keeps the flown box plus 150 m, -30 to 260 m OD and axes up to 25 m
    (21,222 of 188,295 removed), gives each splat its building (so the music works on it) and adds the set to
    `index.json`.
- **Line drawing and Vector CRT** (`?lines`, `?vectrex`): the plotter's edges in real time; section "Line styles".
- **Glow chips** (Layers, "Glow: who is inside"): 11 categories (finance, shop, catering, leisure, entertainment, bar,
  education, health, sport, arts, charity) from `registry/categories.json` through the atlas index. Categories come
  only from stated classes (`tools/build-categories.mjs`), never from names. Drawn with the depth test, then once
  faintly without it, so a hidden building still shows.
- **Trees** load only when shown (pixel art or the Trees switch): 18,516 within 900 m of the estate; trees over 35 m
  are left out (cranes or structures). The whole file as boxes would be about 30 MB of vertices on a phone.

## Night (`?night`, Layers > Style > Night)

Method and every number: README "Night" (https://github.com/danbri/londat/blob/main/cwplans/docklands/README.md#night-added-2026-10-04).
The reference is the owner's six photos of 3 October 2026 in `docklands/reference/night-2026-10-03/` (owner,
2026-10-04: "Keep my photos"; the owner's copyright, not an open licence; no EXIF survived).

- **Lit windows** (`nightCol` in the facade shader): walls dark, window cells lit by use. Homes warm (tinted to the
  photos' #c1a573), lit by flats of three windows with low-frequency noise so flats cluster, about 5% blue-white;
  offices cool white by whole floors (about a third) and bands along a floor; hotels warm and more lit; no registry
  record: a warm mix, fewer lit; under 30 m fewer. A window under one pixel shows the mean light (lit share x
  brightness), first along a floor so lit office floors stay bands, then over all floors: not a dark average.
  Crowns: Newfoundland's diagrid in its top 13 m, One Canada Square's pink-red band and lit pyramid, a soft top band
  on other towers over 90 m.
- **Red aviation lights: a rule, not a survey.** UK Air Navigation Order 2016 art. 222: medium-intensity steady red
  lights on structures of 150 m or more, at the top and at intermediate levels no more than 52 m apart (CAA CAP 1210 /
  CAP 168 practice); the owner's photos show 2 to 4 lights per roof from about 100 m (aerodrome safeguarding near
  London City Airport). Code: `AVL = { min: 100, mid: 150, step: 52 }`. Roof corners (outline turns over 35 degrees,
  at most 4) of every building 100 m or more above its ground, one roof per tower, lights within 5 m merged; from
  150 m also `ceil(h / 52) - 1` intermediate levels with two opposite corners. Measured: 587 lights on 84 roofs (an
  earlier rule gave 4,418 on 950 buildings). Core radius clamped to 0.8 to 1.4 CSS px with a halo of 3.2 times; the
  clamp is in CSS pixels, so a 3x phone shows the size a 1x desktop shows.
- **Riverside lamps** (measured 1,449): every 16 to 26 m, at least 13 m apart, along the EA flood walls within 20 m of
  tidal water (3 m inland) and footpaths within 15 m of the tidal Thames or its creeks; none on inland roads or dock
  quays (they made rows of white and yellow balls). 65% low-pressure sodium orange, the rest warm white LED. Trees
  within 10 m of a lamp are drawn again, up-lit.
- **Reflections**: water marks its pixels in the stencil buffer; at night the LiDAR ground is pushed back in depth so
  ground at the water level does not hide the water. Reflected: lamps, roof lights within 150 m of water
  (exp(-d / 80 m)), the two crowns, and one column of window light per building of 40 m or more within 15 m of the
  water plus its radius (measured 160 columns, 1,769 reflection sprites in all). Each follows the glitter path: from the
  water under the light towards the viewer, to where the depression below the horizon is 0.16 (tangent) more than
  that of the mirror image (water slopes up to about 5 degrees); brightest at the mirror image, fading towards the
  viewer, rippled at about 20 frames a second. The old rule (every streak stretched to 85% of the way down the view)
  made confetti over the docks and a smeared band at the foot of the skyline.
- **Lit signs**: a short cool-white bar on the two longest faces of each office tower of 150 m or more (measured 12).
  No names or logos: the real signs are trademarks, and which face carries one is not in our data.
- **Moonlight** (`MOON`, `moonNow(nm)` once per frame before the sky): Night only and only while the sun is below the
  horizon (full at -6 degrees). Strength k = relative brightness (10^(-0.4 (mag + 12.7))) x extinction (0.25 mag per
  airmass) x altitude ramp x sun-down ramp x (1 - 0.7 low - 0.25 mid cloud). The ground program gets `ml` = tint x K x k x
  sin(altitude) added to `dim` (0 in the pick pass); the facade program gets `mlc` and `md` and adds base x `mlc` x
  max(N . moon, 0) inside `nightCol`, N from `cross(dFdx(wq), dFdy(wq))` (two new varyings `wq`, `ev`). K = 0.16 is a
  drawn choice. `__docklands.MOON` exposes the numbers.
- **The moon's glitter path** (`moonGlitter`): one sprite through the lights' reflection shader (refl = 1), placed along the
  moon's azimuth at D = min(5 km, he / (tan alt - 0.32)) and height so that the mirror image falls at the moon's altitude;
  width 0.03 rad; cached by position. `MOON.noGlitter = true` turns it off (A/B tests); `NIGHT.n.moonGlitter` is its
  intensity. Measured: +8 to +11 mean luma in the column under the moon at the photo time.
- **The river at a measured tide** (`terrainSink`, `tidalMask`): see the sky skill, second pass. `buildTerrain` remembers
  its argument (`terrainLast`) so the tide can rebuild it the same way.
- **Pick buffer was never cleared** (found 2026-10-04): the `gl.clear` of `pickAt` sat inside a `//` comment in the middle
  of its line, so every pick read a buffer holding the previous pick's colours and depth. Fixed; the lesson is the one at
  the top: re-read the whole line.
- **Bloom**: `copyTexSubImage2D` of the frame, a bright pass to a quarter of the width and height, a 9-tap Gaussian
  across then down, added back at 1.2 x. `__docklands.BL.on = false` turns it off (cost in the README: about 9% of a
  SwiftShader frame).
- **Views where the photos were taken** (`?view=rotherhithe|greenland|pier`; each turns Night on). `eyeView(eye, bearing
  from grid north, tilt, horizontal field)` puts the orbit centre 1.2 km along the line of sight. rotherhithe: eye
  (-896, 6.9 m OD, 1150), 43.3, -1, 42 degrees (`promenade-skyline-railing.jpg`); greenland: (-825, 5.3, 1160), 39.7,
  +3.5, 44 (`promenade-skyline-bollard.jpg`); pier: (-740, 6, 140), 83.6, +11, 69 (`clipper-canary-wharf-pier.jpg`).
  Fitted by reading the x positions of landmarks in each photo by eye and a grid search over eye, heading and field
  (RMS 3.5 px of 2000 for the railing photo); side-by-side renders fixed the tilt. The field is horizontal, so a
  portrait phone sees the whole photo frame and more.
- **Calibration**: compare render and photo by numbers (the README table: luma histogram, sky top colour, red points
  above the bank, warm and cool bright pixels, skyline band, water). The measuring script was a session scratchpad
  file, not committed; its definitions are in the README (frames 1000 px wide, luma = 0.2126 R + 0.7152 G + 0.0722 B,
  red = R > 0.45 and R > 2G and R > 2B). Commit the script next time you calibrate. The two Greenland photos bracket the
  model's red-point count (36 and 72 against 39 to 44): the count a photo shows depends on its exposure.

## fp16: why the towers were black on the owner's phone (2026-10-04)

Phone GPUs (Apple's at least) run `mediump` as 16-bit floats. The window hash
`fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453)` collapses there: almost every cell hashes to 0, so no window
lit and the towers showed only red dots. SwiftShader runs `mediump` as 32-bit, so **the headless renderer cannot
show this fault**. Rules: a shader that hashes world positions or large products uses `HIP` (highp where
`GL_FRAGMENT_PRECISION_HIGH`); test the maths with fp16 rounding in Node. Node 22 here has no `Math.f16round`;
round the float32 mantissa to 10 bits instead (exponent range not modelled; enough for this hash):

    node -e "const r=x=>{const b=new Float32Array([x]),u=new Uint32Array(b.buffer),m=u[0]&0x1fff;u[0]=(u[0]&~0x1fff)+((m>0x1000||(m===0x1000&&(u[0]&0x2000)))?0x2000:0);return b[0]},
      fr=x=>x-Math.floor(x),h=(x,y)=>r(fr(r(r(Math.sin(r(r(r(x)*r(12.9898))+r(r(y)*r(78.233)))))*r(43758.5453))));
      let z=0;for(let i=0;i<60;i++)for(let j=0;j<60;j++)if(h(i+7.3,j+7.3)===0)z++;console.log(z,'of 3600 cells hash to 0')"

Measured 2026-10-04: 3,554 of 3,600 cells hash to 0 in fp16 (README: 3,550 on its own grid), 0 in fp32.

### fp16 and WebGL 1 limits, checked without a phone (2026-10-04)

`node cwplans/tools/check-fp16-shaders.mjs` (about 40 s; `--no-browser` for the maths only) captures every shader
the page compiles in headless Chromium, prints per program its precision and its uniform rows, varyings, samplers and
attributes (counted without packing) against the WebGL 1 minimums, and re-runs the risky maths with every intermediate
rounded to binary16 (with exponent range, subnormals and overflow). It fails on a `mediump` case that goes wrong and on a
stale case (the quoted shader text is gone). SwiftShader reports `mediump` as 10 bits but computes in 32: its numbers say
nothing about phones.

Results 2026-10-04: the ground program's glow pulse (`mediump`, `time` unbounded) was off by 0.19 after 10 minutes and
0.37 after an hour: fixed by wrapping `time` to 10 periods of sin(3.3 t). Under the `HIP`/`PRE` fallback (a GPU with no
highp in fragment shaders) the window hash, the sky cloud noise (37 distinct values of 4,096), the ripples, far cloud
coordinates and the moonlight face normal (positions near 5 km step by 4 m) would all fail: every OpenGL ES 3 GPU has
highp, so this matters only for old GPUs. Fragment uniform rows above the WebGL 1 minimum of 16: buildings (prF) 25,
pixel-art pass (ppr) 35, sky 20; varyings: buildings 8 of 8 (the moonlight added 2 vec3).

Only a real phone can confirm: the frame time and the bloom cost on a phone GPU; that the derivative normal
(`OES_standard_derivatives`) gives clean moonlit faces; that `MAX_FRAGMENT_UNIFORM_VECTORS` and `MAX_VARYING_VECTORS` are
above what the programs use (read them with `gl.getParameter` on the phone); that `highp` is really used where `HIP`
asks for it (`getShaderPrecisionFormat`); the look of the glitter paths and the bloom on a small bright screen; memory
with the splats, trees and facade atlas loaded; audio and touch (separate rules above).

## Crown halo by date and overlays (2026-10-04)

Live: https://danbri.github.io/londat/cwplans/docklands/?t=photo (red halo, pyramid faces dark) and
https://danbri.github.io/londat/cwplans/docklands/?t=2022-05-26T22:00&night (purple, Elizabeth line week).

- **Crown halo** (`CROWN`, `crownFor(day)`, `crownNow()`; Layers > "Crown halo colour by date", on): for the page clock's
  *evening* (London date of the clock minus 6 h, so 01:00 belongs to the night before) take a One Canada Square campaign
  whose dates include it (month-only dates cover the month; `days` limits it to those days), else an observation of that
  date (one with a hex first; "pyramid faces" in `what_lit` lights the faces, "faces dark" or "not lit" does not), else a
  neutral warm white and "not known". Data: `registry/sources/lighting/crown-lighting.json` (skill
  `cwplans-crown-lighting`), loaded when Night is on or when the record card or Sky panel asks. The text goes to
  `#crownNote` (Layers, with Night), the record card of cwb-0413 and the Sky panel row "One Canada Square halo"
  (`__docklands.crownText()`). The white apex light is not touched.
- **No new uniform row.** The facade program's `night` became a `vec4`: x = 0 day, 1 night with dark pyramid faces, 2 with
  lit faces; yzw = the halo colour. `check-fp16-shaders.mjs` after the change: prF still 25 fragment uniform rows and 8 of 8
  varyings. A new `uniform vec3` would have been row 26; there is no varying left for anything.
- The halo's sprites (and their reflections) are in their own buffers `NIGHT.ocs`, `NIGHT.ocsR`, rebuilt by `ocsHalo()` only
  when the colour key changes; `buildNightLights()` keeps their positions in `NIGHT.ocsPts` (the counts in `NIGHT.n` are
  unchanged: 1,769 reflections).
- **Overlays** (`OV`, `OVL`, `buildOverlays()`; Layers > "Live state (snapshot)" and "London Datastore (GLA)", all off): one
  build for all ticked layers into four buffers: `OV.solid` (opaque, drawn with the pins, full brightness), `OV.glass`
  (see-through, blended, no depth write, dimmed to 0.5 at night), `OV.flat` (ground outlines, lit like the ground:
  max(night dim, 0.35)) and `OV.tips` (crane tip lights, through `drawLights` in `drawNight`). Heights are m OD as
  everywhere; feet above mean sea level x 0.3048 (`FT2M`), Newlyn datum within about 0.1 m of mean sea level.
- **Taps**: `ovTapPoint` (anchors within 22 CSS px on screen, nearest) runs before the building pick; `ovTapGround` (the
  ray from the tap meets the ground: `groundUnder`, three passes against `groundAt`; then point in ring, holes out, smaller
  layers first, EGR159 last) runs only when the pick finds no building. Each card gives the snapshot time in London time
  and the source's own credit line (`meta.attribution`): "Powered by TfL Open Data", "Source: UK AIS (NATS)", the GLA's
  OGL line with "The GLA cannot warrant the quality or accuracy of the data".
- Measured 2026-10-04 (all layers on): 135 docks, 3 lift outages, 10 cranes (5 lit tips), H4 110 centreline points,
  EGR159 80 ring points, 10 wharves, 623 open-space and 118 conservation-area polygons, 662 venues; 832 tap anchors and
  752 outlines; solid 113,870 triangles, glass 538; `buildOverlays` about 0.3 s with the files cached (SwiftShader host).
  Test matrix (map, `?night`, `?t=photo`, `?view=rotherhithe` x 1600 x 900 DPR 1 and 390 x 844 DPR 3) with every layer on:
  no console error; `?t=photo` mean luma 0.116 and 0.086 (0.094 and 0.066 with the layers off), red 0.086% and 0.061%.

What went wrong first (and the rule):
- **See-through fences round planning outlines** (12 m, alpha 0.45) washed the whole skyline green in `?t=photo`: the photo
  eye stands next to a designated open space outline on the Rotherhithe promenade. Outlines lie on the ground now
  (2.5 m ribbons, 0.7 m up). Check every new layer from the photo views, not only from above.
- **A lid on EGR159** (alpha 0.07 over 7 km2) tinted the whole Isle of Dogs and the sky behind it pink once the camera was
  inside the prism. No lid; walls fade from 0.09 at the top to 0 at the ground.
- **Outlines outside the model floated in the black sky**: `groundAt` clamps to the edge of the terrain grid, so a ring
  that leaves the model box gets walls hanging past the edge. Draw only segments with both ends inside the model.
- **Arc centres among the vertices** (F26): `feeds/live/helicopters.json` lists EGR159's two arc centres as vertices. The
  page draws, in their place, the arc clockwise (bearing from grid north increasing) from the vertex before to the vertex
  after, radius from `arcs` (0.3 NM, 0.55 NM), as UK AIP ENR 5.1 words it ("thence clockwise by the arc of a circle").
- H4 is drawn along `data/river.json`'s centreline from the model's west edge to the point nearest the Isle-of-Dogs
  reporting point; the AIP's precise line is on the 1:50 000 chart (not copied), and the card says so.
- Cultural venue positions are drawn as published; F25 (a constant offset in 10 venue layers) is not corrected here.

## River layer (2026-10-04)

Live: https://danbri.github.io/londat/cwplans/docklands/ (Menu > Layers > River). Data and methods:
skill `cwplans-river-and-water`, "On the 3D page and the atlas".

- **Its own file**, `docklands/river-layer.js` (like `sky.js`), so that agents working in parallel on `index.html` meet
  only seven one-line hooks: the script tag; `DocklandsRiver.load()` after the overlay files load and
  `DocklandsRiver.build({ S, G, F, tips, hits, polys, n })` before the upload in `buildOverlays()`; one draw line for
  `OV.rclock`; `DocklandsRiver.extendCard(l)` in `showInfo()`; `DocklandsRiver.init({...helpers})` before
  `window.__docklands`. The file adds the Layers section (after `#ovLdsNote`), the Credits block "River and water", a
  row in the Sky panel and its CSS itself. The main script binds `input[id^="ov_"]` before `init`, so the file binds its
  own six inputs.
- **Clock parts in their own buffer.** Boats and lock badges change with the page clock: `OV.rclock` (opaque, full
  brightness), rebuilt once a minute of page clock while either layer is on; their tap entries carry `rclk` and are
  swapped in `OV.hits` without rebuilding the other overlays. A new clock day rebuilds everything (PLA notices are by day).
- Static parts go to the shared overlay buffers: piers and badges in `S`, route lines and notice outlines in `F` (on the
  water: max(ground, tide level) + 0.5 to 0.6 m), notice areas in `polys` for the ground tap.
- Labels: Wikidata and OSM named ships and the two swim-water chips are `labels` entries with `river: true`, removed and
  added on each build. A null name broke `placeLabels` (it reads `name.length`): every label needs a string name.
- Measured 2026-10-04 (all six on, clock 12:45 BST Sunday): 8 piers, 11 route legs, 3 to 4 boats, 7 locks, 7 notice
  outlines (3 port-wide in the list), 2 swim markers, 134 moorings, 51 houseboats, 7 PLA visitor moorings, 19 ships,
  21 labels; 237 tap anchors, solid 2,464 triangles; build 6 to 20 s on SwiftShader including the first file loads.
  Test results of the photo views: README-style numbers in the ACTIVITY-LOG entry of that day.
- Tower Bridge's card (Wikidata Q83125) links the lift times page and says why they are not copied (terms).

## Credits and the window lock (2026-10-04)

Owner, 2026-10-04: "Move credits into main menus. Ensure user actions cant resize zoom dragdrop etc the containing os/app
window". Commits 6064852 (3D page) and 4405c42 (atlas, What's on).

### Credits

- **Where they are.** Menu > About > "Credits and data licences" (`#credits`), grouped: map data; ground, heights and river;
  buildings, occupants and registers; trees and facade photos; sky, weather and tide; live state and live data; London
  Datastore; music and software. Each source has its licence and link. The spans that say what is shown now
  (`#attribImg`, `#attribTrees`, `#attribFac`, `#attribSky`) live in its first line; `sky.js` finds `#attribSky` there and
  does not append to the corner. `#facCredit` and `#attrib` (the `A.meta.sources` line) are in the section too.
  A new layer or source adds its line here, not on the city. Record cards keep the credit of the record shown.
- **The corner.** `#attribLine` holds only `© OpenStreetMap contributors` (linked to https://www.openstreetmap.org/copyright)
  and "credits". `ATTR.start()` runs when the hud clears (the model is drawn); the line folds after 5 s, or at once on a
  pointer down on the canvas or a label or a wheel, to the round (i) button `#attribI` in the same corner, which opens the
  Credits section. Measured: shown from about 3 to 4 s after load to 7.5 to 9.5 s (headless, both sizes).
- **The rule followed:** OSMF Licence/Attribution Guidelines, "Interactive maps"
  (https://osmfoundation.org/wiki/Licence/Attribution_Guidelines, revision 14786 of 2026-09-10; adopted by the OSMF board
  2021-06-25): "You may use a mechanism to fade/collapse the attribution under certain conditions: [...] automatically on
  map interaction such as panning, clicking, or zooming; automatically after five seconds." and "If the attribution has
  been collapsed, the user must still be able to find the licence information if they look for it, for example from an
  '(i)' button in the corner of the map or an 'About' option in a menu." Text must be legible: the line is 11 px, #e8eaec
  on #0d1013d9. Keep the OSM link in the page source: `check-data-register.mjs` looks for it.
- **Other licences.** OGL v3.0 and CC BY ask for an attribution statement, not a place on the map: the Credits section is
  enough. Toasts are over the city, so they carry no credit text (ground image, trees, crime: the credit stays in the
  drawer note).
- **Atlas** (https://danbri.github.io/londat/cwplans/atlas/#map): Leaflet's attribution shows the OSM
  credit only (`setPrefix(false)`); it folds the same way to `#attrI` (map `movestart zoomstart click`, or 5 s); the (i)
  shows it again. EA, UKHO, ONS, HMLR, FSA, Historic England, Wikidata and Leaflet are listed in "Data and licences".

### Window lock

The page's own gestures are pointer events on the canvas and the labels. Everything else must leave the window alone:

- Viewport `width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover`.
- `html`, `body` fixed at `100dvh`, overflow hidden, `overscroll-behavior: none` (no rubber-band, no pull-to-refresh, no
  trackpad swipe-back in Chrome); `body` `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`;
  inputs, selects and text areas get `user-select: text` back.
- `touch-action: pan-y` on `#drawer`, `#drawerBody`, `#sheetBody`, `#qres` (native scroll; no pinch, no double-tap zoom).
  A scroll container resets the ancestors' touch-action, so the list scrolls although `body` is `none` (measured: a touch
  drag scrolled `#drawerBody` 467 px). Buttons and labels: `manipulation`.
- Listeners: `wheel` with ctrl or meta, capture, `{passive: false}` prevented (the canvas's own wheel zoom still runs);
  ctrl/meta + `+ = - _ 0` prevented; `gesturestart/change/end` prevented (Safari); `touchmove` with two fingers, or outside
  the three scroll lists, prevented; `contextmenu`, `selectstart`, `dblclick`, `dragstart` prevented outside fields; images
  and links `draggable=false`. `dragover` + `drop` on window always prevented; a dropped audio file goes to `vizStartFile`
  like "Play your own file" (a drop is not a user activation, so a phone may need the mini player's ▶ tap).
- A two-finger pinch on the open drawer closed it (the first finger's move read as a swipe left). The swipe now ignores a
  non-primary pointer.
- Atlas and What's on are documents: they keep page scroll (`touch-action: pan-x pan-y` on `html`, which forbids pinch and
  double-tap zoom) and selectable text; the same listeners otherwise; the atlas map area is `touch-action: none` and
  Leaflet keeps its own pinch zoom.

Test (CDP `Input.dispatchTouchEvent`; `synthesizePinchGesture` and `synthesizeScrollGesture` do nothing in this headless
Chromium, on the old page too, so they prove nothing): two fingers moving apart over the top bar, the corner credit and the
drawer gave `visualViewport.scale` 5 on the old page and 1 on the new. On the canvas: drag yaw -0.72 rad, pinch distance x
0.29, pinch with a finger starting on a label x 0.19, twist +0.50 rad, scale 1, `scrollY` 0. Ctrl+wheel over the city and
the drawer: scale 1, `devicePixelRatio` and `innerWidth` unchanged. Desktop 1600 x 900 and phone 390 x 844 DPR 3: no
console error.

Only a real phone can confirm: iOS Safari ignores `user-scalable=no` (since iOS 10); the lock there rests on `touch-action`
and the `gesture*` and `touchmove` listeners. The edge swipe back (iOS Safari, Android gesture navigation) is the operating
system's and a page cannot stop it. Pull-to-refresh, the long-press callout, text selection loupes and the drop of a file
from another app need a real device to see. The headless test shows the events are prevented, not what each OS does.

## Works in progress and the day view from Greenland Pier (2026-10-04)

Live: https://danbri.github.io/londat/cwplans/docklands/?view=greenlandday&t=2026-10-04T11:30 (then Menu >
Layers > Works in progress > Construction sites). Data and rules: skill `cwplans-construction`.

- **Layer** (`ov_works`, off; `OVL.works` = `../registry/sources/construction/sites.json`, 1.75 MB, loaded on first tick):
  `worksBuild()` inside `buildOverlays()`. Per site in the model box: the footprint as a ground ribbon (`ovRibbon`, `OV.flat`)
  coloured by status (orange on site, yellow approved, green completed in 2 years, blue proposed, grey commenced long ago);
  on site with a height: a frame of thin edges (outline at the top, four uprights at the outline's extreme points) when the
  footprint is 6,000 m² or less, else a thin mast at the centre; NOTAM cranes matched to the site; the height built so far
  (`current.top_m_od` from `facts.json`) as a grey prism, a core at 45% of the outline. Heights m OD: PLD `max_height` as
  entered, else storeys x 3.2 m above the ground, else the developer's height above the ground (`worksTop`).
  Measured (all on, 2026-10-04): 386 sites drawn, 74 frames, 10 cranes, 2 built prisms; no console error at 1600 x 900 DPR 1
  and 390 x 844 DPR 3 from `?view=rotherhithe`, `greenland`, `pier`, `greenlandday` and the default view.
- **What failed first:** see-through walls (`ovFence`, alpha 0.07) for the approved height: from the photo views the walls of
  74 sites stacked into orange blocks over the skyline. Edges only now. The built prism in `OV.solid` was full-bright white at
  night: it is in `OV.flat` (lit like the ground). A comment put at the end of a `prism(...)` call commented out the rest of
  its one-line block (`node --check` caught it): the rule at the top of this skill again.
- **Taps**: a hit point at the frame top (`OV.hits`) and the footprint as a ground polygon (`OV.polys`, priority 0, before the
  London Datastore outlines). The card (`worksCard`): status with rule and confidence, dates with their source record,
  approved figures (planning register and developer or press, with links), the frame height and where it came from, the built
  height with its photo method, developer and contractor with sources, NOTAM cranes, Street Manager, OSM ids, Wikidata items
  (not "low"), brownfield references, planning references linked to the borough register, the description, the footprint
  source and a one-line source note; the full credits are in Menu > About > Credits ("Works in progress").
- **`?view=greenlandday`** (no button): the owner's wide day photo `docklands/reference/day-2026-10-04/pier-wide-skyline.jpg`.
  Eye (-830, 4.5 m OD, 1158), heading 51.9° from grid north, tilt 6.45°, horizontal field 99.9°, `night: false`. The camera of
  `tools/solve-photo-sun.mjs` has a roll of +0.65° that `eyeView` cannot take; refitted with no roll over the same four tower
  tops: rms 2.7 px. Add `&t=2026-10-04T11:30` for the day sky at the photo time (11:30 BST from the bitt shadows).
- **Calibration against the photo** (render 1288 x 966 at DPR 2 = 2576 x 1932, the photo's size; landmark points projected
  with `__docklands.CAM`; photo pixels read by eye):

  | landmark | photo (px) | render (px) | dx, dy |
  |---|---|---|---|
  | Newfoundland crown top (cwb-0451) | 692, 856 | 688.5, 857.7 | -3.5, +1.7 |
  | Landmark Pinnacle roof (cwb-0577) | 751, 807 | 752.9, 807.3 | +1.9, +0.3 |
  | One Canada Square apex (cwb-0413) | 970, 903 | 974.0, 899.9 | +4.0, -3.1 |
  | Citigroup Centre roof sign, x only (cwb-0520) | 1100 | 1097.4 | -2.6 |
  | 22 Marsh Wall roof (cwb-0641, not in the fit) | 857, 917 | 856.9, 921.2 | -0.1, +4.2 |

  Before the refit (tilt 6.8 from the camera with roll): dy +3.4 to +10.7 px. Tones (frames 1000 px wide): mean luma photo
  0.466, render 0.462 (with `&t=` day sky); skyline band (rows 240 to 330) 0.558 and 0.540; sky top colour photo (49, 76, 128),
  render (68, 115, 198): the drawn sky is lighter and more saturated than the photo's polarised blue.
- **`?view=greenland` by day**: it is the night bollard photo's framing (heading 39.7°, field 44°), from an eye 5 m from the
  wide photo's. The bearings agree: the four landmarks' bearings from the two eyes differ by at most 0.3°. Not changed.
- **`?view=plane`** (no button; 2026-10-05): the owner's evening photo from an aircraft window,
  `docklands/reference/plane-2026-10/evening-thames-from-plane.jpg` (1195 x 689). Eye (211, 802 m OD, -845) over Poplar,
  heading 223.84° from grid north, pitch -13.56°, **roll +9.18°** (the first view with a roll: `cam.roll`, applied by
  `rolledUp` to the look-at up vector; `setView` and `setEye` clear it), horizontal field 56.9°, `night: false`. Add
  `&t=2026-10-05T17:40` for the evening sky. Solved with `tools/view-mcp/solve.mjs` (skill `photo-view-reconstruction`):

  | evidence | photo (px) | camera / page (px) | error |
  |---|---|---|---|
  | Newfoundland crown (cwb-0451) | 363, 600 | 356.3, 596.0 / 356.2, 595.7 | 7.8 |
  | Landmark Pinnacle roof (cwb-0577) | 301, 506 | 302.3, 517.0 | 11.1 |
  | Greenland Pier pontoon (weight 0.5) | 280, 421 | 274.9, 423.5 | 5.7 |
  | 32 shoreline pixels (Thames, Greenland Dock) | | distance to the OSM outline | 0.1 to 11.6 |
  | hold-out: Rotherhithe north shore, 7 pixels | | fitted without them | rms 7.7 |
  | hold-out: Greenland Dock west end | 578, 383 | 560.9, 382.8 | 16 |
  | hold-out: Sir John McDougall Gardens (fails: misidentified) | 107, 497 | 147.5, 493.3 | 41 |

  rms 4.8 px over 43 observations. The page's own MVP agrees with the solver to 0.2 px. Tones (1195 x 689, DPR 1, map style,
  `&t=` evening sky): mean luma photo 0.507, render 0.555; top third 0.651 and 0.850 (south London beyond the model box,
  4.5 km south of the eye, is the page's sky colour); lower two thirds 0.434 and 0.408. Side by side:
  `reference/plane-2026-10/compare-photo-render.jpg`. No console errors at 1600 x 900 DPR 1, 390 x 844 DPR 3, 1195 x 689.
- What the model lacks in this view: buildings finished after the LiDAR (the red-brick tower in front of One Canada Square and
  others) and every crane; the 30 Marsh Wall core and 25 Cuba Street are drawn only through this layer.

## Location and heading: the locate button (2026-10-04)

Owner, 2026-10-04: "Add a geopositioning position that takes permissioned device location/orientation via webplatform
APi and positions map/view accordingly, following conventions familiar from mainstream apps." Commits cc1ebabc (3D page)
and e78a8671 (atlas, and the hold fix on both).

- **Code**: `docklands/locate.js`, loaded after the inline script. It reaches the page only through `__docklands`
  (`geo`, `groundAt`, `toast`, `cam`, `draw`, `PIX`) and `DocklandsLocate.after(ctx)`, one line at the end of `render()`
  beside `DocklandsSky.after`. Its CSS and DOM are injected (`#locBtns`, `#locSvg`, `#locMsg`), hidden in `?capture`.
  Test hook: `DocklandsLocate.state` (mode, smoothed fix in model metres, grid heading, source, pitch, watching, orient,
  outside, message, last error code, grid convergence), `DocklandsLocate.off()`, `showEdge()`.
- **The button cycle** (Google Maps / Apple Maps): `off` (grey crosshair) -> tap: permission asked now, never on load ->
  `waiting` (pulsing) -> `centred` (blue crosshair, filled centre) -> tap: `heading` (filled arrow; the view turns with the
  compass) -> tap: `centred`. A drag, twist, view button, search or anything else that moves `cam.tx/tz/yaw` drops to
  `located` (blue outline; the dot stays); a tap centres again. Zoom (wheel, pinch without pan) and tilt keep following.
  Hold 0.8 s: off. The follow loop notices another mover by comparing the camera with what it last set (`S.set`): no
  hook in the gesture code was needed.
- **The eye button** (shown in `heading` and `eye`): "look through the phone". `cam.eye` at the fix, ground (`groundAt`,
  the LiDAR DTM, so the deck or the water on a pier) + 1.6 m; yaw from the heading, pitch from the elevation of the
  back camera, clamped to +/-63 degrees; vertical field 1.05 rad; no roll. Tap it again (or the locate button) to leave;
  a drag leaves it to `located`. Chosen over a long press because a long press is not discoverable.
- **Position**: `watchPosition` with `enableHighAccuracy`, timeout 20 s, `maximumAge` 5 s; stopped on `visibilitychange`
  hidden and restarted on visible. `geo(lon, lat)` is the page's own transform (`A.meta.geo`, a quadratic fit, max error
  0.03 m against its own source): checked against proj4 BNG (7-parameter Helmert): Canary Wharf DLR 51.5051,-0.0209 ->
  (-97.9, -19.4), proj4 (-96.0, -19.5); 51.4953,-0.0329 -> (-901.3, 1092.9), proj4 (-899.5, 1092.7). Note: 51.4953,-0.0329
  is the Greenland lock entrance; the pier pontoon is 51.4947,-0.0319 -> (-830.1, 1157.7), the places list's pier.
  Jitter: a jump over max(30 m, 2 x accuracy + current accuracy) or a fix older than 15 s snaps; else the dot moves by a
  share k = 0.25..0.8 that grows when the new fix is more accurate. A later timeout while a fix exists is ignored.
- **Heading**: grid bearing = true heading + grid convergence (`trueToGrid`: the grid bearing of true north from `geo` at
  the fix; -1.55 degrees at Canary Wharf). Magnetic declination (about 1 degree in London) is not applied: below compass
  error. Android/Chrome: `deviceorientationabsolute`, full W3C rotation R = Rz(alpha) Rx(beta) Ry(gamma); heading of the
  horizontal part of (screen-up + back-camera direction): the first serves a flat phone, the second an upright one, and
  for a tilt about the device x axis they agree, so the sum never vanishes. Screen-up in device axes is
  (sin a, cos a) for `screen.orientation.angle` a. iOS: `webkitCompassHeading` + screen angle, and
  `DeviceOrientationEvent.requestPermission()` called inside the tap (tap 2 or the eye button) before any await; Android
  needs no prompt, so the compass starts with tap 1 and the beam shows at once. No absolute heading: GPS `coords.heading`
  when `speed` > 1 m/s; else no beam, and a toast says so after 2.5 s.
- **Smoothing that failed first**: averaging unit vectors (v += (v' - v) k) stalls when a reading is opposite the mean:
  v(1 - 2k) keeps the old direction for ever (the headless test turned 270 -> 90 degrees and stayed at 62). Now: step
  along the shorter arc, r = c + angDiff(r, c) k. Camera easing is by time (k = 1 - exp(-dt / 0.25 s)), not per frame:
  SwiftShader draws a frame in about 2 s and per-frame easing took 20 s to settle.
- **A tap after the hold was swallowed**: the hold replaces the button's icon, so the pointerup lands on a removed node and
  no click follows; the "this click ends a hold" flag stayed set and ate the next tap. The flag is cleared on pointerdown.
- **Drawing**: an SVG overlay under the labels, from `MVP` each frame: the accuracy circle as 48 ground points projected
  (perspective-correct), the dot 8 px, the beam a 60-degree 56 px gradient wedge along the projected heading. Always on
  top of the buildings (as the apps). No shader code, so `check-fp16-shaders.mjs` is not affected.
- **Outside the model box** (`A.meta.extent`): `#locMsg` "You are outside the model area: 2.4 km west of it" (distance to
  the box, direction by grid bearing less convergence) and "Show where I am": camera at the nearest edge (60 m in),
  yaw towards the person, pitch 0.3, distance 900 m; mode `located`.
- **Errors**: code 1 -> how to allow it in the site settings (and iOS Location Services); 3 -> "took too long" with Try
  again; 2 -> "not available, check location is on" with Try again; `!isSecureContext` -> needs https; no
  `navigator.geolocation` -> said. Without permission the page works as before.
- **Privacy**: no request carries the position, nothing is stored, the URL does not change (About > "Your location"; the
  atlas says the same under the map and adds that map tiles around any place viewed come from tile.openstreetmap.org).
- **Atlas** (https://danbri.github.io/londat/cwplans/atlas/#map): a Leaflet control at the bottom right
  (38 px above the corner so the (i) stays clear), `map.locate({ watch: true, enableHighAccuracy: true })`, `L.circle` with
  the accuracy and an `L.circleMarker` dot; tap = ask and centre (zoom 17 or closer), `dragstart` -> located, tap = centre,
  hold = off; no heading (the map does not rotate). Hook `__atlasLocate.state`.

Test (headless Chromium, SwiftShader WebGL; Playwright `permissions: ['geolocation']`, `setGeolocation`, compass by
`dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha, beta, gamma, absolute: true }))`): 3D page
29 checks at 1600 x 900 DPR 1 and 28 at 390 x 844 DPR 3 touch (no wheel there), all pass on 2026-10-04 (after the Works in progress
layer landed): no geolocation call on load; denied message (the denial is stubbed: headless Chromium leaves the prompt
open and the mode stays `waiting`; CDP `Browser.setPermission` from a page session did not deny); first fix in under
60 ms and view centred in 3.3 to 7.7 s (SwiftShader frames); alpha 0/270/180/45 -> heading 358.45/88.38/178.38/313.35
grid, camera yaw error under 0.6 degrees once settled; tap 3 stops turning; touch drag (CDP touch events) and mouse drag
-> `located` with the dot; wheel keeps `centred`; eye mode east at 88.3 degrees grid with a level horizon, beta 120 ->
pitch 30; visibility hidden stops the watch and the compass; outside (Trafalgar Square) "2.4 km west" and the edge view at
x -5090 looking west; hold -> off and the next tap works; no request with the position; URL unchanged; no console error.
Atlas: 9 checks x 2 sizes pass. Wait for convergence by polling in tests, never a fixed sleep: SwiftShader frame times
change whenever another layer lands.

Only a real phone can confirm: the iOS motion permission prompt and the location prompt; that `webkitCompassHeading` is
right when the phone is upright (Apple documents it for the device top); compass calibration and magnetic interference
near steel towers; GPS accuracy among the towers (multipath often gives 30 to 100 m) and under the DLR; how the beam and
the eye mode feel with real sensor noise; that `deviceorientationabsolute` fires on the owner's Android browser; that the
watch restarts after the phone sleeps; battery use with high accuracy on.

## Ships (AIS) (2026-10-04)

Live: https://danbri.github.io/londat/cwplans/docklands/#at=-4330,-90,500 (the Pool of London: HANSEATIC
SPIRIT alongside HMS Belfast on 4 October 2026). Data, licences and the review flag: skill `cwplans-river-and-water`, "AIS:
Open Waters" and "Review before scaling" (AISHub and aisstream.io shown for scoping by the owner's decision of 2026-10-04).

- **File** `docklands/ships-layer.js` (like `river-layer.js`): `DocklandsShips.init(ctx)` gets the same helpers as the river
  layer; index.html draws `OV.ships` right after `OV.rclock` at full brightness. Layers > River > "Ships (AIS), live", **on by
  default** (owner: "Add to live by default now").
- **Data path.** On load: the committed `../feeds/river/ais.json` at once, then `GET https://ais.openwaters.io/v1/vessels?bbox=
  51.474,-0.095,51.528,0.085` from the browser (anonymous, `access-control-allow-origin: *`, no key), again every 60 s while
  the tab is visible and the layer is on; `visibilitychange` stops and restarts it; an error or 429 doubles the pause up to
  16 min. One request a minute is far under the 120-a-minute limit.
- **Private craft** are filtered in the page with the tool's rule (`DocklandsShips.isPrivate`): ITU 36/37, class B (from
  `msg_type`) without a commercial type, or no class and no commercial type. The live snapshot has no `class` field: class A
  is inferred from `PositionReport`/`ShipStaticData`. Counted in the note under the checkbox, never drawn.
- **Marker**: a white hull along the heading (else the course), length and beam from AIS (minimum 14 m x 4 m so small
  boats stay visible), a plate and a mast coloured by type (passenger orange, high-speed cyan, tug yellow, cargo green,
  tanker red, aids to navigation violet), and an arrow ahead of the bow, longer with speed, only when under way (not moored,
  at anchor or aground, and over 0.5 kn). Ships of 60 m or more get a label. Heading 0 = north = -z, east = +x.
- **Taps**: `OV.hits` entries with `ais: true`. `buildOverlays()` replaces `OV.hits`, so a 1 s timer puts the ship hits
  back when they are missing (the river layer's clock does the same through `rebuildClock`). The card: name, type, length,
  speed, course, heading, status, destination, last heard (London time), MMSI, IMO, call sign, flag, the event's source and
  its attribution, a scoping/review line for AISHub and aisstream.io, the Open Waters record link, "not for navigation".
- **Credits**: Menu > About > Credits, "Ships (AIS)" (Open Waters AIS; AISHub; aisstream.io; private craft not shown).
- **Measured** (2026-10-04, mocked live snapshot of 108 features): 87 in the list after the filter, 21 private craft not
  shown, 27 outside the model box (Royal Docks margin), 60 drawn; HANSEATIC SPIRIT 71 m from HMS Belfast's OSM point,
  moored, source aishub. Matrix and the real-fetch run: see the activity log of 2026-10-04.
- **Positions are now**, not the page clock (`?t=`): the card and the note say so. A track replay for the clock would need
  `/v1/vessels/{mmsi}/track` (48 h anonymous) per vessel: not built.

## London Datastore facts on the building card (2026-10-04)

`feeds/london-datastore/lds-building.js` (shared with the atlas dossier) and two lines in `selectBuilding`: a
`<div id="ldsB">` in the card and, after the card is written, `LdsBuilding.load('../')` then
`LdsBuilding.html(ab.id, esc)` (heat demand, solar potential, the LSOA and its 2021 Census figures, venues and other
records placed in the building, each with key and confidence; data `registry/sources/lds/`, made by
`tools/join-lds.mjs`, skill `cwplans-london-datastore`). Nothing is drawn in the city. Credit in Menu > About >
Credits, "London Datastore". Tested headless (SwiftShader): rotherhithe, greenland, pier x 1600x900 DPR 1 and 390x844
DPR 3, no console error; the card of cwb-0413 shows heat, solar and the LSOA context.

## Navigation: momentum, ground limit, share (2026-10-05)

Owner, 2026-10-05: "Also pls add momentum to visual navigation". Code: `docklands/nav.js`, loaded after `locate.js`. It
reaches the page through `__docklands` only, plus listeners added after the page's own (window capture to take a camera
snapshot before a move, `cv` and `#labels` bubble listeners to read the result after it). Test hook: `DocklandsNav`
(`state`, `fling(v, t)`, `tick(now)`, `stop()`; `state.manual = true` stops the rAF loop so a test can step time).

- **Momentum** (drag, pinch, twist; map and pixel art): the release velocity is the camera's own motion (tx, tz, yaw,
  pitch, ln dist) over the last 80 ms of moves, from `event.timeStamp`. No momentum when the finger was still for more than
  60 ms before it lifted, or when a part is slow (pan under 0.25 view distances a second, turn or tilt under 0.3 rad/s, zoom
  under 0.4 ln/s); caps 3 distances/s, 5 rad/s, 2 rad/s, 3 ln/s. Decay is by time: each part follows s0 + v TAU (1 - e^(-t/TAU)),
  TAU 0.35 s, ended 3.2 s after the release, so a frame rate of 2 (SwiftShader) and 120 (a phone) end in the same place.
  Stopped by any pointerdown (anywhere), a wheel, Escape, a hidden tab, `prefers-reduced-motion: reduce` (no momentum at
  all), the locate button's follow modes (centred, heading, eye: `fling` refuses), a free camera (`cam.eye`), and anything
  else that moves the camera (a view, a search, a flight, the locate follow loop): each step compares the camera with what
  it last set, the same rule `locate.js` uses. Two fingers that lift within 80 ms of each other keep the pinch's velocity.
- **Measured** (headless, SwiftShader; CDP input with explicit `timestamp`s, because at 2 frames a second each
  un-timed `page.mouse.move` waits about 3 s for a frame and every gesture reads as slow): one fling stepped at 2, 60 and
  120 steps a second ends within 2e-12 of the closed form; a fast drag flings (yaw -5 rad/s, capped) and a press stops it
  dead; hold 200 ms before release and a slow drag: no fling; a two-finger twist plus spread flings yaw and zoom (touch);
  `setView` during a fling stops it; in locate `centred` mode `fling` returns false and the follow still reaches the fix;
  reduced motion: no fling. 1600 x 900 DPR 1 (mouse) 7/7 and 390 x 844 DPR 3 (touch) 8/8, no console error.
- **Ground limit** (owner, 2026-10-05: "forbid view to very casually spin upside down so we look up from below at a place.
  But we will want to be able to force past that for looking at pools, docks, tube, underground mall"). The eye
  (`ty + dist sin(pitch) / vz`, at x, z of the orbit) stays 1 m above `groundAt` at its own x, z (the LiDAR DTM: the
  ground, a deck, or the water surface the LiDAR saw; a live tide above that is not used). Only a move that brings the eye
  closer is changed: within max(6 m, 2% of the distance) of the wall the tilt and zoom part is scaled by
  (clearance - 1 m) / zone (at least 0.06), and a move that would cross is cut at 1 m by bisection; pan and turn keep
  going unless they alone run into rising ground. Momentum meets the same wall and loses its tilt and zoom speed there.
  Views that start under 1 m (none of the photo views do) are left alone until a move goes further down.
  The page's drag clamp calls `DocklandsNav.pitchMin()`: -0.6 above ground (as before), -1.35 below ground, 0.2 in pixel art.
- **Pass-through**: a push against the wall for 0.6 s (3 or more blocked moves) or 480 px of blocked finger travel
  clicks: `navigator.vibrate(15)` where the browser has it, a ring in the middle of the screen that fills while the push
  lasts and snaps, a line "Below ground. Push up to come back.", and a `docklands-nav-pass` event (`detail.to`). Going
  down it does what the Below ground button does: opens the depth gauge and, if no level is set, cuts the model at the
  street level under the eye minus 1 m; the eye is put 1.5 m under the surface (pitch towards -1.35; the target moves
  down only when the pitch cannot reach). The rest of that gesture does not tilt or zoom on (`S.hold` until the fingers
  lift, or 400 ms with no wheel). Below ground the wall is 1 m under the surface and the same push brings the eye 1.5 m
  above it and closes the gauge (its cross takes the cut away). "Below ground" turned on from the menu with the eye
  above the surface: the eye goes down through the surface with no click (the visitor already chose it).
- **Measured** (`DocklandsNav.clearance()`, `isUnder()`, `state.passes`): a 300 px drag up in 0.3 s stops at clearance
  1.00 m, pitch 0.0041, no pass (19 blocked moves); 1.2 s more push: one pass, one event, gauge open, cut 4 m OD,
  clearance -1.5 m; a fling at -2 rad/s stops at 1.00 m; six wheel notches in: 2.29 m; a two-finger pinch with one finger
  on the "Limehouse" label: distance 1500 to 443 and no card opened. 1600 x 900 DPR 1 (mouse) and 390 x 844 DPR 3 (touch).
- **Only a real phone can confirm**: the click. `navigator.vibrate` is not in iOS Safari (any iOS browser: they all use
  WebKit), so iPhones get the ring and the line only; Android Chrome vibrates only after a user gesture on the page and
  not in battery saver or with touch vibration off in the system settings. Headless Chromium returns true and does nothing.
  Also how the soft wall feels at 60 to 120 frames a second, and whether 0.6 s is the right push.
- **Share this view** (owner, 2026-10-05: "add a share view action in side menu so we can share url with #blahblah").
  Menu > views group > "Share this view" (`#shareBtn`, injected after "Below ground"; the link is also shown under it,
  `#shareOut`, selectable). On a touch device with `navigator.share` the system share sheet opens; else the link is copied
  (`navigator.clipboard`, then `execCommand('copy')`) and a toast says so. The page URL's hash is replaced
  (`history.replaceState`) only when Share is tapped; nothing rewrites it while the camera moves. The shared URL drops
  `?view`, `?t`, `?night` and `?pixel` (the hash carries them) and keeps other parameters (`?capture`).
  Hash, `v=1` first, keys in this order, unknown keys ignored on load:

  | key | holds |
  |---|---|
  | `c` | target x, z, y (m, 0.1), distance (m), yaw, pitch (rad, 4 decimals) |
  | `f` | `h` + horizontal field (a photo view's lens) or the vertical field, rad |
  | `rl` | roll in degrees (`?view=plane`) |
  | `e` | free camera eye x,y,z and target x,y,z (drone flights; never the locate eye mode) |
  | `vw` | the view button that was pressed, applied first (its night, cut and building mode) |
  | `n` | Night 1/0; `t` the page clock (`2026-10-04T23:56`, London time) or `now`; `u` Below ground (gauge open) 1/0 |
  | `on`, `off` | every Menu checkbox whose state differs from its HTML default (id; Glow chips as `glow-<kind>`), so layers added later (KML, river, ships) are carried with no change here |
  | `r` | radio groups not at their default, `name:value` (style, ground image, buildings, splats) |
  | `s` | selects not at their default, `id:value` (colour by, splat set) |
  | `g` | ranges not at their default, `id:value` (cut, vertical scale, storey, ...; `skyYear` against its max) |
  | `id` | the record on the card: a `cwb-` id, a label's Wikidata id, or `l:` + label name |
  | `cap` | `?capture` look |

  Example (1600 x 900 test): `https://danbri.github.io/londat/cwplans/docklands/#v=1&c=-512.3,321.1,12.3,2345,1.1235,0.4321&f=0.9&n=1&t=2026-10-04T23:56&u=1&on=showTrees,glow-finance,ov_works&off=crownDate,showLabels&s=colourBy:height&g=cut:-5,vz:2&id=cwb-0413`.
  On load (`DOMContentLoaded`, after sky.js) the order is: view, clock, radios (waits for pixel art, which saves and
  replaces the camera), checkboxes, selects, gauge, ranges, Night, capture, camera, then the record (waits for the
  atlas). A bad number keeps the default; ranges are clamped to their min and max. `#at=x,z[,dist]` still works (no
  `v=1`: nav.js leaves it to the page). **Never the visitor's location**: `locate.js` state is not read except its mode;
  while the view follows the location (centred, heading, eye) the link has no camera and the toast says why.
- **Measured** (share test): the round trip restores camera to the rounding (0.05 m, 5e-5 rad), every Menu input,
  Night, gauge, clock and record; sharing the restored page gives the same hash; mean luma 41.04 and 41.13 (of 255),
  mean absolute difference 0.95 (live ships and rounding); `?view=plane` keeps its roll 9.18 and field; a hash of bad
  values (`c=abc`, `vz:999`, unknown keys, `cwb-99999`) loads with no error (camera default, vz 5); follow mode gives no
  `c=`. 1600 x 900 DPR 1 and 390 x 844 DPR 3.
- **Only a real phone can confirm**: the share sheet (`navigator.share` needs a secure context and a user tap; headless
  has none, so the clipboard path is what was tested), and clipboard permission prompts in Safari and Firefox.

## KML (2026-10-05)

Owner, 2026-10-05: "Also look into basic KML support". Live: https://danbri.github.io/londat/cwplans/docklands/
(Menu > Layers > My KML) and https://danbri.github.io/londat/cwplans/atlas/#map (Layers box, "KML").

- **Files.** `docklands/kml.js`: an ES module with no dependencies, shared by both pages (`readKml`, `parseKml`, `writeKml`,
  `toGeoJSON`, `placemarksFromGeoJSON`, `kmlColor`, `download`). `docklands/kml-layer.js`: the 3D page's layer, a module.
  `atlas/kml-atlas.js`: the atlas side. index.html has three hooks only: the module tag after `locate.js`; the line
  `globalThis.DocklandsKMLctx = {...helpers}` before `window.__docklands` (the page script is an IIFE, so a module can reach
  its helpers only this way; modules run after it, so the object exists when the layer starts); one draw line after
  `OV.glass` that draws `OV.kml` with the depth mask on and `OV.kmlA` (see-through) with it off. The atlas has one module tag.
- **Supported** (KML 2.2, any namespace, by local name): Placemark with Point, LineString, LinearRing, Polygon (outer and
  every inner boundary), MultiGeometry, gx:Track and gx:MultiTrack (as lines); name; description and Snippet as plain text;
  ExtendedData (Data with displayName, SchemaData/SimpleData with the Schema's displayName); Style and StyleMap by id (the
  "normal" pair), inline Style, LineStyle colour and width, PolyStyle colour, fill and outline, IconStyle colour and scale;
  colours are `aabbggrr`; Document and Folder nesting (the path shows on the card); `visibility` 0 on a feature or an ancestor
  (counted, not drawn); altitudeMode clampToGround, relativeToGround, absolute (gx: seafloor modes as ground); extrude for
  polygons and lines above the ground (walls); Camera and LookAt on the Document or a feature, with gx:horizFov; KMZ.
- **Not supported** (counted in the file's note): NetworkLink (listed with its href, never fetched), GroundOverlay,
  ScreenOverlay, PhotoOverlay, Tour, Model, Region and LOD, BalloonStyle templates, styles in another file
  (`other.kml#id`), icons from the file (a pin in the icon colour instead), time (TimeSpan, gx:Track `when`), ListStyle.
- **Parsing.** `DOMParser` with `application/xml`; a `parsererror` element means the file is refused with its first line in
  the toast. Only the coordinates text is split (white space between tuples, commas inside; a space after a comma is
  allowed). **Descriptions:** KML allows HTML, often in CDATA. `plainText()` parses it in a `text/html` document from
  `DOMParser`, which is inert (scripts do not run, images do not load), removes script, style, iframe, object, keeps line
  breaks for `br` and block elements and adds a link's URL in brackets; every card and popup puts text in with `textContent`.
  Tested: `<script>`, `<img onerror>` and escaped `&lt;script&gt;` in descriptions, names and data values: nothing ran, no
  element was made, the text shows. A description with no `<` is already plain (the XML parser decoded the entities): do not
  run it through the HTML parser, or its line breaks collapse (they did in the first round trip).
- **KMZ** without a library: the zip's end-of-central-directory record, the central directory, the local header, then
  `DecompressionStream('deflate-raw')` (Chrome 80, Safari 16.4, Firefox 113 and later; older browsers get "unzip it and
  open doc.kml"). The document is the `.kml` at the shallowest depth, `doc.kml` first. A file is a KMZ by its `PK\3\4`
  signature, not by its name. Encrypted entries and methods other than stored and deflate are refused.
- **3D drawing** (`featureMesh`): positions only through the page's `geo()`; heights in m OD: clampToGround = `groundAt` (+1 m
  for lines and outlines, +0.8 m for fills), relativeToGround = ground + altitude, absolute = altitude (KML "absolute" is
  above sea level; ODN is within about a metre of it here). Points and lines are **not** 3D meshes any more (see "Visible at
  any zoom" below). A clamped polygon fill is **draped**: one quad per 20 m terrain cell whose centre is inside the outer
  ring and outside the holes (an earcut fill at ground height crossed the ground on slopes and banks); a shape smaller than a
  cell falls back to earcut. Polygons in the air: earcut at their altitudes, extrude = walls to the ground. Fill alpha is the
  PolyStyle alpha held to 0.15 to 0.35 (a whole-box wards file at 0.4 yellow tinted the whole city); a file with no style is
  drawn yellow, as in Google Earth.
- **The model box.** Segments are clipped to `A.meta.extent` (Liang-Barsky); a point outside, or a shape with nothing
  inside, is not drawn. The file note and the toast say "n outside the model box (not drawn), n partly outside (cut at the
  edge)". Do not draw past the box: `groundAt` clamps to the grid edge, so outside shapes float (the overlay lesson above).
- **Taps.** One anchor per feature in `OV.hits` (`kml: true`) and each polygon in `OV.polys` (in front, so your own shape
  answers a ground tap first). `buildOverlays()` replaces both arrays: a 1 s timer (`sync`) puts them back, as the ships
  layer does. Names are drawn on the KML canvas (below), not as `.lb` labels.
- **Camera.** KML Camera to the page: eye = `geo(lon, lat)` at the altitude, heading = -yaw, tilt 90 = level, so the page's
  orbit point is 1.2 km along the line of sight (as `eyeView`); `ty` takes the vertical exaggeration into account. A Camera
  with no gx:horizFov gets 60° horizontal (Google Earth's default); without it a portrait phone showed 22°. LookAt: target,
  `dist = range` (80 to 16,000 m), pitch = 90 - tilt. Roll is not used (the page has no roll in this mode). Back: the drawn
  camera `CAM` (eye and target; y / VZ), lon and lat from the **inverse of `geo()`** by Newton steps (`lonLatOf`; no second
  transform), heading from north, tilt from straight down, gx:horizFov from `fovY` and the aspect.
- **Export** ("Export view as KML", a Blob download, no network): the camera as a KML Camera (absolute); the selected
  building (each model part's OSM outline at its LiDAR roof, absolute, extruded); works-in-progress sites in the box when
  that layer is on (status colour, dates and rule as ExtendedData; footprints from OSM marked ODbL); river items of the
  river layers that are on (points; OSM-derived positions marked ODbL); your own KML. The Document description holds the
  credits and licences of what is in the file (from the data's own `meta.sources` / `meta.attribution`). AIS ships are not
  exported (licence under review). Atlas: "Export <layer> as KML" writes the layer's features in the map window (Leaflet
  `toGeoJSON`, names from the tooltip, colours from the path options, `#333` short hex read too) with a LookAt of the map;
  the buildings layer is marked OSM. Leaflet `bindTooltip(string)` is HTML: the atlas gives KML names as text nodes.
- **Drop.** The window lock's `dragover` sets `dropEffect = 'none'` for anything but audio, and a drop with that effect never
  fires. The KML modules add their own `dragover` and `drop` listeners after the lock's (registration order: theirs set
  `copy` for a file item that is KML, has no type, or is XML or zip) and take `.kml`/`.kmz` drops; audio still goes to the
  player. `?kml=<url>` (http or https; the server must allow CORS) loads on open; a document view is taken, else the
  camera frames the drawn features.
- **Visible at any zoom** (owner, 2026-10-05, iPhone: "in the default view of a newly loaded KML view it is pretty hard to
  see anything at all"). Measured before (390 x 844 DPR 3, the fitted view, pixels changed by the file): Thames Path 0.14%,
  river piers 0.001% (16 pixels), listed buildings 0.10%, heritage at risk 0.07%. A 2.5 m beam is under a pixel at 12 km.
  - **Lines and outlines are screen-space ribbons** (`drawGL`, own WebGL program on the page's context, hook after
    `drawGlow()` in `render()`, then `gl.useProgram(pr)`): one segment = 6 vertices of [x y z | other end | side | metres |
    rgba] (36 bytes); the vertex shader projects both ends and offsets across the screen direction by
    max(2.5 CSS px x canvas DPR, KML width in metres x px per metre / w), plus a 1.25 px dark halo; square caps. Two passes:
    all halos, then all cores, so a halo never covers another line. Depth test on, depth write off, after the ground; each end
    is pulled towards the eye by min(d/2, 0.5 m + 0.4% of d) so the line wins over the ground it lies on but not over a tower
    in front. Ends behind the camera are moved to w = 0.05 (the photo views stand at street level). Clamped lines are
    resampled every 30 m along `groundAt`. The shader's `mode` is `uniform mediump float` in both stages: a highp vertex
    uniform with the same name as a mediump fragment one fails to link ("Precisions of uniform differ"). The program saves and
    restores the enabled vertex arrays 0 to 5, blend and depth mask.
  - **Colour**: the file's colour, its hue kept, lifted towards white until relative luminance is at least 0.42 (`vivid`);
    the dark halo gives contrast on light ground (satellite) and water.
  - **Points are pins on a 2D canvas** `#kmlOv` (over `#c`, under `#labels`, pointer-events none, hidden in `?capture`),
    redrawn by `DocklandsKML.after()` at the end of `render()`: 24 CSS px tall, tip at the point (at its altitude, with a stem
    to the ground), dark outline, white rim. **Clusters**: pins of one file in the same 48 CSS px screen cell are one circle
    (9 to 16 px radius by log2 n) with the count. A tap: the page's `ovTapPoint` finds the nearest anchor (22 px); a pin opens
    its card, a cluster flies in to its members, or lists them when they share one spot (under 25 m apart).
  - **Names** (no DOM labels any more: 1,732 buttons for listed buildings): on the canvas, white with a dark stroke; pins'
    names only when 40 or fewer single pins are on screen; line and area names at their anchor; greedy, no overlap, at most
    40, not under the top bar or the bottom controls; off with Layers > Labels.
  - Measured after (same views): Thames Path 2.3%, river piers 3.0% (9 pins, 1 cluster, 4 names), listed buildings 12% (53
    clusters, 7 pins, 1,649 on screen), conservation areas 10% lines + 5.7% names, wards 21% + 4.1%; 1600 x 900 DPR 1: 0.4%
    to 18% for every source. No KML: `?view=rotherhithe|greenland|pier&t=photo` and `?night` give the same mean luma as the
    old page to 4 decimals (0.0663, 0.0778, 0.0781, 0.0914; the sampled mean difference 0.1 to 0.8 of 255 is the moving water).
- **Fly to fit** (`fitCam`, `flyCam`): after a load (picker, drop, `?kml=`, the sources panel) the camera flies (0.9 s, eased,
  time-based) to the drawn features' box, unless the file has its own Camera or LookAt (then that view; "Fit" in the file
  row flies to the features). `DocklandsNav.stop()` first; any pointerdown or wheel ends the flight; reduced motion jumps.
  The fit projects the box corners with the page's own camera model (fovY 0.8, aspect of the canvas) and finds the distance
  by bisection so they sit inside the screen less 16 px at the sides, 12% at the top (search bar) and 13% at the bottom
  (locate, credit); three passes re-centre the target. Pitch: at least 0.95 on a tall screen, 0.72 on a wide one. The turn
  is kept unless a quarter turn needs 15% less distance (a long box on a tall screen). The page stops at 16 km: the whole
  model box on a 390 px portrait screen needs more, so whole-box files end at 16 km, slightly cut at the sides.
- **Show** (owner, 2026-10-05: "make all the KML visuals from a layer become bigger, colour cycle, jiggle, float or extrude
  upwards when a "show" button is pressed, then shrink back quickish to their location(s)"). `show(F)`: 2.2 s; 0.3 s in,
  hold, 0.4 s ease-out (cubic) back; every value from `performance.now()` (`emph`), so 2 and 120 frames a second end alike,
  and at the end the state is dropped and the next frame is the normal one. Pins and lines grow to x 2.6, colours turn about
  the grey axis (0.9 turns a second, scaled by the envelope so they unwind), the file floats up 60 to 150 m (1.2% of the view
  distance), a 3 px jiggle at 3.5 Hz; polygon outlines rise on translucent walls (`WP` program, wall quads built with the
  outlines, drawn only during Show). Reduced motion: 1.2 s, grow x 1.6 and brighten 45% towards white, no movement. Runs
  once by itself after the fly-to ends; "Show" in the load toast and in each file row (it flies there first if none of the
  file is on screen); "Fit" next to it. Measured: mid-animation 98k to 221k canvas pixels changed; after it, 1 to 7 pixels
  against 0 to 15 between two frames with no change (the water), feature positions identical, no console error, both sizes.
- **Toast**: shorter ("TfL River Piers in the zone: 12 shown, 3 outside the model." + a Show button); the cut and hidden
  counts are in the file row. On a phone it sits 48 px above the bottom and is at most 100vw - 124 px wide, clear of the
  locate buttons and the (i): measured at 390 x 844 toast [62, 717, 328, 796], locate [338, 762, 380, 804], (i)
  [358, 814, 384, 840], credit line from y 821.
- **KML sources panel** (Menu > Layers > My KML > "KML sources", replaces the 11 example buttons): `../feeds/kml/catalogue.json`
  (42 KB) fetched when the `details` first opens. Rows sorted Open, Link only, Not usable, then by features in the zone. Open =
  an open licence class (ogl, cc-by, odc-by, public-domain, cc0), `open_link` and `cors: yes`: it loads as a picked file
  does (closes the drawer on a phone, flies, Show); a file already open is shown again. Link only = share-alike: the publisher
  page in a new tab, never loaded (project rule). Not usable: the catalogue's reason (robots, no KML, no licence,
  restricted, ArcGIS on request). Filter chips are buttons with `aria-pressed`, not inputs, so "Share this view" does not
  carry them; text filter on title, publisher, licence and note; catalogue date and the README link. Rows flow in the drawer
  (no inner scroller: it scrolls with `#drawerBody`, touch-action pan-y). Measured: 40 rows (15 Open, 5 Link only), chips
  All 40 / Open licence 20 / Share-alike 5 / No licence 8 / Restricted 3 / Other 4, filter "historic" 5; no element wider
  than the 390 px screen; a touch drag scrolled the drawer 168 -> 977 px, visual viewport scale 1; all 15 Open rows loaded,
  drew and flew at 390 x 844 DPR 3 and 1600 x 900 DPR 1 (the native GLA schools KMZ, wards KML and BIDs zip too), no
  console error.
- **The 404 on first load** was `https://danbri.github.io/favicon.ico` (the page had no icon; seen on the live page with
  headless Chromium). `<link rel="icon" href="data:,">` in the head.
- **Only a real phone can confirm**: line widths at DPR 3 on a phone GPU (the shader uses highp in the vertex stage, which
  WebGL 1 guarantees there), the feel of the flight and of Show at 60 to 120 frames a second, and pin taps with a finger.
- **Measured** (2026-10-05, SwiftShader; fixtures in the scratchpad, not committed: 11 placemarks in 4 folders, 1 hidden, 1
  outside, 1 half outside, a polygon with a hole, an extruded polygon at 120 m, a StyleMap, Data and SchemaData, a Camera, a
  LookAt, a NetworkLink, a GroundOverlay; the same file as a KMZ): picker and drop both 9 drawn, 1 cut at the edge, 1
  outside, 1 hidden, NetworkLink and GroundOverlay reported; colours read as red ff0000ff -> (1, 0, 0, 1), blue 7fff0000 ->
  (0, 0, 1, 0.498); the document Camera came back from the page camera exactly (lon, lat, alt, heading, tilt); export ->
  import of the Rotherhithe view: lon and lat within 4e-8°, alt, heading, tilt and field equal; a broken file gives a toast;
  `?kml=` from another origin (CORS) and a KMZ by URL work; a tap on a pin's top opens its card; no console error at
  1600 x 900 DPR 1 and 390 x 844 DPR 3. Atlas, both sizes: 10 layers (the hidden one filtered), drop of the KMZ, popups
  text only, export of the buildings layer (141 features at zoom 17 at 1600 px, OSM licence on each) and of a KML layer
  (11), no console error.

## Drone (2026-10-05)

Owner, 2026-10-05: "Create a first person view "virtual drone" that can fly in tunnels, operate as a boat or copter/plane
etc. It must have sensible defaults, be highly automated but still respond to user input, and let us fly around
underground or on boats with v fast acceleration if needed." Code: `docklands/drone.js`, loaded after `nav.js`. It uses
the page only through `__docklands` (three new hooks: `tunnelY`, `par`, `tidalField`). Test hook: `DocklandsDrone`
(`start(mode, pose)`, `stop()`, `state`, `manual()`, `step(seconds, fps)`, `keys([...])`, `stick(x, y)`, `boost()`,
`goTo(x, z)`, `shareValue()`, `fromShare()`, and the model helpers `ground`, `surface`, `wdist`, `rails`, `buildings`,
`roofAt`, `inside`).

- **Entry.** Menu > views group > "Drone" (`#droneBtn`, after Below ground); `?drone=copter|plane|boat|tube|walk|under`;
  Share this view adds `dr=mode,x,y,z,heading,look-pitch` (nav.js reads it after the camera and calls `fromShare`; the
  shared link drops `?drone`). Leave with the cross, Esc, or any view button (the loop sees that `cam.eye` changed and
  stops without moving the camera).
- **The camera.** The drone writes `cam.eye`, `cam.target`, `cam.fov` and two new keys, `cam.near` and `cam.far`, that
  `render()` reads only when `cam.eye` is set (default 1 m and 20 km, as before). Near: copter clearance / 6 (0.5 to 4 m),
  plane 2, boat 1, tube and under 0.3, walk 0.25; far 6 km underground. Vertical field per vehicle (70 to 85 degrees),
  x 1.25 on a portrait screen. Roll only in the plane, and none with `prefers-reduced-motion`.
- **Physics.** Fixed steps of 1/120 s with an accumulator; the camera is put between the last two steps. A frame longer
  than 1 s is cut to 1 s (SwiftShader at about 0.5 frames a second runs slow, not wrong). Measured: 20 s of autopilot
  and input stepped at 2 and at 60 frames a second end at the same point (difference 0) for copter, plane, boat, tube.
- **Autopilot and the visitor.** The autopilot's share is 0 while any input is non-zero and for 3 s after, then back over
  1 s (`state.wa`). Looking around does not count as input: the path vehicles keep moving, and their look offset drifts
  back after 3 s. Auto button (or P) turns it off: the copter then holds position, the boat stops. A short tap on the city
  sets the target (`groundUnder`; walk: `vertexAt`); a search result picked while flying sets it where the page's fly-to ends.
- **Vehicles** (keys 1 to 6; speeds in m/s; boost x 10 for 2 s with a smooth ramp, capped at 300 m/s; x 4 with reduced motion):
  - Copter (30): stick = move and strafe, right drag = look and turn, lever or two fingers or Q/E = up/down (springs back),
    Space = brake to hover. Autopilot: a 450 m circle round One Canada Square at 70 m above ground, or to the target and
    hover 40 m over it; height = highest roof within 25 m of four points up to 130 m ahead + 25 m. Buildings: prisms from
    `A.buildings` (outline, holes, base + mh to base + h) in a 50 m grid; within 14 m the speed into a wall is cut in
    proportion and the rest slides; a step that enters the 2 m radius is pushed out (or onto the roof). Ground: soft wall
    1.5 m over the bilinear DTM; push down 0.6 s = pass Below ground (gauge open, cut at street level - 1 m), push up
    0.6 s from under = back up, like nav.js. Start: 300 m from the view target along the view, at least 25 m over the
    roofs within 60 m (the first start beside a 159 m tower pinned the copter at the wall).
  - Under (30): the copter below the street. Ceiling 1.5 m under the DTM, floor -60 m OD, no building collision.
    Autopilot: a 150 m circle round where it went under, at that depth.
  - Plane (22 to 80, never slower): stick x = bank (to 43 degrees), stick y or Q/E = climb, lever = speed. Turn rate
    g tan(bank) / V. Autopilot: a 1,300 m circle round the Isle of Dogs at 260 m (pure pursuit 300 m ahead), or a 400 m
    circle round the target. Pulls up when a roof or the ground within 320 m ahead is less than 40 m below.
  - Boat (10): stick y = throttle, stick x = rudder, lever = cruise speed (steering alone keeps it). An 8 m raster of
    `A.water` (scanline fill, the later polygon wins), lock gates (tidal next to impounded, or a level step over 0.5 m)
    count as bank, chamfer distance to the bank, connected bodies. Autopilot: keeps 0.45 x the body's widest distance
    (5 to 40 m) from the bank with the bank to starboard, so it follows the river or the dock round and turns at the
    model's edge; to a target it descends a breadth-first distance field over the water. Never closer than 5 m to the
    bank: it slides along it or stops. Height: the water surface (`surface`: the live tide or the sky.js tide field on
    tidal water, else the LiDAR level) + 2 m eye. No portage through locks yet: a boat stops at the gate.
  - Tube (25): rides every rail, subway and light-rail chain of `A.lines` (tunnels at `tunnelY` + 3 m, the centre of the
    6 m tunnel box; open lines on their smoothed deck + 3.5 m). Chain ends link when within 12 m and 8 m in height.
    Stick x = the turn at the next junction (remembered 6 s, else the straightest, else towards the target), stick y or
    lever = speed setting, Space = brake. Brakes to stop at a dead end and reverses after 2 s under autopilot. Below the
    street the model is cut 1.5 m above the eye (the tunnel floor and walls, and other tunnels and basements, show; the
    sky shows above). Starts on the nearest Jubilee tunnel (else any rail tunnel) within 1.5 km, eastward first.
  - Walk (1.4; 3 with the lever): the walking network (`data/indoor.js`) at 1.6 m eye, stairs 0.6, escalators 0.75,
    lifts 1.2 m/s. Autopilot: the page's `route()` from "Westbound platform 1" (Jubilee, level -3) to "Rituals" (Jubilee
    Place, level -2) when the view is at Canary Wharf, else the nearest platform; then 3 s, and back. Stick forward
    walks the edge nearest the look direction; back = turn round. Cut 2.6 m above the eye below the street.
- **Controls on the screen** (`#drone`, z-index 2 over the canvas and labels, under the top buttons and the drawer): a
  floating stick under a thumb in the lower left 70% of the left half; drag elsewhere to look (a mouse always looks); two
  fingers up or down on the right = the lever; the lever at the right edge; Boost at the bottom right (the locate
  buttons hide in drone mode); vehicle select, Auto and the cross at top right, 60 px down (the first build put them at
  8 px, under `#top`, which is full width on a phone: the cross could not be tapped). HUD at the bottom left: vehicle,
  auto / you (auto in N s) / manual, speed, height above ground, or m OD and depth below the street, or the water level.
  Keys: WASD / arrows (A/D strafe in the copter, arrows turn), Q/E up/down, Shift boost, Space brake, 1 to 6, P, Esc.
  Gamepad (standard mapping): left stick, right stick look, triggers up/down, A boost, B brake.
- **Measured** 2026-10-05 (headless Chromium, SwiftShader WebGL; 1600 x 900 DPR 1 and 390 x 844 DPR 3 touch): see
  the activity log for the numbers (each vehicle moves under autopilot; override and resume; boat 60 s on the water;
  tube within 1 m; walk route; no building entered; boost; 2 vs 60 fps; share round trip; touch stick, look, two-finger
  lift, boost, tap to go, pinch scale 1; views with the drone off unchanged).
- **Only a real phone can confirm**: how the stick and look feel at 60 to 120 frames a second and with a thumb; that the
  lever and Boost are reachable one-handed; the gamepad (not testable headless); depth precision with a 0.25 m near plane
  on a phone GPU (24-bit depth assumed; a 16-bit depth buffer would z-fight far away underground); `navigator.vibrate` on
  the pass (Android only); the frame cost of the 8 m water raster build (about 0.1 to 0.3 s once, on the first boat).
- **Not done**: lock portage for the boat; tunnel wall texture or rings (the inside of a tunnel box is flat colour, so
  speed is hard to feel); a wake; a stop at stations for the tube.

## Colours: blue is for water (2026-10-05)

Owner, 2026-10-05: "do try to keep blues for water-related". Blue and cyan in the city now mean water (the docks, the river,
the river layer's labels). Changed: indoor corridors and steps `--corr` #3fd0ff -> #e7d6ff (pale lilac); outdoor paths with a
level tag (podium decks, bridges: `out: 1` in `data/under.js`, set by `build-docklands.mjs` when a highway way or steps has a
level but no indoor, tunnel, covered or corridor tag and not every level is below 0: 580 of 1,689) `--path` #d8c49a (sand);
walking-network lifts light grey; glow chips Shops lime, Sport tan; "Colour buildings by" ramp magma (purple to pale yellow)
instead of blue to red; the station models' escalators, stairs, lifts, halls and canopies warm or grey. Kept: the DLR line
colour (TfL brand teal), the locate blue dot (phone-map convention), measured or photo facade colours, police vehicles,
UI chrome. Measured in the owner's screenshot view (Canary Wharf, cut 39 m OD, 390 x 844 DPR 3): cyan pixels 63,455 -> 0.
Two comments added at the end of a statement in long one-line code (`rampCol`, `buildUnder`) broke the script: `node --check`
caught both. Put no comment inside a one-line function.

## Plotter SVG (2026-10-06)

Owner, 2026-10-06: "Can you next make a vectorised version in SVG that I can send to my plotter?". Menu > views group >
"Plotter SVG of this view" with a paper select (A4, A3 default, "A2 (larger than an A3 plotter)"); the orientation follows
the screen. Code: `docklands/plotter-svg.js`; index.html gives it `globalThis.DocklandsPlotCtx` (A, dec, earcut, heightOf,
towerOf, groundAt, tunnelY, par, toast and getters for MVP, VZ, CAM, TOWERS) and one script tag after drone.js. Test hook:
`DocklandsPlot.make({ paper, minMm })` returns `{ svg, stats, ms, raster, occluders, paper }`; `stats` counts the lines
(pen lifts) per layer and of the credit.

- **What is drawn** (one numbered Inkscape layer per pen, each a top-level `<g>` carrying its own stroke: "1 Buildings
  and credit" black, "2 Water" blue, "3 Parks and greens" green, "4 Roads" grey, "5 Railways" red, "6 Paths with a level"
  brown, "7 Underground (tunnels, stations)" orange; the numbers stay fixed when a layer is empty): building and tower
  edges (roof and base rings, a vertical edge at a corner over about 26 degrees, pyramid edges), water and green
  outlines, both kerbs of each road, open railway centre lines, level-tagged paths (the page's heights, station floors
  inside the boxes); with the cut on, tunnel centre lines (cut out of the station boxes) and the station models' feature
  edges (a boundary, or faces more than 30 degrees apart). The credit (date, OSM ODbL, EA LiDAR OGL) is drawn in layer 1
  as single-stroke text, Hershey Roman Simplex, cap height 2.2 mm, under the drawing: from the drawing's left edge when
  it fits the drawing's width in one row or two, else from the page margin (portrait A4). A phone preview (Textastic)
  fits the page height and cuts the side margins, so a credit at the margin lost its first word there. The
  `<desc>` repeats it as text. No fills, stroke 0.3 mm, mm units, no `<text>` element.
- **Hidden lines**: a CPU z-buffer at 2 x the CSS size (long side at most 2,400 px) of the solids: building and tower
  walls and roofs, the terrain (only with the cut off; with the cut on the page draws the ground faint), and the opaque
  station parts. Triangles are clipped to the cut level and the near plane. Each edge is sampled every 0.75 px; its depth
  is that of the edge moved towards the eye by max(0.35 m, 0.3% of the distance), so an edge on a face wins against that
  face. Uses the page's own MVP, so photo views with a lens, roll and pixel art (orthographic) work too.
- **Lines on the ground are draped** on the same triangles as the terrain occluder (`surfY`): a point every half cell
  (10 m), at the line's own height or on the ground if that is higher (bridges keep theirs), plus 0.3 m (water 0.1 m).
  Before this, straight water, green, road and rail edges crossed many 20 m cells and the ground hid them where it bulged
  above the chord: in `?view=rotherhithe` 0.01 m of water edge was drawn, now 0.80 m (the far bank under the towers and
  the near river wall). `groundAt` on the page is the nearest cell, not these triangles; do not use it for draping.
- **Railway heights are smoothed** in the plot with the drone's tube rule (moving average over 5 points): open track
  heights come from the LiDAR surface model and jump between viaduct deck and ground (fault F50, up to 13 m on the DLR),
  which drew red zigzags in the owner's plot. The 3D page itself still draws the raw heights.
- **Road kerbs are mitred**: the kerb point at a bend lies on the mean of the two segment normals, at most 2 w out, so the
  two kerb pieces meet (one stroke, no notch or overlap).
- **Plotter tidy**: runs joined end to start (0.6 px), Douglas-Peucker 0.08 mm; then `join()`: line ends within 0.15 mm of
  a cluster's first end form one node, lines are edges, and Euler trails (odd nodes paired by virtual edges, Hierholzer,
  cut at the virtual edges) cover each part with max(1, odd / 2) trails. A bridge is at most 0.3 mm, the pen width, so it
  does not show. Then lines under 0.25 mm dropped, greedy nearest-end order per layer, shared walls drawn once. A building
  under 1 mm on the paper hides but is not drawn; under 3 mm only its roof outline.
- **Closed outlines were deleted (fixed 2026-10-06, owner's file "garbled, with missing lines")**. A fully visible roof,
  base, shore or park ring chains into a closed polyline whose first and last points are the same. Douglas-Peucker measured
  each point's distance to the line between the two ends; that line has zero length, the cross product is 0, so every
  distance was 0, only the two ends stayed and the ring became a zero-length line, then dropped. So the clearest buildings
  lost their roof and base outlines and kept their vertical edges: stubble and "transparent" blocks. Now a span whose ends
  meet measures the distance to that point. Default A3 view: 69.1 m -> 94.4 m drawn (25 m of outlines were lost); phone
  default view, buildings 30.0 m -> 40.3 m. Present from the first version; not seen because the tests counted lines and
  looked at whole pages, never laid the lines over the page's own image.
- **Each file names its view**: the `<desc>` holds the page's share link (`DocklandsNav.shareUrl()`, camera, layers, time)
  and the screen size in CSS px; not plotted. To reproduce an owner's plot, open that link in a headless page of that
  size and call `DocklandsPlot.make({ paper })`. Files made before 2026-10-06 22:40 UTC have no link: a closed-loop count
  dates them. Count the lines whose first and last points are the same: the outline fault left almost none (44 of
  17,513 lines in the owner's 22:18 file); the fixed code keeps every visible closed outline (809 of 12,393 lines in a
  test plot of the session, view not recorded). So an owner's "missing lines" report starts with that count, before
  any code is read.
- **Test a change by laying the plot over the page's own image** (that is how the fault above was found): render the page
  canvas (`?capture`, `renderNow`, `toDataURL`), call `DocklandsPlot.make()` in the same state, map the SVG back with the
  frame make() uses (k = min((PW - 24) / W, (PH - 30) / H) mm per raster px, ox = (PW - W k) / 2, oy = 12 + (PH - 30 -
  H k) / 2, raster = CSS size x min(2, 2400 / long side)), draw it in red over the grey image at DPR 3 and look at crops.
  A building with no red outline, or red on a face that should hide it, is a fault. To find where lines go, serve a copy of
  plotter-svg.js through `page.route` that keeps each stage (runs, chain, simplify, join, filter) and an id buffer beside
  the z-buffer (which solid won each pixel), and measure the distance from a traced edge to the nearest line per stage.
- **Measured** with the kerbs, the draping and the outline fix, default A3 view: 22,571 lines (pen lifts) for 94.4 m
  drawn; before all three, 29,501 lines for 66.6 m (with the outlines missing). Rotherhithe 570 -> 428 lines (its water
  edge comes from the draping: the old code with only the outline fix still draws 0.01 m). Canada Water phone view
  454 -> 353. Union-find clusters, with no bound on the bridge, gave buildings -58% in a simulation, but with bridges of
  any length. The greedy order is as good as the vendor's own reordering (its "full" reordering saves 2 to 3% more travel).

### The owner's plotter: iDraw 2.0 A3 (DrawCore V2.0), and how to test against its software

Owner, 2026-10-06: "verify that your plotter functionality is optimal for" an iDraw 2.0: DrawCore V2.0 board, GRBL
compatible, "iDraw 2.0 Control", working area 420 x 297 mm, 0.01 mm precision, 445 nm diode laser (fixed focus, PWM
S0-S1000, engraving 0-5,000 mm/min), writing 0-12,000 mm/min, 115200 baud.

- **The vendor path is SVG**: Inkscape 1.2+ with UUNA TEK's "iDraw 2.0 Control" extension (`idraw2_0.inx`; laser:
  `idraw2_0_laser.inx`, same SVG code with PWM). It is a fork of the AxiDraw extension (internals say 3.9.5), sending a
  GRBL dialect. A public copy of the shipped extension, with an analysis of every firmware command, is in
  https://github.com/TLausZ/plotter-studio (`extensions/`, "iDraw Extension Analysis 2026-09-02.md"; GPL-3, used only as a
  test tool, not committed). Model 2 (A3) has 430 x 297 mm of travel; a portrait page is turned (`auto_rotate`). A2
  pages are clipped ("iDraw movement was limited by its physical range of motion").
- **What it does with our SVG** (read in `digest_svg.py` and `path_objects.py`): only stroked paths plot; `<text>` and
  images are skipped with a warning (the first version's credit was text: it never plotted); a layer is a
  `groupmode="layer"` group met while no other layer is open; "plot layer N" needs a name that starts with N ("1 ...";
  our first names had none, so that tab plotted nothing); `%` names are never plotted; `!` pauses; `+s`, `+h`, `+d` set
  speed, height and delay per layer. Default `reordering = 0` (our order is used; ends within 0.2 mm joined, no reversal).
- **Run it headless** (no plotter needed): copy `extensions/`, delete `idraw_deps/lxml` (built for CPython 3.7), make a
  venv with lxml, pyserial, requests and mpmath, `cd` into the copy (it finds `idraw_deps` from the working directory),
  then `python idraw2_0_control.py --mode=plot --preview=true --model=2 --report_time=true file.svg > preview.svg`;
  `--mode=layers --layer=N` plots one layer; `--reordering=2` is its best ordering. It prints the estimated time, pen-down
  and pen-up distance, and every warning.
- **Its time estimate ignores pen lifts**: `raise_time` and `lower_time` stay 0 (the timing code is commented out). So 31%
  fewer pen lifts did not change the estimate (default A3 view 1:43:47 -> 1:44:08, with the credit's 169 strokes and the
  draped lines added; 2:08:50 once the outline fix put back 25 m of line). On the machine each lift moves the pen 4.5 mm down and up (Z at 5,000 mm/min by default), so the
  count of lines is the measure to use. Real plotting time is not measured; there is no plotter here.
- vpype (`vpype read x.svg stat`, 1.15) read the first version as one layer (the layers were inside a styling `<g>`); it
  reads the numbered top-level layers as layers.
- **Not done, on purpose**: a G-code export. The board takes GRBL G-code (UGS, LaserGRBL), but its axes are swapped and
  negated against the page (document x -> machine -Y, y -> -X, home rear right; from the extension's code) and the pen is a
  Z height; a file that is wrong on a machine nobody here can test can drive the pen into the paper edge. The vendor's
  extension takes the SVG and handles both.
- Measured after these changes and the outline fix (headless Chromium, A3 unless stated): default view at 1600 x 900 DPR 1:
  22,571 lines + 169 credit strokes, 94.4 m, 11 s, 1.4 MB, vendor estimate 2:08:50; default view at 390 x 844 DPR 3
  (portrait) 10,072 lines, 47.8 m, 550 kB, estimate 59:27, through the button and a real download; `?view=rotherhithe`
  428 lines; `?view=under` 9.5 m, estimate 6:44; 390 x 844 DPR 3 portrait A4 from `?view=greenland` through the button, 465
  lines, 33 kB, credit on two rows. No console error; xmllint well formed; no warnings from the vendor preview on A3 and A4.

## Line styles (2026-10-07)

Owner, 2026-10-07: "is this stylized view possible to add within the app itself? Ideally in realtime? Use webgpu and wasm
if needed. Possible variations: a crt style ui in tribute to classic vectrex console- which drew lines directly as needed".
Layers > Style > "Line drawing" (`?lines`) and "Vector CRT" (`?vectrex`). Live:
https://danbri.github.io/londat/cwplans/docklands/?lines
and https://danbri.github.io/londat/cwplans/docklands/?vectrex. Code: `docklands/line-styles.js`
(`DocklandsLines`). Hooks in index.html: the radios, `lineOn()` (`nightOn()` asks it: Night is off in these styles), a
branch at the top of `render()` after the fresh state, `setStyle()` (now a wrapper; pixel art is `setPixStyle()`),
`DocklandsLinesCtx`, and the script tag after plotter-svg.js. Check tool: `node cwplans/tools/check-line-styles.mjs
[--out DIR] [--style vectrex]` (about 2 min).

- **No WebGPU, no wasm.** WebGL 1 with `ANGLE_instanced_arrays` (the splats need it already) is enough: the edges are built
  once in JS and the depth test removes the hidden lines. Without the extension the style stays Map (toast).
- **One set of edge rules.** plotter-svg.js's `scene(P, opt)` is shared: `opt.emit(layer, a, b, g)` takes each edge with
  `g = [size m, rank]`; `opt.small(box)` is the plotter's 1 mm / 3 mm rule (`smallOf`); `opt.tri` takes the occluders (the
  line styles pass none: the page's own meshes hide the lines); `opt.under` adds the underground edges with no cut.
  `DocklandsPlot.scene` and `.LAYERS` are exported. After the refactor the SVG of `make({ paper: 'A3' })` was
  byte-identical at four views (default 1600 x 900, `?view=rotherhithe`, `?view=under`, 390 x 844 DPR 3) except the
  credit's date strokes. Check that again after any change to `scene()`.
- **Method.** (1) The solids go into the depth buffer with the colour mask off: buildings and fitted towers (`drawFacades`,
  only with Buildings: Solid), the terrain (no cut) or the opaque station parts (cut open). (2) Each edge is one instance
  of a 4-vertex strip. The vertex shader moves both ends towards the eye by max(0.35 m, 0.3% of the distance) (the
  plotter's depth tolerance; along the line of sight, so the picture does not move), clips at the near plane and widens
  the quad on the screen to 1.1 CSS px (Vector CRT 1.4), with a half-pixel soft edge; under 1 device px the alpha falls
  instead. No polygon offset was needed. The fragment shader drops the part above the cut. Pen colours from plotter-svg.js
  `LAYERS`, white paper. See-through buildings: no building occluders, building lines at 35%; Hidden: none.
- **Size rule (the real-time form of the plotter's 1 mm and 3 mm).** Each edge carries a size (its building's box: largest
  of width, depth and height; a water or green outline's box; a road's width) and a rank: 0 roof outline, 1 base ring and
  corner verticals, 2 water or green outline or kerb, 3 always (pyramid edges, railways, paths, underground). Projected
  size = size x focal / depth; the edge fades out from 1.6 x the limit down to the limit: 4 CSS px (rank 1: 12), which are
  1 mm and 3 mm on an A3 plot of a 1600 px screen. Vector CRT 6 px: at 4 px the far city ran into a glare. Far kerbs fade too (the plot
  draws them all): most of what the plot has and the line drawing lacks.
- **Tiles.** 400 m tiles by the edge's middle (285 tiles); inside a tile the edges are sorted by size (rank 1 a third of
  it, rank 3 first). Each frame the 8 corners of a tile's box go through MVP: a tile wholly outside one plane is skipped,
  else only the prefix of edges that are big enough at the box's least depth is drawn (depth is linear, so its least value
  over the box is at a corner; binary search). Default view 1600 x 900: 175,328 of 838,254 edges in 103 draw calls;
  390 x 844: 63,870 in 35. Same picture as drawing all edges (0.7% of pixels differ, where two colours cross and the order
  changed). SwiftShader frame 13-14 s -> 4.8-5.0 s at 1600 x 900.
- **Ground pieces merged.** Draped lines arrive in 10 m pieces; consecutive pieces of one line join while every point stays
  within 5 cm of the joined edge (at most 40 pieces): water, greens, kerbs and railways 244,166 -> 139,535 edges.
- **28 bytes an edge**: two float32 ends, then layer, rank and size (2 bytes, quarter metres). A 16-bit version (12.5 cm steps
  round the middle of the box, 16 bytes) put the near river wall 3 px off in `?view=rotherhithe` (1 px precision against the
  plot 95.5% -> 98.6% with floats): the photo views and the Drone look at lines a few metres from the eye.
- **Built once per state** (cut open or not, storey, tunnel shape, the Underground and Station-model switches, towers
  loaded, station boxes) in a timer after the "Drawing the lines…" toast: 1.8 to 2.9 s in this container's Chromium.
  The map style shows until the first build is done; a rebuild keeps drawing the old lines.
- **Measured** (2026-10-07, headless Chromium, SwiftShader): 838,254 edges (buildings 695,771; water 8,286; greens 24,369;
  kerbs 95,180; railways 11,700; paths 2,948): 23,471,112 bytes (22.4 MiB) in one buffer. Cut open: 868,232 (+27,813
  underground, +2,165 paths below ground). For scale: the building mesh is 1,226,712 vertices and 1,957,656 indices,
  52 MB. Frame (renderNow + a 1 px readPixels): 1600 x 900 map 2.0-2.2 s, Line drawing 4.8-5.0 s; 390 x 844 DPR 3 map
  1.0-1.2 s, Line drawing 1.9-2.0 s (the check tool's single frame read 6-13 s at 1600 x 900 on the shared machine).
  SwiftShader runs the vertex shader on the CPU; these numbers say nothing about a phone GPU. Not measured on a phone.
- **Against the plot** (check-line-styles.mjs: the line drawing, and the SVG drawn at the canvas size in make()'s frame;
  ink is luma under 0.8; recall = plot ink with a line-drawing line within 1 or 2 px, precision the other way): default
  1600 x 900 recall 94.8-95.0% and precision 99.9% at 1 px, 97.2-97.4% and 99.98% at 2 px; Rotherhithe 98.8-98.9% and
  98.6-98.7%, at 2 px 99.9% and 99.4-99.5%; 390 x 844 94.7-94.9% and 99.96%, at 2 px 97.9% and 99.99%. The tool's floors:
  recall 95% and precision 97% at 2 px.
- **Photo views unchanged** (Map style, mean luma, committed page / this change): Rotherhithe 0.09446 / 0.09446, Greenland
  0.10130 / 0.10131, pier 0.10909 / 0.10908 at 1600 x 900; 0.06629 / 0.06628, 0.07776 / 0.07777, 0.07811 / 0.07812 at
  390 x 844 DPR 3 (the ripples move with time).
- **Not drawn** in the line styles: sky, Night, splats, trees, overlays (live state, London Datastore, ships, river, My KML
  lines), glow chips, the faint ground of a cut. The tap highlight and the route are drawn on top. Labels: dark with a white halo on paper, blue-white glow on the CRT (`body.lstyle-lines`, `body.lstyle-crt`).
  Picking is the page's own pick pass and does not change. The cut draws no outline where it cuts a building.
- **Faults found on the way.** (a) The share link never carried a radio: `keyOf()` gives '' for an input with no id, and
  no radio has one, so the style (pixel art), ground image, buildings mode and splat mode were left out of every link
  since the share feature began. nav.js now keys a radio by its name (`r=style:lines`). (b) A `setTimeout(…, 50)` in the
  inline script can fire before a later `<script src>` has loaded (the parser waits on the network; timers run), so
  `?lines` set the radio while `DocklandsLines` did not exist yet. line-styles.js reads the switch itself.

### Vector CRT (2026-10-07)

- Lines added (blend ONE, ONE) on black, each layer a brightness of one blue-white phosphor (buildings .9, underground .8,
  railways .7, water .55, paths .5, greens .42, kerbs .34). "Colour overlay" (`crtOverlay`, in the share link) tints them
  per layer, as the Vectrex's plastic screen overlays did. No scanlines: a vector screen has none.
- Passes. The lines are drawn into the default framebuffer (for its 24-bit depth) and copied to a texture
  (`copyTexSubImage2D`, as the night bloom does), only when the view changed (key: MVP, size, buildings mode, cut,
  overlay, roads, and the highlight and route meshes). Afterglow: max(new, old x exp(-dt / 0.09 s) - 1.5/255) into one of
  two textures used in turn. Glow: a quarter-size 4-tap average without a threshold (the night bloom's `BP.bright`
  threshold leaves a 1 to 2 px line too dim to glow), blurred twice across and down with `BP.blur`. Screen: `BP.add` of the
  afterglow x flicker, then the glow x 0.8 added. Flicker: 0.955 + 0.03 sin(61 t) sin(19.5 t) + 0.02 noise.
- The 1.5/255: an 8-bit texture rounds 0.8 x 1/255 back up to 1/255, so without it a trail never fades to black.
  `check-fp16-shaders.mjs` runs the fade in fp16: a full pixel reaches 0 in 19 frames at 60 frames a second (11 at 30).
- Redraws all the time (requestAnimationFrame) only while this style is on. A still frame is only the afterglow, glow and
  screen passes: 0.06 to 0.19 s here at 390 x 844 DPR 3, 0.10 s at 1600 x 900; a moving frame adds a line frame.
  Afterglow measured at 390 x 844 DPR 3 with `DocklandsLines.testDt = 1/60` (a fixed frame time) and a turn of 0.06 rad
  between two frames, two runs (the flicker moves the counts): lit pixels (blue over 60) still 448,457 and 451,568,
  moving 707,297 and 716,058, after 40 more frames 457,775 and 459,014.
- First tuning (glow x 1.8, layer brightness 1, the 4 px size rule) made the far city a white haze; the values above are
  after the change, judged by eye on the 1600 x 900 frame.

## Station models (2026-10-05)

Layers > Show > "Station models" (on): the Blender boxes of Canary Wharf and Canada Water, `docklands/stations-layer.js` +
`data/stations.json`. Hooks in index.html: the script tag; `DocklandsStations.draw(0)` after `L.under` and `draw(1)` after
`OV.glass`; `init(...)` before `window.__docklands`; `buildTunnels`/`buildUnder` cut the station rectangles out
(`outside()`, `inside()`, keys with `hideKey()`); `vY` asks `levelY()` for negative levels. drone.js `vpos` too. Details,
measurements and the open Windrush-level finding: skill `blender-station-models`, section 8.

## Building keys: any building by OSM id or position (2026-10-06)

Owner, 2026-10-06 (after the Canada Water photos): "change the 3D page to find buildings by OSM id or position? ... Yes,
do our whole area and be mindful of possible future expansion". Live (tap any building, or search "Ontario Point"):
https://danbri.github.io/londat/cwplans/docklands/#v=1&c=-2040.8,823.4,0,249,2.0799,0.6315&n=0&u=0&id=osm:w204580680

- **The keys.** `tools/key-model-buildings.mjs` (operation `key-model-buildings`, skill `cwplans-dataflow`) gives every
  one of the 41,803 model buildings its OSM way or relation, exactly: each OSM outline of `osm-clip.json.gz` goes through
  build-docklands.mjs's own steps (`polysOf`, `toRings` with the focus-box tolerance, `poly`) and the encoded outline is
  compared with the model's. 85 outlines are equal for two elements (a multipolygon's outer that is also a building way,
  parts drawn twice): the build's order (outlines without parts, then parts) aligns them; 25 build outlines are not in
  the model (its height filter) and are passed over. Tags come from the full extract with `osmium getid` (the clip keeps
  no `addr:*`, so "Ontario Point", an `addr:housename`, was missing at first). Measured: 41,803 of 41,803 aligned, 42,464
  OSM elements, 4,022 names, 3,054 house names, 23,607 addresses; 5 min (Flow writes 183,485 triples).
- **`data/building-keys.json`** (2.6 MB, 448 kB gzip; loaded by `building-keys.js` on the first tap on a building with no
  registry record, the first search, or a link with `id=osm:`): `ids` (comma-joined, index-aligned with area.js),
  `osm[id]` = { n name, h house name, a house number and street, pc postcode, b building type other than yes, l levels,
  wd Wikidata, p parent of a part }, and `model` = { sha256, fp }. **`MFP`** (in the page) and `fp` are the same string,
  `<count>:<first 6 numbers of building 0's outline>:<same for the last>`: when they differ the keys are for another
  area.js and the page says so instead of naming the wrong building.
- **The OSM card**: name (OSM name, else house name, else the parent's for a part, else the address, else the type), OSM
  type and id, address, model height and its source, roof and ground in m OD, OSM levels, the facade tile if any,
  "No registry record", route buttons, OSM, knowledge graph (`../kg/#e=id:osmw<id>`) and Wikidata links. A part stands for its parent: every part is outlined.
  **Search** adds OSM names, house names and addresses of buildings with no registry record (at most 40, then the page's
  sort and cut at 14). **Share**: `id=osm:w204580680` (nav.js), restored after the keys load.
- **Facades for any building.** `tools/compose-facade-atlas.mjs` (operation `compose-facade-atlas`) writes the page's
  `facades.jpg/.json` from `facades-registry.*` plus every contributed tile set (`facade-tiles-<set>` graphs from
  `tools/contrib-photos.mjs`, operation `cut-facade-tiles`; hub skill, "Contributed photos"). A contributed entry is keyed
  `osm:w<id>` and carries `mi` (model indices, parts included), `model_fp` and `at` (a WGS84 point inside the building).
  The page uses `mi` when `model_fp === MFP`, else `modelAt(at)` (the highest model building whose outer ring holds the
  point; 13 to 17 ms each). Measured: the five cwlibrary entries give the same index both ways.
- **The first hook was wrong**: `Object.assign(window.__docklands, { get FT() {...} })` copies the getter's value (null)
  once. Use `Object.defineProperty` for a live value, as `selected` does.
- **Measured** (headless Chromium, SwiftShader, 2026-10-06): tap on Ontario Point at 1400 x 1000 DPR 1 and 390 x 844 DPR 3
  -> model index 6448 -> its card; search "regina" -> "Regina House (Regina Point)"; a registry building still gets its
  registry card; the share link round trip opens the same card; `check-fp16-shaders.mjs`: prF still 25 fragment uniform
  rows; ?view=rotherhithe, greenland, pier: mean luma equal to the old page to 1e-4 at both sizes; no console error.

**Future expansion** (rules, so a larger area or more photos need no new design):
- Keys are global (OSM type + id, WGS84 points); model indices are only a cache for one area.js, checked by `MFP`. After
  any rebuild of area.js run `key-model-buildings.mjs`, then `compose-facade-atlas.mjs`. If the model is ever split into
  tiles, write one ids list per tile with its own fingerprint; `osm` facts stay keyed by id.
- The key tool needs the clip area.js was built from: it stops when a model building has no OSM outline in it.
- Slots: 32 in the atlas and the shader (16 rows of `vec4`, the same rows the 16 `vec2` used). The compose step stops at
  33. Past 32: put the tile size into the vertex data (the `u` coordinate already carries metres along the wall), or a
  second 2048 x 1024 atlas page with its own sampler (one more texture unit), and check `check-fp16-shaders.mjs`.
- Pick colours hold 24 bits: room for 16.7 million buildings.
- A contributed set adds tiles without code: photos.json `tiles` (photo cut or vector pattern, metres, a point per
  building), then `contrib-photos.mjs <set>`, `compose-facade-atlas.mjs`, `build-kgx.mjs`.

## Detailed building models (2026-10-08)

Owner, 2026-10-08, with a CC0 photo of the Pacific Tavern, Redriff Road: "Extrapolate a full 3D model and add it to rep
as new default for that building." Live: https://danbri.github.io/londat/cwplans/docklands/#v=1&c=-1494.7,995.9,4,90,0.35,0.4&n=0&u=0&id=osm:w259277099

- **Files.** A hand-made description per building, `docklands/models/<osm id>-<name>.spec.json` (frames on the model
  outline, sizes, colours, and the evidence for each); `tools/lidar-roof-profile.py` writes the LiDAR roof profile
  beside it; `tools/build-building-models.mjs` (logged operation `build-building-models`, kgx graph `building-models`)
  writes `docklands/data/building-models.json` (the page file) and a `.glb` per building. `BM_DRY=1` writes the outputs
  without a log entry while you edit a description; commit the outputs of a logged run.
- **Frames.** A frame is three ring vertices of the area.js outline: origin, a second corner (u along the wall), and a
  corner inside (o into the building). Heights are above `b` (the model ground). A description is for one area.js
  (`model_fp`); the tool stops when the fingerprint differs. After an area.js rebuild, check the ring vertex numbers.
- **Builder parts** (in the tool, reusable): gabled wing with gable parapets, coping and kneelers; a wall with
  rectangular openings (grid cut, reveals 0.12 m, glass, frame and glazing bars 2 cm in front of the glass); boxes
  (fascia, sills, lintels, pipes, railings); a bay with a segmental lead hood that runs back to the roof; discs (a sign).
  Every triangle is wound with its normal outward, so the page shades from the winding.
- **Page.** `bmodF()` in index.html puts the model into the building mesh (`MeshF`) instead of the extruded outline of
  its model indices (`bmodOf`), when Layers > Show > "Detailed models" is on and no historic skyline is shown. Colours
  are the model's own in the default colouring (`colourBy` = source), Pixel art and Photo style; a data colouring gives
  the data colour to every part. `u = -1000` on every vertex (no window grid, no ground image), except glass: each pane
  gets `u = 0.9 + 1.8 k` (the middle of window cell k), so Night lights panes as it lights windows. Picking, Line drawing, the plotter and Drone still use the extruded outline. A selected detailed model gets no
  pink outline, and since 2026-10-08 every selection outline is depth-tested (owner: the boxes "are drawn even when
  occluded. Not needed."); the route line stays on top. The OSM card has a "Detailed model"
  row (`modelOf` in `DocklandsKeysCtx`). Hook: `__docklands.BMOD`.
- **Pacific Tavern** (OSM way 259277099, model index 7477): 24 parts, 2,080 triangles, top 14.72 m OD. The OSM outline
  is two wings at 57 deg. The photo shows the south wing's east-south-east face (ring 2 to 1, 19.93 m) nearly square on,
  at about 127 px a metre. LiDAR (DSM 2022 and 2020 minus DTM 2022): south wing ridge 8.7 m, eaves 6.1 m, 9.7 m deep
  (OSM says 11.4 m: the model keeps the LiDAR); north wing one storey, eaves 3.4 m, ridge 6.0 m. The rear face, the
  south gable end and the north wing's windows are not in the photo: marked "extrapolated" in each part's basis.
- **Measured** (headless Chromium, SwiftShader WebGL, 2026-10-08): no page error at 1400 x 900 DPR 1 and 390 x 844 DPR 3
  and with `?view=rotherhithe`; the card link above opens the card. A share link with `dist` under 80 is raised to 80
  by the page; at yaw 0.35 a building east-south-east of the tavern then hides it below pitch about 0.3.
- **Faults met.** Vertex positions rounded to cm put the sign's layers 5 mm apart on one plane (z-fighting): the page
  file is in mm; keep layers at least 5 mm apart. The bay was in shade in the photo: its colours are judged, not read.
- **Next building:** copy a spec, set the frames and sizes from a photo (`photos.json` in the contrib set) and the
  LiDAR profile, run the profile tool, the builder, `npm test` (building-models.test.mjs), the register check.

## Roof shapes (2026-10-08)

Owner, 2026-10-08: "the buildings without custom models are painfully flat and samey. We should try at a minimum to
guess roof types, but ultimately to get more realism." Live (terraces in Deptford, then Bow; then terraces with rear
outriggers and L-shaped blocks drawn in parts, near Deptford Park):
https://danbri.github.io/londat/cwplans/docklands/#v=1&c=-1450,3480,4,160,0.6,0.7&n=0&u=0 and
https://danbri.github.io/londat/cwplans/docklands/#v=1&c=-1425,1875,4,220,0.3,0.6&n=0&u=0 and
https://danbri.github.io/londat/cwplans/docklands/#v=1&c=1875,-1875,8,260,0.5,0.65&n=0&u=0

- **Files.** `tools/lidar-roofs.py` (the measurement), `tools/build-roofs.mjs` (logged operation `build-roofs`, kgx
  graph `roofs`, skill `cwplans-dataflow`), `docklands/data/roofs.json` (the page file, 641 kB, 235 kB gzip),
  `docklands/roofs-layer.js` (the page builder), `tools/test/roofs.test.mjs`.
- **Evidence.** EA LiDAR composite first-return DSM 2022 1 m and composite DTM 2022 1 m (OGL v3.0), tiles TQ3075,
  TQ3080, TQ3575, TQ3580 (5 km; the model box x -5150 to 2350, z -2000 to 3600 is E 532400 to 539900, N 176700 to
  182300). URL: `https://environment.data.gov.uk/tiles/collections/survey/<product>/2022/1/<tile>`; saved as
  `<product>-2022-1-<tile>.zip`, not committed (60 to 72 MB each), read from the zips. SHA-256 (also in the activity
  log): dsm TQ3075 c9f1aa1f..., TQ3080 efc1b560..., TQ3575 63198a13..., TQ3580 35b92868...; dtm TQ3075 88209ad5...,
  TQ3080 ac6d4197..., TQ3575 819827eb..., TQ3580 de716810... . OSM: `roof:shape`, `roof:height`, `roof:levels`,
  `roof:orientation` from the openstreetmap.fr Greater London extract of 2026-10-07 (osmium tags-filter), joined by the
  OSM id of each model index (`building-keys.json`).
- **Method.** For each model building with height 25 m or less, no holes and no min_height (38,674 of 41,803): the
  1 m cells whose centres are inside the outline and 0.75 m or more from its edges (8 or more cells, else "nodata"),
  DSM minus the model ground `b`. In the outline's minimum-area rectangle (u along the long side, bearing in 0 to 180
  deg; v across), four fits by least squares with one trimming pass (cells off by more than max(0.3 m, 2.5 robust
  sigma) out): flat; gable with the ridge along u; gable with the ridge along v (each with the ridge offset searched in
  0.5 m steps within 30 % of the span: a London house with a rear outrigger has its ridge off the middle); hipped
  (`R - k max(|t|, |s| - (L - W)/2)`, one slope on four sides). Score: median absolute residual (MAD).
- **Rules** (`P` in build-roofs.mjs, written into roofs.json `rules`): a pitched fit is kept when slope k is 0.18 to
  1.8 (10 to 61 deg), rise k x span/2 is 1 m or more, eave 2 m or more, MAD 0.45 m or less, MAD at most 0.7 x the flat
  fit's and at most a quarter of the rise. Hipped only when its MAD is under 0.8 x the best gable's; pyramidal when the
  rectangle's sides are within 1.2 of each other. Else flat (flat MAD 0.3 m or less) or complex. Eave = ridge - k x
  span/2 (with an offset ridge: the mean of the two sides). OSM `roof:shape` gabled / hipped / pyramidal is used only
  where the LiDAR gave no shape (complex, nodata) and the LiDAR gable fit in that ridge direction does not slope the
  wrong way (k >= 0.18); then ridge = model height, eave from `roof:height`, else `roof:levels` x 2.5 m, else 35 deg.
- **roofs.json.** `model` {fp = `MFP`, sha256 of area.js}; `s` (comma-joined codes g, h, p; `go`, `ho`, `po` from OSM);
  `r` (8 integers a row: model index as a delta, ridge centre x and z in dm, ridge bearing in 0.1 deg, eave and ridge in
  cm above `b`, half span in dm, half ridge length in dm or -1 for a gable); `counts`; `osm_vs_lidar`.
- **Page.** `roofs-layer.js` loads before the inline script; index.html loads `data/roofs.json` after the start,
  `DocklandsRoofs.decode(T, MFP)` (null and a console warning when the fingerprint differs), and `buildBld()` calls
  `DocklandsRoofs.prism(M, b, roof, col, alOf(mat), { dec, shade, earcut })` instead of `prismF` for those buildings
  when Layers > Show > "Roof shapes" (`#showRoofs`, on) is on and no skyline year is shown. The roof is the lower
  envelope of the planes (two, or four when hipped), never below the eave or above the ridge. Walls: each outline edge
  is cut where the envelope changes plane or meets the eave, so gable ends are the walls' sloped tops (window grid on
  them, as on any wall). Roof faces: the outline clipped (Sutherland-Hodgman) to the region where each plane is lowest,
  earcut, lifted onto the plane, u = -(1 + ridge) (no window grid; the ground image on roofs under 40 m). Night kind
  uses the ridge. Picking, Line drawing, the plotter, Drone and the selection outline keep the prism. Hook:
  `__docklands.ROOFS` (Map model index -> roof).
- **Measured** (logged run 2026-10-08, 9 min 52 s, of which lidar-roofs.py about 7.5 min; graph version
  `https://kgx.foaf.tv/id/graphroofsb45bbd1ff77f4146`, 90,735 triples): LiDAR gabled 17,167, hipped 433, pyramidal 183;
  OSM gabled 287, hipped 49, pyramidal 30 (18,149 roofs drawn); flat 7,052; complex 12,513 (stay flat); nodata 960.
  - **Hand check against the DSM** (two throwaway scripts, not committed: DSM height and hillshade with
    the outline and the ridge line, and the profile across the ridge; a random sample stratified by class, seed 11):
    pitched 17: 12 right (form and ridge direction), 4 doubtful or not checkable (a small outline on a larger roof,
    one OSM turret with no cells), 1 wrong ridge direction (index 33539, an outline on a T-shaped building). Flat 6 of
    6 right. Complex 6: 4 have pitched roofs in the DSM (missed), 2 unclear. An earlier sample (seed 7, rules before
    the eave change) gave 15 right and 2 doubtful of 17 pitched, 4 of 6 flat right (one terrace of pitched roofs classed
    flat), 4 of 6 complex missed pitched roofs.
  - **Fit against the raw cells** (29 LiDAR-pitched buildings of both samples): ridge height minus the 75th percentile
    of the cells within 0.75 m of the ridge line: median +0.08 m, median absolute 0.18 m, 90th percentile 0.38 m; the
    roof height at the outermost 1 m of cells minus their median: median absolute 0.10 m, 90th percentile 0.63 m.
  - **Pacific Tavern** (index 7477; known: gable, eave 6.1 m, ridge 8.7 m, 28 deg): as one L-shaped outline it is
    "complex" (stays flat; the page draws its detailed model anyway). Its south wing alone (frame S of the spec, 19.93
    x 9.7 m, as a one-building area.js): gable along the long side, ridge 8.82 m, eave 6.30 m, slope 0.516 (27.3 deg),
    MAD 0.08 m against flat 0.55 m.
  - **OSM `roof:shape` against the LiDAR class** (elements with both): OSM gabled 4,576: LiDAR gabled 3,546 (77 %),
    complex 749, flat 244 (5 %), hipped 17, pyramidal 8. OSM hipped 718: LiDAR gabled 507, hipped 20, complex 140, flat
    38. OSM flat 1,839: LiDAR flat 889, complex 655, gabled 149 (8 %), nodata 131. Of the LiDAR pitched roofs with an
    OSM flat / gabled / hipped / pyramidal tag, 3.7 % have OSM flat.
  - Page (headless Chromium, SwiftShader WebGL): no page error with `?view=rotherhithe` at 1600 x 900 DPR 1 and
    390 x 844 DPR 3, `?view=greenland` (1600 x 900), `?view=pier` (390 x 844 DPR 3) and the aerial links; Rotherhithe view mean luma with and
    without roof shapes 0.09340 / 0.09348 (1600) and 0.06705 / 0.06711 (390 DPR 3): the night photo view barely
    changes; the terraces in the aerial links show pitched roofs.
- **Faults met.** (a) `earcut` is not a global function on this page (`globalThis.earcut.default`, bound in the inline
  script): roofs-layer.js threw inside `buildBld()`, which runs in the `.then` of four loaders whose `.catch` only
  warns, so every building vanished with no console error. Pass page functions in the context; capture console
  warnings in headless runs. (b) The bearing was first written modulo 180, which flipped u for half the buildings and
  so the sign of the ridge offset: the profile check showed ridge cells lower than edge cells. u is now normalised to a
  bearing in 0 to 180 before the fits. (c) OSM `roof:shape=gabled` on buildings whose LiDAR fits slope down to the
  middle (valley or butterfly "London" roofs): the rule against the LiDAR fit removed 486 OSM roofs (852 to 366).
- **Parts (operation version 2, 2026-10-08).** Owner: the ordinary buildings are "painfully flat and samey". The
  12,513 complex outlines of version 1 (L and T shapes, wings, rear outriggers) are now cut into parts.
  - **Cut** (`lidar-roofs.py`, `decompose()`, rules `CUT`, written into roofs.json `cut_rules`): an outline whose area is
    under 0.9 of its minimum-area rectangle is cut by chords from its reflex corners (turn 20 deg or more; the extension
    of the edge before or after the corner to the first edge it meets; within 0.3 m of a vertex it snaps to it). A chord
    must run within 12 deg of an edge of 3 m or more (else a short skewed notch edge cut a long diagonal slice: index 6270,
    first run). Each piece is cut again while it is under 0.9 of its rectangle, up to 10 pieces, no piece under 10 m2 or
    2 m wide. Choice: the least waste (rectangle area minus piece area of the two pieces); cuts within 2 m2 (or 5 %) of
    the best are decided by the LiDAR (the summed error, cells x the best fit's median absolute error). Each piece is
    fitted like a building (cells 0.75 m from the outline and 0.4 m from the cuts).
  - **Fifth fit:** one inclined plane (skillion: `h = c + a s + b t`), kept when the slope is 0.08 to 1.0, the rise 0.6 m
    or more, and its error under 0.8 of the best gable's. The ridge is the high edge, through the outline vertex furthest
    uphill; bearing 0 to 360, the plane falls to the right of it.
  - **Choice** (`build-roofs.mjs`, `P.parts_gain` etc.): a complex building with at least one pitched part, or a LiDAR
    pitched building whose parts' summed error is under 0.75 of its one roof's (the rear outrigger fault), is drawn in
    parts. A part with no pitched fit is flat at its fitted level (at least 2 m, at most the model height + 1 m); a part
    with no cells at the highest eave of the others. A gable whose piece ends at a cut that crosses its ridge line,
    against a gabled or hipped wing whose ridge is 53 to 127 deg from its own (`cross_dot` 0.6) and no more than 0.3 m
    lower, runs on into that wing up to its ridge (`e0`, `e1`): the two roofs make a valley. A taller wing keeps its
    gable end at the cut.
  - **Same pieces in three places.** `roofs-layer.js` `pieces()` / `splitRing()` and `lidar-roofs.py` `split_ring()`
    must cut alike (a cut is `[piece, edge, t x 10000, edge, t x 10000]` on that piece's ring; the first piece is
    replaced, the second appended; a vertex within 1 mm of the next is dropped). `build-roofs.mjs` cuts with the page's
    code and stops when a piece differs from the Python ring by more than 1 cm. Change both or neither.
  - **roofs.json `m`:** per building: model index delta, number of cuts, the cuts, then 10 integers a part (shape code
    0 flat, 1 gabled, 2 hipped, 3 pyramidal, 4 skillion; x, z dm; bearing 0.1 deg; eave, ridge cm; half span dm; half
    ridge length dm or -1; run before / after the piece dm). Single roofs stay in `s`/`r` (code `k` = skillion).
    1,303 kB, 475 kB gzip (version 1: 641 kB, 235 kB).
  - **Page** (`prismParts()`): covers = each part's piece and its runs (the outline clipped to the band of the piece
    across the ridge, beyond the cut line, to the run's end). Outline walls go from the ground to the highest roof over
    each point (membership tested 2 cm inside); each cover's inner edges (cuts, run boundaries) get a wall only where its
    roof stands above every other cover there (tested 2 cm outside), so there are no gaps and no coplanar overlaps.
    Faces: each cover clipped per plane and at the eave and ridge; the depth test draws the union of the roofs. A run
    only crosses a wing with a different ridge direction, so faces never overlap in one plane (no z-fighting).
    `__docklands.ROOFS` gives `{ shape: 'parts', cuts, parts, eave, ridge }` for these.
  - **Measured** (logged run 2026-10-08, 21.5 min, of which lidar-roofs.py about 18 min; graph version
    `https://kgx.foaf.tv/id/graphroofsb6a65e444fa5affb`, 113,266 triples): 10,739 outlines cut; 5,331 buildings drawn in
    parts (2,679 were complex, 2,326 gabled, 302 skillion, 17 hipped, 7 pyramidal); parts: gabled 6,976, skillion 2,404,
    hipped 270, pyramidal 51, flat 5,054; 810 gable runs (valleys). Single roofs: gabled 14,704, skillion 1,745, hipped
    406, pyramidal 174, OSM 296; flat 6,464; complex 8,594; nodata 960. Of the 12,513 complex of version 1: 2,895 now in
    parts with a pitched part, 1,024 skillion, 8,594 still flat. 560 of the 7,052 flat became skillion (planes with a fall
    of 0.6 m or more; on a hand check 5 of 6 fit the DSM to 0.04 m or better).
  - **Fit against the DSM** (every building in parts; cells 0.75 m inside the outline; median absolute DSM minus drawn
    roof; a throwaway script, runs approximated as rectangles): were complex (2,923, drawn flat at the model height):
    median 1.15 m before, 0.24 m after, 90th percentile 2.76 m before, 1.02 m after; better for 2,721, worse for 175.
    Were one pitched roof (2,408): 0.22 m before, 0.10 m after; better 1,823, worse 132.
  - **Hand check** (DSM, drawn roof and difference side by side, outline and cuts drawn; random, seed 29): complex now
    in parts, 9: 5 right (form and ridge directions: 26063, 2254, 13789, 30659, 31078), 4 partly (one or two wings that
    are pitched in the DSM drawn flat: 11195, 2581, 23694, 13713). Pitched now in parts, 3 of 3 closer to the DSM (an
    outrigger as a skillion or a lower gable). Complex now skillion, 3: 2 fit, 1 doubtful (2630, a gable in the DSM).
    Still complex, earlier sample (seed 13) 6: mostly rectangles with no single roof (plant, a half-empty outline, an
    outline off the building); 1 or 2 look pitched.
  - **Pacific Tavern** (index 7477, known: south wing eave 6.1 m, ridge 8.7 m; north wing eave 3.4 m, ridge 6.0 m): one
    cut at ring vertex 4; south piece (with the corner) gabled, ridge 9.04 m, slope 0.665, eave 5.25 m at the OSM outline
    5.7 m from the ridge (the OSM wing is 11.4 m deep, the building 9.7 m: at 4.85 m from the ridge the plane gives
    5.8 m); north wing gabled, ridge 6.12 m, eave 3.29 m, and it runs 8 m into the south wing (a valley). Error against
    the DSM 1.62 m (flat) to 0.16 m. The page draws the detailed model there; turn off Layers > Show > "Detailed models"
    to see the roof data.
  - **Faults met.** (d) An oblique chord: the first gable-run rule took the cut's midpoint near the piece end; with wings
    at 57 deg (the tavern) the midpoint is 3 m short of the end and the run was skipped; `gableEnds()` now takes the
    point where the ridge line meets the cut, and the run is clipped beyond the cut line. (e) A flat part fitted at 0.2 m
    (an empty yard inside an outline, index 1838): flat parts are at least 2 m. (f) A skillion ridge centre at the
    rectangle's projection lay outside the outline box for a diagonal fall (index 1577): it is now the uphill vertex.
- **Limits, open.** 8,594 outlines stay complex (flat at the model height): mostly rectangles with no single roof shape
  (several roofs in one rectangle, plant, outlines that do not fit the building); next, grow planes from the cells
  (region growing or RANSAC) inside one outline. Parts that are pitched in the DSM but fail the rules are drawn flat
  (about 4 in 9 cut buildings have one). Cuts follow the outline only; a roof split that is not on a corner (a terrace
  row of one outline with steps in height) is not found. Semi-detached halves (hipped at one end only) come out gabled;
  no half-hip, mansard, butterfly or gambrel shapes. Heights are above the model ground `b`, not the DTM (median DTM
  minus `b` is about 0). Rerun after build-docklands.mjs and key-model-buildings.mjs; the fingerprint stops the page
  from using stale rows.
- **Rebuild:** `ROOFS_TILES=<dir of the 8 zips> ROOFS_PBF=<extract> node cwplans/tools/build-roofs.mjs` (default dirs:
  `cwplans/data/raw/docklands/lidar/` and `cwplans/data/raw/docklands/greater_london-latest.osm.pbf`, both ignored by
  git); `ROOFS_DRY=1 ROOFS_MEAS=<saved lidar-roofs.py output>` to tune the rules without a log entry. Then `npm test`,
  `node cwplans/tools/check-data-register.mjs --write`, a headless load.

## Building heights and big roofs by rule (2026-10-22)

Owner, 2026-10-22, on big buildings drawn as flat slabs in Canada Water: "Yes, do all of London eventually". So each fix
is a RULE over the whole model, written so that it can run over Greater London later; never a patch to one record.
Rebuild order: build-docklands -> key-model-buildings -> **model-heights** -> build-roofs -> **roofs-refine** ->
build-materials.

- **model-heights** (`cwplans/tools/model-heights.mjs`, rule in `cwplans/tools/storey-heights.mjs`, fault F52): the
  buildings the 2022 LiDAR did not measure (classes guess 3, levels 1, newer 4, and digs: LiDAR class, 300 m2 or more,
  ground 3 m or more under the terrain 60 to 120 m round it). Storeys: OSM levels > photo count (`photos.json`
  `buildings.<id>.storeys`) > construction index (one-building schemes only) > Wikidata P1101; a solved photo top
  (`solved_top_m_od`) gives the height. Height = base + typical x (storeys - 1 + plant storeys) by use.
- **Lesson: fit the storey height, do not assume it.** The rule fits base and typical per use (least absolute
  deviations) to the LiDAR-measured buildings with OSM levels in the same area (13,506 here): residential 4.5 + 2.95 m,
  office 4.4 + 4.4, mixed 5.7 + 3.3, retail 4.4 + 3.25, industrial 3.7 + 4.5, institutional 5.2 + 3.95. The CTBUH values
  (office 3.9, residential 3.1, mixed 3.5) are only the prior: on retail and industrial they were 4 and 3.5 m too high
  (mean error 4.1 and 3.6 m against 1.9 and 1.9 m fitted). Over a new area, refit; do not copy the numbers.
- **Lesson: planning storeys are scheme maxima.** The construction index (PLD `building_details`) gives one storey
  count per scheme, the tallest block ("part 3/part 5/part 6 storey", 24 storeys for a 45,534 m2 estate site). Used only
  for a one-building scheme whose description names no part heights and whose model outline covers 30 % or more of the
  site. Today that gives none: the 3 first matches (Padium in the 10 Bank Street site, UNCLE Deptford in The Warves, a
  Tidemill block) were all wrong.
- **New source code 5 `storeys`** (area.js `s`); `meta.heightRule` holds the fitted values, counts, `storeys` (index ->
  [storeys, source]) for the card, `flagged.i` (no storeys from any source) and `before` (the old values; a run on its
  own output restores them first, so the operation is idempotent). Cards (`building-keys.js`, `layers/keys.js`) name the
  source; colour by source treats 5 like levels. The model fingerprint (MFP) does not change (count and outline only),
  so roofs.json, materials.json and building-keys.json stay valid.
- **roofs-refine** (`cwplans/tools/roofs-refine.mjs`, `lidar-roofs.py --big 4000 --big-only`): every outline of 4,000 m2
  or more (no holes, no min_height), at any height, measured by the LiDAR, is cut by roof level: reflex corners as in
  build-roofs, then straight chords across the outline's rectangle axes where the median roof level steps by 2 m or more
  and the absolute deviation drops 20 % or more; up to 24 flat parts at their flat fit (90th percentile where the part
  still mixes heights, flat-fit error over 1 m). Kept when the levels differ by 2 m and the highest keeps the model top.
  The page draws them with the existing building-in-parts code (no page change): outer walls to each part's roof, inner
  walls where one part stands above the next. LOD 1 and 2 of the port stay flat prisms. Second rule: no LiDAR roof row on
  a building newer than the survey.
- **Lesson: a chord must cross its piece exactly twice.** A level split line is a full line across the outline's
  rectangle axis; in a concave piece it can cross four edges. `chord()` refuses those (the piece stays whole) instead of
  guessing which pair; the reflex-corner cuts run first, so most pieces are near-convex.
- **Limits, open.** 224 guessed buildings (6 m) and 3 digs have no storeys from any source (`meta.heightRule.flagged`):
  among them UNCLE Deptford, Seraphina, Dockley Apartments, Padium, Shurgard Storage, Amparo House, the Grinstead Road
  blocks. Sources to add: Overture/Microsoft heights for the box (owner approved, 2026-10-20), a photo count, PLD
  per-building storeys. Big outlines with a courtyard (holes) are not cut (pieces() has no holes). build-materials was
  not rerun (it needs the OSM extract): its storey classes use the old eaves until it runs.
- **Rebuild:** `node cwplans/tools/model-heights.mjs [--dry]` (no network); `ROOFS_TILES=<dir of the 8 zips> node
  cwplans/tools/roofs-refine.mjs` (about 2 minutes; the zips again from the EA survey service: 8 files, 525 MB, fetched
  in 2 minutes on 2026-10-22 through the proxy, one 404 that a retry fixed). Lesson: the service makes each zip again
  on each download (three downloads that day, three SHA-256 values a zip, the same rasters), so a zip's hash in an
  activity cannot be checked against a new download; hash the TIFs inside when that matters. Keep the zips in the
  ignored `cwplans/data/raw/docklands/lidar/` and delete them after the run. Tests: `cwplans/tools/test/model-heights.test.mjs`, `roofs.test.mjs`.

## Realistic look (2026-10-08)

Owner, 2026-10-08 (after the headset test): "the buildings without custom models are painfully flat and samey. We
should try at a minimum to guess roof types, but ultimately to get more realism." Roofs: section "Roof shapes". This is
the second half: materials, colours and window rhythm, as a new option (Layers > Style > "Realistic buildings",
`?look=real`); the default Map look is unchanged. Live (terraces in Deptford, Canary Wharf):
https://danbri.github.io/londat/cwplans/docklands/?look=real#v=1&c=-1425,1875,4,90,0.3,0.25&n=0&u=0 and
https://danbri.github.io/londat/cwplans/docklands/?look=real&view=cw

- **Files.** `tools/build-materials.mjs` (logged operation `build-materials`, kgx graph `materials`, skill
  `cwplans-dataflow`), `docklands/data/materials.json` (the page file, about 510 kB, 96 kB gzip, loaded only when the
  look is turned on), `docklands/look-layer.js` (`DocklandsLook`), `tools/test/materials.test.mjs`.
- **Evidence and rules** (all in the tool; `rules` in materials.json): the OSM element of each model index
  (`building-keys.json`; a part also reads its parent's tags) gives the type and `building:levels`; the extract
  (osmium tags-filter) gives `building:material`, `building:colour`, `roof:material`, `roof:colour`, `shop`, `amenity`.
  OSM shop and amenity nodes are projected through OSTN15 (`node cwplans/tools/fetch-raw.mjs grid` first) and matched to
  the outline that holds them, else to the nearest outline edge within 2.5 m. The registry use (atlas.json, as
  `nightUse`) marks homes and offices where OSM says only "yes". Then:
  - **Style** (8; the shader's window patterns): house, flats, estate (slab or tower block), office (punched), ribbon,
    curtain wall, shed (industrial, warehouse, garages, big retail), civic (school, church, hall). From the type, height
    (flats to 21 m, estate to 60 m, curtain above for homes; offices curtain from 35 m), footprint (a "yes" under
    150 m2 and 12 m is a house; over 1,500 m2 retail under 16 m is a shed) and the registry use. A glass material
    makes a tall building ribbon or curtain.
  - **Wall material**: the OSM tag (brick is split stock / red / brown by hash), else a weighted pick by style (house:
    stock brick 45, red 14, brown 12, white render 15, cream 8, pastel 6; estate: concrete 40 ...; curtain: three
    glass tints and silver metal), seeded by an FNV hash of the OSM id, so neighbours differ. `building:colour` replaces
    the material colour (named values are toned to building colours: "brown" is brick brown, not #a52a2a; glass mixes
    55 % of the colour with its tint).
  - **Storey class**: the nearest of four storey heights of the style (house 2.6, 2.83, 3.06, 3.29 m; office and
    ribbon 3.3 to 4.3; curtain 3.5 to 4.5; shed 4 to 7.9; civic 3.3 to 4.6) to the wall height (to the eave of a
    roofs.json roof) over the OSM levels, else a hashed spread (25 / 50 / 25 %) round the default. The bay widths (house
    2.3 m, flats 3.0, estate 3.3, office 1.6, ribbon and curtain 1.5, civic 3.4) vary by +/- 10 % per building in the
    shader for the brick styles.
  - **Shopfront**: a shop or amenity point in or at the outline, or a shop tag on the building, on a building of 4 m or
    more that is not a shed or civic: a ground floor of max(3.8 m, 1.2 storeys) with glass bays of 2.6 m, mullions and
    a fascia (dark blue or dark red by hash); a house with a shop becomes flats over a shop.
  - **Roofs**: pitched (where roofs.json gives a shape) slate, clay tiles or brown concrete tiles for houses, slate,
    grey concrete tiles or clay for others; flat: felt, gravel or a light membrane (towers over 40 m: mostly membrane);
    `roof:material` and `roof:colour` first. The aerial roof image (`roofTex`, a ground image chosen) still replaces
    roof colours under 40 m, as in the Map look.
  - **Night use**: homes for house, flats and estate styles, offices for office styles, only where the registry gives
    no use: Night then lights the ordinary buildings by use too.
- **materials.json**: base-36 strings, one fixed-width cell per model index: `c` code (2 digits: style x 8 +
  shopfront x 4 + storey class, 0 to 63), `w` wall colour (2 digits into `wall`, 164 colours), `p` and `f` pitched and
  flat roof colour (2 digits into `roof`, 102), `u` Night use, `e` evidence bits (3 digits: 1 building:material, 2
  building:colour, 4 roof:material, 8 roof:colour, 32 shop tag, 64 shop point, 128 registry use, 256 storey from
  levels). Everything without a bit is a guess. `model.fp` = `MFP`; the page warns and does nothing when it differs.
- **Page.** index.html: the script tag, the checkbox, `DocklandsLook.init({ MFP, load, rebuild })` after the roofs
  loader, and in `buildBld()` a look building (no photo facade tile; Map style, not Pixel art or Photo; colour by
  height source; no skyline year) is built white, then `DocklandsLook.paint(M, first vertex, model index, pitched)`
  multiplies each vertex's face shading (the white colour times `shade()`) by the wall or roof colour (u >= 0 or < 0),
  with +/- 7 % brightness and a slight warm or cool shift per model index, writes the alpha byte 132 + code, and adds
  1000 x use to `g.w` where the use is 0. Detailed models keep their own parts; photo facade tiles stay.
- **Shader** (prF, no new uniform or varying): alpha 132 to 195 is a look vertex. `lookSet()` at the start of `main`
  sets the globals BW (bay), FH (storey), GF (shopfront height) and LST (style); `nightCol` uses BW, FH, GF (1.8, 3.6, 0
  for every other vertex, so the Map look is unchanged) and lights shopfronts warm (70 %); `lookWall()` by day: slow
  wall mottling (3 m noise, faded with distance), grime at the foot, a light coping line under flat roofs, then per
  style: house windows with white frames and a door (dark or red) on a third of the ground-floor bays; flats; estate
  with lighter spandrel panels; office; ribbon bands; curtain wall (the wall colour is the glass tint, sky in the upper
  part, spandrels, light mullions); shed (cladding ribs, a 1.2 m block plinth, roller doors every 14 m); civic (a
  mullion per window). Glass: a sky gradient, some blinds. A window under about 3 pixels fades to its mean.
- **API for other layers** (the headset view draws with the page's `render()`, so the look shows there too):
  `await DocklandsLook.set(true | false)` (loads the file on first use, ticks the box, rebuilds, resolves to the state in
  force); `DocklandsLook.on()`; `DocklandsLook.data` (decoded arrays). xr-layer.js does not call it yet.
- **Night.** Look buildings light by use (most ordinary buildings now have one); the per-building seed and the window
  derivatives in `nightCol` come from `floor(gk.xy)` and `DW` for look vertices only, so the Map look's night is the same
  as before. The Map look's own seed `h(gk.xy * .0137)` still changes from pixel to pixel: a fault still in the Map look.
- **Faults met.** (a) Derivatives taken inside `lookWall` (called in a branch, using globals set in another branch)
  came out as per-pixel noise on SwiftShader: `fwidth` is now taken once at the top of `main` (`DW`) and divided by
  the bay and storey. (b) `h(gk.xy * .0137)` (the per-building seed the Night code also uses) is noise per pixel: the
  interpolated building centre differs in its last bits from pixel to pixel and the hash multiplies that by 43,758.
  The look hashes `floor(gk.xy)` (also in `nightCol` for look vertices: lit flats were speckled before). Both were found by rendering the inputs as colours (vec3(far, det, mask)) and reading a crop at 3x.
- **Measured** (logged run 2026-10-08, 40 s; graph version `https://kgx.foaf.tv/id/graphmaterialsca718efee790144e`, 40,958 triples: the buildings with OSM evidence): of 41,803 model buildings: house
  23,092, flats 11,738, shed 2,126, estate 1,982, curtain 876, civic 761, ribbon 665, office 563; shopfronts 3,745 (OSM
  points 2,911 buildings, shop tags 1,168; 4,370 of 4,958 shop and amenity nodes in the box matched); OSM
  building:material 5,061, building:colour 2,923, roof:material 1,991, roof:colour 3,277; storey from levels 12,979;
  registry use 509. Walls: stock brick 14,704, brown 6,549, red 5,917, white render 5,203, concrete 2,513, cream 2,241,
  pastel 1,307, metal 1,596, glass 1,066, stone 674, timber 33. Headless (SwiftShader WebGL, 2026-10-08): no page error or
  console error at 1600 x 900 DPR 1 and 390 x 844 DPR 3 with and without `?look=real` (Deptford terraces, Bow, Rotherhithe,
  `?view=cw`, `?view=rotherhithe` at night, `?pixel`). Option off, `&t=2026-10-03T21:30` fixed (the page clock moves the
  sky and the river traffic between runs: without it two runs of the same page differed by 0.008 in mean luma):
  rotherhithe, pier, greenland at 390 x 844 DPR 3: 0.07341 / 0.07341, 0.09434 / 0.09434, 0.08736 / 0.08732 (old / new
  page); pier at 1600 x 900: 0.10969 / 0.10971; the 1600 x 900 rotherhithe and greenland frames differed only where boats
  stood. Cost: turning the look on rebuilds the building mesh, 1.1 s (1.3 s the first time, with the fetch); a frame of
  `?view=cw` 3.2 to 3.6 s on SwiftShader with and without the look (no measurable change). `check-fp16-shaders.mjs`:
  prF still 25 fragment uniform rows and 8 varyings; passes.
- **Open.** The guesses carry no era: Victorian stock brick and 1980s Docklands brown brick get the same weights
  everywhere (OSM `start_date`, the LDDC estates or the Historic England list could set them); no balconies, bay
  windows, chimneys, dormers or parapets in the geometry; windows run across party walls of an outline that holds
  several houses; the shopfront follows the whole outline, not the shop's own frontage; pitched roofs have no tile
  courses; curtain walls show no reflections of the neighbours; window light at night is still drawn, not known.
  Not tested on a phone GPU or in a headset.
- **Rebuild:** `MAT_PBF=<extract> node cwplans/tools/build-materials.mjs` (default `cwplans/data/raw/docklands/
  greater_london-latest.osm.pbf`, ignored by git; needs osmium and the OSTN15 grid); `MAT_DRY=1` to tune the rules
  without a log entry. Then `npm test`, `node cwplans/tools/check-data-register.mjs --write`, a headless load. Rerun after
  build-docklands.mjs, key-model-buildings.mjs and build-roofs.mjs.

## WebXR (2026-10-08)

Owner, 2026-10-08: "add a thoughtfully designed webXR interface which exploits the extra screen space to fully exploit
the treasure trove of contextual location and event data available, including ways to highlight businesses in
different categories, events coming up that are in view etc." Live: the headset button (bottom right, above the locate
button) appears when the browser has WebXR; on any screen https://danbri.github.io/londat/cwplans/docklands/?xr=preview&go
opens the one-eye preview (drag to look round, tap to select; iOS Safari has no WebXR).

- **Files.** `docklands/xr-layer.js` (the layer), `docklands/test/webxr-mock.js` (a WebXR mock for headless runs),
  `docklands/test/xr-check.mjs` (8 checks: the menu, a stereo session, the preview at phone size).
- **Hooks in index.html.** `render()` takes one eye from `DocklandsXR.view` = { fb, x, y, w, h, proj, view, eye,
  target, noSky, clear, after }: it binds the eye's framebuffer and scissor, uses the given matrices (`CAM` from the
  projection), and leaves out what needs the whole canvas or the DOM: Line styles, splats, bloom, My KML screen lines,
  the DOM labels. In a session the page's own frames return at once. `pickRay(o, d)` runs the page's pick pass through
  a 0.004 rad camera along a ray (model metres, y x VZ). `drawModelMesh(m)` draws a `Mesh` with the page program.
  `DocklandsXRCtx` gives the layer the page functions.
- **Frames.** W maps the model (x, y x VZ, z) into the reference space: T(O) Ry(yaw) S(s) T(-c). Each eye's VIEW is the
  XR view's inverse times W, so the page shaders run unchanged; the eye point for haze and light sprites is W^-1 of the
  eye. Table: s = 1/1500 at first (+/- by 1.5), O 1.05 m in front at 0.76 m (local-floor), the page's view direction
  made forward, depth 0.02 to 80 m. Street: s = 1, you stand on the ground at c, Higher/Lower lift you by 30 m, depth
  0.25 to 16,000 m. A bearing turns by -yaw.
- **Panels** (canvas textures, world-locked round the place you stood at the start; Recentre moves them):
  Places in view (left, 50 deg): 12 categories with counts in view / in the model, a tap lights beacons and labels;
  "Open now" uses the registry occupants' hours (buildings.json, categories.json, the card's `ohOf`), Canary Wharf
  only. What's on in view (right): dated events within Today / 7 days / 30 days, nearest direction and distance; a row
  gives a leader line to the venue and the focus; markets with their next opening; Roadworks shows works now as
  orange stubs. Focus (above the table): the page's own building card read as text (`#info`), or the event or market,
  with Stand there / Go there and Centre. Control bar (low, tilted): Table, Street, -/+, turn 30 deg, Night,
  Recentre, Exit.
- **Data.** Places: `AT.buildings[k].cat` (alcohol counts as bars), `registry/model-box-pois.json` outside the
  registry box (OSM classes bar, education, health, sport, arts), the GLA cultural venues (category "Cultural venues").
  Events: `feeds/works/works.json` sources venue-events, planning and th-licences (dates: ISO, a bare date = all day, or
  none = left out); markets: source markets (OSM opening hours); works: street-manager, tfl-road, tfl-bus. The works
  file is a snapshot (`tools/fetch-works.mjs`); the panel footer gives its build date.
- **In view** = within 52 deg of the head's forward direction, horizontally (street: within 4.5 km); recomputed every
  0.45 s; the panels redraw only when the lists change.
- **Input.** `select` (trigger, pinch, gaze and pinch on Vision Pro, a tap in the preview): panel rows first, then a
  label within about 1 deg of the ray, then the page pick, then the ground (table: centre there; street: go there).
  Squeeze: drag the table (table) or go to the ground point (street). Thumbsticks: turn and scale (table), snap turn
  and walk (street). Every function is on the panels, so a device with only select works.
- **Faults met.** A trailing `//` comment put into the middle of a one-line method (Panel.layout, then the check
  script's save) cut off the rest of the line: put comments on their own line in these files. Chromium has its own
  `navigator.xr` getter: a mock must use `Object.defineProperty`. The button box (`#locBtns`) is made by locate.js
  after this layer's first await: wait for it. Labels of one building in several categories stacked: one label a
  building. On a portrait phone the preview sets the panels 1.35 times farther (same directions).
- **Owner's first headset test (2026-10-08, Quest, hand gestures only: the controller batteries were dead)** and the
  changes made the same day: framerate "felt fine"; "some items flicker"; "the lovely gold river lighting at night
  spews out everywhere"; the control strip "below table height", unnoticed "for ages"; "clicks seem not to hit";
  wanted "a grab mechanism to move city around me or reposition windows", other styles, "option to drop or raise the
  floor", a night sky over passthrough, trees and greenspace by default.
  - Gold everywhere: the `XRWebGLLayer` had no stencil buffer (the default is `stencil: false`), and night reflections
    are drawn only where the water marked the stencil. Fix: `{ depth: true, stencil: true }`. The preview never showed
    it (the page canvas has a stencil).
  - Flicker: table depth range 0.08 to 60 m (was 0.02 to 80); with the stencil the layer gets a 24-bit depth buffer on
    most devices. Not verified on the Quest.
  - Presses (selectstart/selectend, also squeeze): a short press (< 2.5 cm of hand movement, < 0.9 s) is a click on the
    ray of the frame before the pinch (a hand's pinch moves its own ray); label hits within 0.045 rad. A press that
    moves drags: on empty space one hand moves the table in 3D (up and down raises or lowers it); two hands turn it and
    scale it about their midpoint (street: turn only, one hand pulls the ground 30x); a panel's title (the bar's left
    end, the dots) moves the panel, which turns to face you. Hand position: `gripSpace`, else the ray origin.
  - Control bar: two rows at 28 deg left, chest height, 0.78 m: Table, Street, -/+, turn, Exit / Floor up, Floor down,
    Style (Map, Lines, CRT), Sky (Dark: the dark-site sky with the Milky Way, the default, also over passthrough at
    night; City: London's sky glow; Off), Night/Day, Photo (the left eye as a PNG; the page offers the photos after
    Exit), Recentre. Places and What's on moved to 62 deg.
  - Styles: Line drawing and Vector CRT draw into the eye (line-styles.js `frame()` takes fb and viewport); the CRT has
    no afterglow or glow in a headset (they use whole-canvas buffers). Pixel art and its isometric camera are not
    offered: an orthographic view per eye does not make a stereo picture.
  - The sky in a table view uses the eye's rotation and the model's yaw, without the 1:1500 scale (`XV.skyView`).
  - Trees are on by default on the page (loaded quietly 1.5 s after start) and in a session.
  - Drone and views (owner: "Also dont forget Drone etc mode"): a third bar row. Drone cycles Off, Copter, Plane,
    Boat, Tube, Walk, Under (drone.js); in a session the drone is stepped from the headset frame (`manual(true)`,
    `step(dt, 120)`), because the window's own animation loop pauses in an immersive session; `manual(false)` at Exit.
    Ride (default) puts its eye at your head at 1:1 and turns the world with its heading (eased, 0.35 s); Watch keeps
    the table and marks the drone with a small cyan diamond. A thumbstick steers while riding. View cycles the page's
    named views: a view with an eye point puts you there at street level (lift = its eye height above the ground),
    the others centre the table. The drone starts from the table centre (the page camera is set there first).
  - Controllers (owner, 2026-10-08: "I can test with controllers"): xr-standard mapping. Right stick: turn and zoom
    (table), snap turn and walk (street), steer (ride). Left stick: move over the map (table: 1.2 cm a frame at the
    table's scale) or strafe (street). A Table/Street, B Night/Day, X Recentre, Y hide or show the side panels, right
    stick press Photo; Wind (bar row 3) switches the wind layer. A haptic pulse on a hover change (0.12, 12 ms) and on a click (0.35, 30 ms). The mock has
    `pads[i]`; xr-check.mjs closes the stereo page before the preview (they share the software GPU).
  - Look (bar row 3): Map or Real (`DocklandsLook.set`). A session starts with the Realistic look; the page's own
    look comes back at Exit. The night-window seed of the Map look now also hashes floor(gk.xy) (the interpolated
    building centre gave per-pixel noise; found by the Realistic-look work), so Map night windows change pattern.
  - The Quest system menu with hands: look at the palm, pinch and hold (the right hand gives the Meta menu, with
    the screenshot); the page cannot change that gesture.
- **Not done / open:** no real headset test (the owner has to try it on a Quest or Vision Pro); performance with two
  eyes of the full scene is not measured on a headset; trees and splats are not drawn in a session; panels are
  world-locked, not body-locked; event venues are postcode centroids (O2: one point).

- **Relief in the headset (2026-10-08).** Owner: "in Quest3 city still looks flat". At the 1:1500 table, 42 m of ground
  (Greenwich Park over the Isle of Dogs) was 28 mm against 157 mm for One Canada Square, at the page's vz 1. The table
  now sets the page's vz (input `#vz`) to `S.relief` (2.5 by default; bar button "Relief": 1, 1.5, 2.5, 4); street and
  ride set 1; Exit restores the page's value (`applyRelief`, `setVz` in xr-layer.js). xr-check tests it (14 of 14).
  Still open: the ground is drawn at alpha 0.5 and its slope shading is weak (no RELIEF factor as in terrain-ring.js).

## Wind (2026-10-08)

Owner, 2026-10-08: "it would be cool to have weather - can we get wind vectors too?" Live:
https://danbri.github.io/londat/cwplans/docklands/?wind&view=cw (Layers > Show > Wind; `?wind` ticks it at load).

- **File.** `docklands/wind-layer.js` (global `DocklandsWind`; `init(ctx)`, `drawGL()`, `S` for tests). Hooks in
  index.html: the script tag after `stations-layer.js`, `DocklandsWind.init({ gl, A, cam, geo, groundAt, draw, nightOn,
  PIX, MVP, CAM, VZ })` before the My KML context, and in `render()` after `drawGlow()`:
  `if (globalThis.DocklandsWind && DocklandsWind.drawGL()) gl.useProgram(pr);`. That line is before the WebXR return,
  so each headset eye draws the wind too. Not drawn in Line drawing / Vector CRT (render returns earlier) or pixel art.
- **Off by default.** The layer animates (a redraw every 40 ms while it is on and the tab is visible; it stops when the
  tab is hidden, when Wind is unticked, and in a WebXR session, whose own loop draws), and the page's rule is no
  third-party request before the visitor asks (skill `docklands-sky`, "Weather and tide"). The first request goes when
  Wind is ticked.
- **Data.** Open-Meteo forecast API in the browser (no key, CORS), CC BY 4.0; the link "Weather data by Open-Meteo.com"
  is in the readout, as Open-Meteo asks ("a link next to any location Open-Meteo data are displayed"), and in Credits
  (Sky, weather and tide). One request for 20 points: a 5 x 4 grid over `A.meta.extent` (corners included; points are
  page metres turned into lon/lat by Newton steps on `A.meta.geo`), `cell_selection=nearest`, `wind_speed_unit=ms`,
  `timeformat=unixtime`, `start_hour`/`end_hour` = 6 hours from 2 hours before the page clock (`DocklandsSky.t`, else
  now). Variables: wind speed and direction at 10, 80, 120, 180 m and 975 hPa, `geopotential_height_975hPa`,
  `wind_gusts_10m`, `temperature_2m`, `cloud_cover`, `precipitation`, `weather_code`. More than 85 days back: the
  `historical-forecast-api` host.
- **Model.** `icon_d2` (DWD ICON-D2, 0.02 deg, about 2 km, hourly, 2 days ahead, runs every 3 h; London is inside its
  Central Europe domain), then `icon_seamless` when ICON-D2 has no value for the hour (beyond 2 days) or fails. DWD
  re-use is CC BY 4.0 with the source acknowledged (https://www.dwd.de/EN/service/legal_notice/legal_notice_node.html);
  register source `dwd-icon`. **Not the UK Met Office 2 km model** (`ukmo_uk_deterministic_2km`, which Open-Meteo has):
  Open-Meteo states that UK Met Office data is CC BY-SA 4.0, and londat `CLAUDE.md` allows no share-alike source other
  than OSM without the owner's agreement. Météo-France AROME HD (1.5 km, Etalab open licence, covers London) is the
  other candidate; not used.
- **Fallback.** If both models fail: the 10 m wind of the londat cache (`CwLive.theme('weather', 180)`, one point,
  Open-Meteo best match) when the clock is within 90 minutes of its time; a uniform field, 10 m only, and the readout
  says so. Else the readout says why ("did not load: ..."). After a failure the next try is 10 minutes later or when
  the clock moves an hour.
- **Field.** Per hour and point, speed and the direction it blows FROM (true) become a vector in page metres through
  the local unit vectors of true east and true north from `geo()` (true north is about 1.5 deg off grid north). Linear
  in time between hours, bilinear between grid points, clamped at the box edge. The readout direction is the mean
  vector turned back to a true bearing (16 compass points and degrees).
- **Drawing.** Three levels: 10 m above the ground (`groundAt`), 120 m above the ground (80 m or 180 m if 120 m is
  missing), 975 hPa at its geopotential height (about 300 to 400 m, over the towers). Per level 140 streamlines: half
  seeded over the whole box, half in a square round the camera target (side 1.6 x the camera distance, 1.2 to 7 km),
  R2 low-discrepancy seeds; RK2, 14 steps; a line stops at the box edge. Line duration T = clamp(L / mean speed,
  20 s, 1500 s), L = 0.14 x the square's side (250 to 900 m). Rebuilt when the target moves a quarter of the side, the
  side changes 1.5 x, or the field changes (each minute of the clock, or new data). Static buffers; nothing is
  uploaded per frame. The animation is in the fragment shader: a comet head runs along each line at
  `S.spd` model seconds a real second (the 10 m level crosses its line in about 3.2 s; the same rate for all levels, so
  the upper streaks are faster on screen in the true ratio); the readout gives the rate ("streaks 31x real time").
- **Program.** Own program (attributes 0 to 2 bound by name; enabled state restored after). A ribbon a segment, turned
  to the eye (`cross(tangent, eye - p)`), width in metres = clamp(0.0032 x distance from the eye, 0.6 m, 16 m), so it
  is about 3 px on a 900 px view and a fixed angle in a headset (no screen-pixel term). Colour by speed (blue 0, cyan 3,
  green 6, yellow 9, orange 13, red 18, magenta 25 m/s and more; key 0 to 90 km/h). Night: additive blending. Day: a
  dark edge 2.4 x wider first, then the colour with normal blending. Depth test on, no depth write.
- **Readout** (`#windKey` in `#top`, under the HUD; a tap folds it to one line): speed in km/h and m/s, direction,
  gusts at 10 m, temperature, the WMO weather word, cloud, precipitation, the model and the clock time (London), the
  animation rate, the Open-Meteo link. `#windNote` under Layers > Show: the model and the streak count.
- **Cost (measured 2026-10-08, headless SwiftShader).** 5,880 segments, 12,600 vertices (40 bytes each), 575 kB of
  static buffers; a rebuild 20 to 120 ms of CPU; `drawGL()` 1 to 11 ms of CPU (two draw calls by day, one at night).
  Frame time with a readback, `?view=cw` 1600 x 900 DPR 1: 3.7 to 5.8 s with Wind, 3.5 to 5.1 s without (SwiftShader
  noise is as large as the difference). Not measured on a phone GPU.
- **Tests.** Mock the API with `page.route(/open-meteo\.com\/v1\/forecast/, ...)` (an array of 20 objects with
  `hourly.time` in Unix seconds from `start_hour`), then read `DocklandsWind.S` (`field`, `stats`, `data.model`,
  `tried`, `err`) and `#windKey`. Runs: `?view=rotherhithe&wind` 1600 x 900 DPR 1 (night), `?view=plan&wind` 390 x 844
  DPR 3, `?t=2026-10-08T13:00&view=rotherhithe&wind` (day), and `?view=cw&wind` with the real API: no page errors.
- **Faults met.** (a) In the container, `api.open-meteo.com` answered curl with "Daily API request limit exceeded"
  (shared address), yet the browser got `icon_seamless` data. Every `icon_d2` request from the container failed
  after about 30 s ("Failed to fetch" from a blank page, one point or 20; in the page, the 30 s header limit), and one
  `icon_seamless` body arrived cut. Cause not found (the agent proxy, or the API). So ICON-D2 for London was not seen
  from here; the fallback worked. The header limit is now 25 s (the body has none), so a visitor waits at most 25 s
  before the fallback. Check on a phone: the readout names the model. (b) The first seeding left a quarter of the box empty (stratified cells counted past the seed
  number): R2 sequence instead.
- **Open.** The wind grid is not in the hourly cache (the cache has one point, `current` only); a `wind_grid` theme
  in `cache-londat.mjs` (one request, 20 points x 5 levels, a few kB) would make the layer work with no third-party
  request and give a history. The streamlines are of the field at one time (no pathlines); 975 hPa is drawn flat at
  the mean geopotential height; vertical wind is not drawn; the grid (about 1.9 km by 1.9 km) does not resolve the
  towers' own wakes, which no open model gives.

## Terrain of London (2026-10-08)

Owner, 2026-10-08: "we should pull in open(ish) altitude data for all of London from whatever that API is we used on
the glitchcan-minigam trees bristol game. City would be less flat." That API is OpenTopoData
(https://www.opentopodata.org/), dataset `eudem25m`, as in danbri/glitchcan-minigam `trees/tools/fetch-elevation.mjs`.
Live (south over the model to the North Downs, vertical exaggeration 3):
https://danbri.github.io/londat/cwplans/docklands/#v=1&c=-1000,9000,50,14000,3.0,0.18&n=0&u=0&g=vz:3

- **Source and licence.** EU-DEM v1.1 (Copernicus Land Monitoring Service, 25 m, SRTM and ASTER merged, about 7 m RMSE
  vertical, EVRS2000, a surface model in part: woods and dense blocks lift it). Copernicus data policy, Regulation (EU)
  No 1159/2013: full, open and free access; tell the public the source, say that it is modified, do not suggest EU
  endorsement. Not share-alike. copernicus.eu stopped distributing EU-DEM in January 2024; OpenTopoData hosts v1.1
  (https://www.opentopodata.org/datasets/eudem/, read 2026-10-08). Register source `copernicus-eudem`. Credit line:
  page credits, "Ground, heights and river" (injected by terrain-ring.js).
- **Public API limits** (opentopodata.org, 2026-10-08): 100 locations a request, 1 call a second, 1,000 calls a day.
- **Files.** `tools/fetch-london-terrain.mjs` fetches, then runs the logged operation `fetch-london-terrain` (kgx graph
  `london-terrain`, named in `kgx/external-heads.json`; the store is not repacked). Raw: `data/raw/london-eudem25m-250m.json.gz`
  (398,550 bytes; heights keyed by "lat,lon"; it is also the request cache, saved every 10 requests, so a re-run
  fetches nothing; `--no-fetch` runs only the operation). Page file: `docklands/data/london-terrain.json` (179,002
  bytes; Pages serves it gzipped): `x0 -34550, z0 -20700, cell 250, nx 237, nz 185, dm[]` (decimetres, rows north to
  south as `A.terrain`).
- **Grid.** BNG E 503000-562000, N 155000-201000 (59 x 46 km: Hampstead, Alexandra Palace, Epping Forest edge, Shooters
  Hill, Crystal Palace, the North Downs scarp at the south edge). 250 m: 43,845 points, 439 requests, about 14 minutes
  (1.9 s a request with the 1.1 s wait), 0 no-data points. BNG to WGS84 by the OSGB36 Helmert (about 2 m out; enough
  for a 25 m DEM at 250 m). A finer grid costs requests by the square: 200 m would be 684 requests, 125 m 2,700 (three
  days of the public quota).
- **Measured heights** (max within 1.2 km of the summit): Hampstead Heath 138.0 m, Shooters Hill 128.3, Crystal Palace
  116.4, Alexandra Palace 108.6, Westerham Heights 247.4 (box maximum 272.7 at E 539250 N 155000, the south edge);
  minimum -9.4 (E 560000 N 173000, a pit). Thames at Tower Bridge 2.5.
- **EU-DEM against the LiDAR** inside the model box (690 lattice points, nearest 20 m LiDAR ground point): EU-DEM minus
  LiDAR median +2.0 m, 10th percentile -0.8, 90th +6.4 (EU-DEM sits on roofs and trees in part).
- **Page** (`docklands/terrain-ring.js`, Layers > Show > "Hills of London", on): the coarse grid outside the model box
  (cells that meet the box are left out), plus a strip that zips the box edge (all 1,310 LiDAR edge points, their own
  heights) to the first coarse grid line outside, so there is no gap and no step. Within 2,500 m of the box the coarse
  heights take the LiDAR-minus-EU-DEM offset of the nearest edge point (mean of +/- 7 edge points), faded with a
  smoothstep. Colour: the page's ground colour (`C.ground`, rebuilt when the style changes it), lighter with height
  above 10 m (up to x 1.45 at 160 m) and slope shading x 6 (a 250 m cell shades almost flat otherwise). Haze: vertex
  alpha falls from 1 at 2.5 km from the box to 0.2 at 37.5 km. Mesh: 44,465 vertices. Draw: in `render()` after the
  LiDAR terrain, with its alpha and the night dim (`nDim`); a depth pass, then colour with `LEQUAL`, so a near hill hides
  the one behind it although the ground is see-through. Not drawn in "Splats only" or Line drawing. VZ applies (page
  program).
- **Far plane.** `persp` far = max(cam.dist x 6 + 6000, `DocklandsRing.far()` = 60,000 m while the layer is on). Depth
  precision is set by the near plane (`max(2, dist / 400)`), not the far, so the change costs nothing measurable in
  24-bit depth. Free-camera views (`cam.eye`: drone, setEye, share `e=`) keep `cam.far || 20000`.
- **Measured** (headless Chromium, SwiftShader WebGL, 2026-10-08; before = layer off, after = on, same page): no page
  error at 1600 x 900 DPR 1 and 390 x 844 DPR 3 in `?view=rotherhithe`, `greenland`, `pier`, `area` and the share links.
  South view above at 1600 x 900: 34.8% of pixels change, mean luma 0.161 to 0.210. Night photo views: mean luma the
  same to 4 digits (0.0933, 0.0891, 0.1107 at 1600 x 900); the changed pixels are in the water glitter and the moving
  sky lines, not the ring (the skyline and the dark ground hide it). `test/xr-check.mjs`: menu and stereo checks pass;
  the preview step timed out on `page.goto` (30 s, the Python server was slow), not on a fault found.
- **From the river the ring is mostly hidden.** Greenwich Park (Observatory 46 m) is inside the LiDAR box (the box goes
  to N 176700), so it was on the page before. At river level (eye 6 m, Island Gardens) the ring changed 0.1% of the
  pixels: the park, Blackheath's edge and the riverside blocks hide what is behind. Shooters Hill shows from a height:
  https://danbri.github.io/londat/cwplans/docklands/#v=1&c=2642,1552,70,3000,-2.098,0.06&n=0&u=0 (from about 250 m over
  Canary Wharf; 9.9% of pixels change) and close to it
  https://danbri.github.io/londat/cwplans/docklands/#v=1&c=6200,3800,120,6000,-1.2,0.12&n=0&u=0&g=vz:2 .
- **Open:** no water, roads or buildings outside the box (the Thames stops at the box edge); EU-DEM in the river is
  ground, not water; the haze is by distance from the box, not from the eye; not looked at on a phone GPU.

## Three.js port (2026-10-08)

An experimental port to three.js r186 in the top-level folder `docklands/` (not under `cwplans/`; owner, 2026-10-08:
"Change it to serve from top level /docklands/ folder, and merge"): https://danbri.github.io/londat/docklands/ . It reads
the data, vendor scripts and models of the WebGL page through `../cwplans/docklands/`; the data register covers only
`cwplans/`, so the port's code files have no register entries. What it covers, the files and the URL
switches: https://github.com/danbri/londat/blob/main/docklands/README.md . three.js is vendored in
`third_party/three/` (its README says how to upgrade); the Pages workflow publishes that folder only.

- **One renderer, two backends.** `THREE.WebGPURenderer` takes WebGPU where `navigator.gpu` exists and falls back to
  WebGL 2 by itself; `?webgl` forces WebGL 2. Write materials in TSL (`three/tsl`), never in raw GLSL or WGSL, so one
  graph serves both. `renderer.backend.isWebGPUBackend` tells which one runs; the page shows it.
- **Tiers.** Cascaded shadows (`CSMShadowNode`) and night bloom (`BloomNode` in `THREE.RenderPipeline`; `PostProcessing`
  was renamed in r183) are on by default on WebGPU only. They work on WebGL 2 too (tested headless), at a higher cost.
- **Reuse, do not convert.** The port reads the WebGL page's data files unchanged. `build.js` `MeshF` keeps the vertex
  layout of `index.html` (f: x y z u packed-rgba; g: centre x, centre z, base, night kind) so `roofs-layer.js`
  (`DocklandsRoofs.prism`) and `look-layer.js` (`DocklandsLook.decode`, `attach`, `paint`) run on it as they are; then
  `toGeometry()` splits it into the attributes `position`, `uw`, `col` (normalised bytes; the alpha byte is the
  material code, never opacity) and `gk`. A detailed model loads as its glTF file (`../cwplans/docklands/models/*.glb`, page frame,
  origin at the model's `t` in building-models.json) with `GLTFLoader`.
- **Shading.** The builders pass an identity `shade()`: three.js lights the faces (`flatShading` normals from the
  derivatives, `DoubleSide` because the outline rings and the roofs come in both windings). The data colours are sRGB;
  the TSL graphs convert them with `sRGBTransferEOTF` before lighting.
- **Night** is the facade program's `nightCol` as `emissiveNode` (scaled by `U.night` from the sun's altitude, -2 to -8
  degrees), so the lit windows feed the bloom. The halo of One Canada Square is index.html `CROWN.NEUTRAL`; the campaign
  colours by date are not ported.
- **Water.** The LiDAR ground over the river is the survey's water surface and hid the water polygons in the first
  build. `terrainGeometry()` sinks the ground inside each water polygon to 1.5 m below the water's level and, since
  2026-10-11, cuts the terrain triangles along the outlines with a quay wall ("Three.js port: dock edges follow the
  outlines (2026-10-11)"; before, the edge cells stayed as a 20 m bank: fault F54).
- **Sky.** `SkyMesh` (TSL) is scaled to 10 km, drawn first with no depth test (the camera's far plane is 20 km at
  least); stars are a `Sprite` with `PointsNodeMaterial` and instanced position and size (WebGPU draws points 1 px only).
- **Near plane.** For a photo view the eye is a few metres above the water: near = min(dist / 400, height above the
  ground / 2), clamped to 0.5 to 40 m. With dist / 400 alone the foreground was cut away.
- **Chromium 141 fault.** three.js r186 puts `swizzle: 'rgba'` in every texture view descriptor; Chromium 141 (the
  container's Playwright browser) throws a TypeError on it and every WebGPU frame failed. `main.js` wraps
  `GPUTexture.prototype.createView` to retry such a call without the member. Remove the wrapper when the browsers in use
  accept it.
- **Layers (2026-10-08).** Each layer is a module in `docklands/layers/` (`export default { id, label, on, async
  init(ctx, on) -> { object, setVisible, ownUi } }`), loaded by `loadLayers()` in main.js from `LAYER_IDS` (default: trees,
  ring, walls, riverbed, floors, under, stations, skyline; `?layers=a,b` loads only those, `?<id>=0|1` its state). `ctx`
  gives THREE, scene, camera, controls, A, U (with `U.cut`: fragments above it are discarded, for the cut-away), DATA,
  WEBGL, ui (toggle, slider, section, note into `#layersExtra`), meshes (terrain, water, greens, rail, roads, buildings,
  models), buildOpts (merged last into buildBuildings: heightOf, colourOf, towers, look, skip), rebuildBuildings, onFrame,
  showCard, stats. `LAYERS[id]` is `{ mod, api, on }`: the api is kept as returned, so its getters stay live (a spread
  copied them once). Group 1 was written by four subagents in parallel, one file each, tested with `?layers=`; the
  parity table is in docklands/README.md. `ctx.addPick(ray => null | { distance, open() })`: a tap opens the nearest of the
  building under the ray and the layers' hits (stations uses it); `ctx.setBuildingMode('ghost' | 'solid', who)`: the
  buildings see-through while any layer asks (floors). Water (2026-10-08, a subagent; streaks by the
  coordinator): docklands/water.js makes a depth map (750 x 560, 10 m cells, R8) from the UKHO soundings and the dock
  beds (North Dock from under.js; other docks 10 m, ponds 2 m: stated defaults); materials.js waterMaterial: colour by
  depth, two octaves of ripple normals, Schlick fresnel; layers/water.js: one TSL `reflector()` at the area-weighted mean
  level (2.74 m OD), on by default on WebGPU, `?water=1` on WebGL 2. One displaced mirror sample broke the lit window
  rows into zigzags; seven samples along screen y (weights 1 to 4) give the vertical streaks of a river at night.
  three.js r186 fault: a mesh first drawn with an empty BufferGeometry is never drawn after it gets a geometry
  ("position not found"): start with a real geometry and hide the mesh (main.js `sel`, layers/routes.js). Open framework
  item: a CSM `maxFar` fault (a faint band at the far edge of the shadow range on WebGPU).
- **Trees: species and seasons (2026-10-09).** Owner, 2026-10-09: "make trees more realistic including seasonality,
  ideally taking species from osm or elsewhere official data." `docklands/layers/trees.js` reads `data/trees.json` and
  `data/tree-species.json` (`cwplans/tools/build-tree-species.mjs`; activities `fetch-tree-leaf-tags`,
  `build-tree-species`): one profile letter and one basis letter per tree, in the order of trees.json (the page uses the
  file only if `n` matches; else it maps each taxon itself). Profiles, taxon rules and setting mixes are in
  `docklands/tree-species.js` (Node imports it too). Basis: S species, G genus or family (from the source), L OSM
  `leaf_type`/`leaf_cycle`, T street, P park or garden (and every TOW crown outside water and woods), W wood, R within 15 m
  of water: L, T, P, W, R are INFERRED (20,480 of 81,875 on 2026-10-09: all 12,670 TOW crowns, 7,471 OSM nodes, 224 GLA and 115
  TPO records with no usable taxon such as "New tree pit"; OSM leaf tags decided 437 of them). The GLA Public Realm Trees (Nov 2025) already hold the borough inventories (the older London Datastore "Local
  Authority Maintained Trees" is the same kind of data, older): 54,836 of 55,060 GLA trees have a taxon. Drawing: one
  InstancedMesh per shape class (broad 36 triangles, conical 21, columnar 48, weeping 70, small 20, birch 40), one for
  trunks (5-sided, 10), one for twigs (3 crossed quads, 6, alpha-tested branch pattern; deciduous only), one for the far
  form (10 triangles): 9 draw calls (10 with the specks since 2026-10-20). **Level of detail** (replaced on 2026-10-20 by
  cells of 500 m and the screen-size rule: section "Three.js port: trees by cell, JS heap"; the first rule was this) (coordinator, 2026-10-09: the first version cost about 5.4 M
  triangles a frame; budget 1.5 M for phones and the Quest 3): full trees within 380 m (3D) of the camera, at most the
  9,000 nearest; beyond, the far form to 6.5 km, no trunk, no shadow; re-selected when the camera has moved 25 m. The
  near meshes get the near trees copied into preallocated buffers (mesh.count, update ranges); the far mesh holds every
  tree once and its vertex stage collapses the ones within the near radius of the last re-select (`uSel`, `uNearR2`) and
  beyond 6.5 km, so a re-select costs a loop over the trees plus at most 9,000 copies (about 9 ms in software). Far
  forms of bare trees are a thin twig-coloured haze (holes at 45 % or more).
  The season is the uniform `uDay` (day of the year of the page clock in London, set in an `onFrame` hook when
  `ctx.clock` changes); per instance: leaf and autumn colours, (leaf-out, autumn, bare) days +-5 days a tree, evergreen,
  airiness, bloom colour and day. Leaf density = smoothstep(out - 12, out + 20) x (1 - smoothstep(autumn + 12, bare));
  fragments are discarded where 3D noise of the unit crown position is above it (leaf-fall holes, airy crowns); the crown
  shrinks to 0.6 and collapses below 0.04; twigs collapse behind a full closed crown. Wind: the crown tops sway by
  `WU.windSpeed` x 0.003 x crown height towards `WU.windDir` (TSL `time`, so only while frames run). **three.js r186: a
  material's `positionNode` replaces `positionLocal` AFTER the instance matrix** (the first try, written in unit space,
  drew every crown at the origin): work in model metres from `positionLocal`, with a per-instance crown centre; read
  `positionGeometry` in the fragment stage for noise fixed to the crown. To count a frame's triangles set
  `renderer.info.autoReset = false`, `reset()`, draw once (the default sums or resets per render call).
- **Second wave (2026-10-09, nine subagents and the coordinator).** Layers: tide (`tide.js`, own EA harmonic fit; skill
  docklands-sky "Tide prediction"), water surface (`layers/wind.js`, `debris.js`), ships (`layers/ships.js`), piers
  (`layers/piers.js`), aircraft (`layers/planes.js`, simulated), wildlife (`layers/wildlife.js`), night lights
  (`layers/nightlights.js`), weather (`layers/weather.js`), species trees with seasons and LOD (`layers/trees.js`,
  `tree-species.js`), the reveal sheet (`reveal.js`, called from loadLayers). Shared contract in `water.js`: WU.tideLevel,
  tideRate, windSpeed, windDir, and boat wake slots (setWakes, MAXW 16). The roof port was checked exact for all 22,654
  roof buildings. Faults met: in r186 a mesh's `positionNode` acts before the instance matrix only from `positionLocal`;
  WebGPU allows 8 vertex buffers; point sprites need their size scaled by `viewportSize.y / canvas height` or the mirror
  (0.35 scale) draws them 3x too big; an unlit (MeshBasic) part needs dimming by `U.night` or it glows at night;
  photo views stand on pontoons, so pier parts and vessels within a few metres of the camera hide; a layer that replaces
  `buildOpts` keys must restore the earlier values (skyline vs piers); concurrent writes to `pipeline.json` by subagents
  lost activities (integrate shared files once, at the end). Cost: trees with species crowns cost 5.4 M triangles a frame
  before LOD (0.8 to 0.9 M after). The full page in software WebGPU takes 70 to 120 s to a screenshot; under a load
  average of 25 to 50 it never got there: test when the container is quiet.
- **Third wave (2026-10-09).** Facades and the Realistic look in buildingMaterial (all derivatives taken at the top of
  the graph: WGSL allows derivatives only in uniform control flow), `crown.js`, `styles.js` (an `rtt()` graph cannot hold
  `If`, `.and()`, `.or()` in r186: use float masks), overlays (`overlay-kit.js`, `layers/overlays.js`, `river.js`,
  `kml.js`, `locate.js`, `keys.js`), `drone.js`, `plotter.js` (loads the WebGL page's plotter-svg.js), `music.js`, splats
  (own TSL renderer: no splat library works with WebGPURenderer r186), WebXR (`xr.js`: WebGL 2 backend in a session; the
  model stays in metres and the eye camera hangs under a rig with matrix W^-1, because the TSL materials read
  positionWorld; r186 Camera.updateMatrixWorld drops scale from the view matrix, so the preview camera is outside the
  scene with its matrices set by hand). Check: `node docklands/test/xr-check.mjs` (23 steps, WebXR mock).
- **Test.** `node docklands/test/load.mjs` (WebGL 2 in SwiftShader) and `--webgpu` (WebGPU on Dawn's
  SwiftShader adapter: `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan
  --use-vulkan=swiftshader`). Server on the repository root at port 8188. It fails on a page error, a console error or
  an HTTP error, and writes screenshots to `docklands/test/out/` (ignored by git). Hook: `window.__docklands3` (`backend`,
  `STATS`, `setView`, `setCam`, `camState`, `setClock`, `pickAt`, `selectModel`, `shareHash`).
- Measured 2026-10-08 (headless, software): 41,803 buildings in 80 tiles, 1,127,712 triangles, built in 1.8 to 3.5 s;
  a frame submitted in 15 to 24 ms (WebGL 2) and 47 to 102 ms (WebGPU with shadows and bloom). Software numbers only;
  not yet measured on a phone GPU.

## Three.js port: menu, time wheels and defaults (2026-10-09)

Owner, 2026-10-09: "Ensure all functionality we had in original menus is available but through more intuitive structure.
Include a looping carousel at top for time of day, time of year."
- Since 2026-10-21 the wheels, the clock label, the hour slider and the night button read the wall clock of the view's
  zone (`docklands/clockzone.js`: London in the model, Madrid over León, Sarajevo over Sarajevo; `?tz=`), never a London
  constant: skill docklands-sky, "Place-aware page clock". New clock code takes `ZONE` (`__docklands3.zone`).
- `docklands/menu.js`: the drawer has six tabs (Views, Look, Layers, Go, Time, About). `ctx.ui` methods take an optional
  `{tab}`; `ui.tab(place)` switches the place and returns the previous one. `MENU_PLACE` in `main.js` gives each layer
  its place; a module can override it with `menu:`. Layers groups: City, Below ground, Water and river, Live, Simulated,
  Data overlays, My KML. The drawer closes by its cross, Escape, a tap on the map and a swipe left.
- `docklands/carousel.js`: the two wheels at the top (time of day, day of year), both wrap; sun, night shading, moon
  phases, the daily tide range with S and N marks. A clock set by the visitor goes into the share hash as `t=`.
- Menu > Views > Share this view (as nav.js in the WebGL page): the share sheet on a touch screen, else the clipboard.
- The Menu map in https://github.com/danbri/londat/blob/main/docklands/README.md lists every old control and its new
  place ("WebGL only" where the port has none). Check: `node docklands/test/menu-check.mjs --base <server>`.
- Defaults (owner, 2026-10-09: "Default to realistic buildings and all wind/weather", "all checkbox datasets on by
  default (except kml feeds)", "Uncheck helicopter route default"): Realistic buildings (`?look=0` off), Open-Meteo wind
  and weather (`?weather=0` off), every Data overlays part except the helicopter route (`?ov=`), every River part
  (`?river=`). Floors and splats stay off.
- Faults met: all River parts on at load meant the day-change rebuild read `RV.data.pla` before it loaded (WebGPU page
  error "reading 'items'"); `buildPart` now returns until a part's files are in. With every layer on, a page takes
  longer than the load test's 180 s at 390 px on software WebGPU, and the menu check takes about 25 minutes: test the
  aircraft or one layer with `--query 'layers=...'`. Open-Meteo answers 429 after many test runs from one container.
- Open: at 1280 px the open drawer covers the left part of the wheels; the aircraft status note does not fold.

## Three.js port: parity checks and audit lessons (2026-10-09)

- Audit with evidence of the owner's goal items: https://github.com/danbri/londat/blob/main/docklands/AUDIT.md (tests
  `docklands/test/history-check.mjs`, `roofs-compare.mjs`, `piers-check.mjs`, `wildlife-check.mjs`, `trees-season.mjs`,
  `reveal-frames.mjs`; captures in `docklands/test/audit/`).
- Before you port a "partial" row of the README parity table, read `git log` for the file: the row can be older than the
  code (below ground, pixel art and WebXR were ported in ea16292f and 3976bbba while the table still said partial).
- Look > Model (`layers/model.js`): Buildings solid, see-through, hidden (`?bmode=`), Detailed models and Roof shapes
  (`?models=0`, `?roofshapes=0`), Satellite 2026 ground (`?ground=s2`), Key to colours. `main.js` calls
  `setGround(qs ground)` at start, so `s2` is skipped there and set by the layer. `buildOpts.skip` is one object that
  several layers replace: wrap the earlier value, never assign a plain Set. Read the earlier value after your last
  `await`, not before it. Never delete a build option that your layer did not set: on 2026-11-24 the Tower Bridge
  walkways (`layers/bridges.js`) stayed a 45 m solid block, because `layers/skyline.js` set "today" at start and
  deleted `skip` with nothing saved, and `layers/model.js` read the old skip before its model-list `await`. Both are
  fixed. Check a hidden part in the page: pick it and read `mesh.userData.bi[face.a]` (the model index).
- Recorded and live aircraft: the reported position is the aircraft, not its wheels. Lift the model only to keep the
  wheels above the ground, and lift trail points by the same rule (they were 2.75 to 5.1 m apart before 10a94413).
  `&planecam=<n>` follows recorded aircraft (`?t=2026-10-08T18:00&layers=planes&planecam=3&planecamd=70`).
- A camera moved in an onFrame hook must move before the labels are projected, with `camera.updateMatrixWorld()`.
- The open drawer sets `body.drawerOpen`; `--dw` is its width. At 900 px and wider the wheels and the bottom-left notes
  (`#blNotes`, ordered by CSS `order`) move right of it. At 390 px the wheels fill 60 to 124 px from the top: a fixed
  control at the right starts below 130 px.
- Wind and weather share one Open-Meteo request a day (`docklands/meteo.js`). The Open-Meteo daily limit is shared by all
  sessions in a cloud container (HTTP 429): test the data path with a Playwright route that answers api.open-meteo.com.
- Wildlife seasons: record counts by month measure recording effort; divide by all records of that month first.
- EA archive CSV rows are not in time order: sort before finding high water. Use EGLC METARs (Iowa Environmental
  Mesonet) as the truth for wind and low cloud, not ERA5 against Open-Meteo.

## Three.js port: second parity round (2026-10-09, afternoon)

- Layers > Who is inside (`layers/overlays.js`): the 14 chips of the WebGL page (11 occupant glows from the atlas `cat`,
  heritage, quality and live crime pins; `?glow=`, `?pins=`). The WebGL page's default orange buildings are not
  occupants: they are the Map look's height source colour (OSM levels or newer than LiDAR), shown with `?look=0`.
- Look > Windows (`U.win` in materials.js; put the gate in the branch condition so derivatives stay outside branches) and
  vertical exaggeration (`?vz=`): a y scale in `camera.matrixWorld`, never in the scene, so CPU projection, rays,
  positionWorld and cameraPosition stay in model metres. Wrap `Camera.updateMatrixWorld` and `updateWorldMatrix` (r186
  drops scale from matrixWorldInverse). Not applied yet: pixel art, the water mirror, Drone and planecam, headset.
- The cut view is dark (#0f1215) until the visitor sets the clock (main.js DRIVE), as the WebGL page.
- Sky (`layers/sky-extra.js`, Time tab), names (`layers/placenames.js`), walking network (`?walk=1`), About and the Live
  data box with traffic cameras (`about-extra.js`). A child of a group that follows the camera must have no translation of
  its own. Sky colours added in TSL with toneMapped false: wrap them in sRGBTransferEOTF.
- onFrame hooks run before the render updates `camera.matrixWorldInverse`: call `camera.updateMatrixWorld()` before
  `project()`, or labels go wrong after a camera jump with `animate=0`. `?layers=` loads any layer id.
- vz everywhere (96cfe48a): `Object3D.lookAt` reads the eye from `matrixWorld`, so make the matrix rigid during lookAt;
  mark wrapped cameras with a WeakSet (a clone copies userData, not the wrappers); keep the sky undistorted with
  `material.setupModelViewProjection` (not positionNode); mirror under a y scale: S·Rf_h = Rf_(vz·h)·S, wrap
  `ReflectorBaseNode.updateBefore`. The mirror is on by default on both backends (the water body nearest the eye).
- A link with `?layers=` loads only those layers. The owner opened a test link with `?layers=planes` and saw no trees;
  the page now shows "Test view: only the layers ..." with a link to the full page. Never give the owner a link with
  `?layers=` unless you say so.
- Phones: with every layer on, the page draws about 2.8 M triangles; the owner saw no trees after a reload on a device
  (2026-10-09, not yet diagnosed: memory is the first suspect).

## Three.js port: navigation (2026-10-09, evening)

Owner, 2026-10-09, iPhone, after the day's releases: "Orbit controls increasingly hard to use for fine grained
navigation. Drone modes have vanished as has snap to go upside down." `docklands/main.js` "navigation" now does what the
WebGL page's index.html gestures and `nav.js` do; three.js OrbitControls stays only as the holder of `camera` and
`controls.target` (other modules read them and `controls.enabled`), with `enableRotate`, `enableZoom`, `enablePan` and
`enableDamping` false and `maxPolarAngle` pi - 0.05 (the limits are the code's own). README "Navigation" lists the rules.

- **Why it was hard** (measured, `docklands/test/nav-feel.mjs`, synthetic events in the page, 1280 x 800, `?layers=`):
  the pointer-ray zoom of the afternoon moved eye and target together, so the orbit distance stayed (700 m after
  wheeling down to an eye 9.4 m over Mudchute). OrbitControls pans by the distance to the orbit target and turns about it:
  there a 40 px drag moved the ground under the pointer 604 px (0.305 m a pixel; grab would be 40 px) and the eye 2.04 m
  for each pixel of turn; a pinch did nothing to the distance (0.2 %) and the point between the fingers drifted 55 px.
  OrbitControls' damping (0.12 a frame: a lag of 0.13 s at 60 frames a second, 3.9 s at 2) went on 0.11 rad after a press.
- **After**, same places: turn 0.006 rad a pixel (OrbitControls 2 pi / height: 0.0079 at 800 px, 0.0074 at 844 px);
  pan by grab: the point under the pointer moves 40.8, 40.2, 39.7 and 37.8 px for a 40 px drag at eyes 10 m (placed),
  94 m (wheeled), 1500 m (placed) and 300 m (wheeled) (16 and 18 px where a building nearer than the ground was under the
  pointer: then the building is what is grabbed); eye movement per pixel of turn 0.057 m at 10 m (was 2.04); a wheel notch
  (dy 100) 9.5 % of the distance to the point under the pointer (2.2 m at 10 m, 7.6 to 17.9 m at 100 m, 248 m at 1500 m;
  OrbitControls 5 %), drift of that point 0 px; a pinch 100 -> 200 px takes 47 to 57 % of the distance (23 % with a building under the fingers) with 0.6 to 4.3 px
  drift; no motion after a press (0 rad). The orbit radius goes down to 10 m (the zoom is a homothety about the point
  under the pointer, eye and target both; the target moves on along the line of sight below 10 m).
- **Momentum, wall, pass**: nav.js's numbers unchanged (TAU 0.35 s, end 3.2 s, caps; W 1 m, zone max(6 m, 2 %), PUSH_MS
  600 with 3 moves, PUSH_PX 480, cool 900 ms, vibrate 15 ms, the ring). Differences: the ground of the wall is bilinear on
  the DTM (build.js `groundAt` and the WebGL page's are the nearest 20 m cell: steps of metres at cell edges); after the
  pass down the view turns up to -0.2 rad about the eye (nav.js stops the pitch where the eye reaches -1.5 m, often near
  level; the owner calls the pass "snap to go upside down"; at -0.5 the screen showed only sky through the cut); the guard interpolates `ty` with tilt and zoom (the zoom is a
  homothety and moves the target); with a finger down a push is one gesture however far apart the moves come.
- **Measured** (`docklands/test/nav-check.mjs`, WebGL 2 in software): a slow drag up stops at clearance 1.00 m, pitch
  0.0109; pushing on passes (gauge open, cut 9 m OD, clearance -1.50 m, pitch -0.200); a drag down from
  below passes back (gauge closed, cut off, clearance 1.50 m); six wheel notches in from a low eye: 3.77 m, no pass; a
  pinch 80 -> 200 px: orbit 400 -> 160 m, the point between the fingers 0.6 px off; a fast drag (mouse or touch) flings
  1.75 rad (the 5 rad/s cap x TAU) and a press or touch during a fling stops it dead; the touch pass at 390 x 844 the same.
  Drone (`nav-check.mjs`, both sizes): each of the six vehicles starts from its bar button, moves under autopilot (4 s:
  copter 39 to 42 m, plane 173, boat 15, tube 10, walk 5, under 25), the camera sits at the drone, the orbit is off,
  tube, walk and under cut the model (-11, 2, 9 m OD); the cross gives the orbit back.
  `photo-leave.mjs` (390 x 844, WebGL 2): field 70 deg, 45.8 deg after a drag, 15 wheel steps to 8.1 m from a tree, a
  drag up after `?view=rotherhithe` night: lowest eye 1.7 m (its limit is now 0.99 m: the wall is nav.js's 1 m; it was 1.5
  m for the old 1.6 m lift), no errors.
- **Faults met**: (1) OrbitControls.update's lift (the eye 1.6 m over the ground after any change) ate every push: the
  guard saw no move towards the wall. Updates from the navigation code (`NS.own`) skip the lift; other movers keep it.
  (2) The release velocity of the moves before a pass flung the eye 46 m under the street: a pass clears the samples and
  the rest of the gesture adds none. (3) In software Chromium delivers one pointermove a frame (0.5 to 5 s apart) and
  rAF does not fire while a frame renders: nav.js's 350 ms push window never filled and a 0.7 s wait saw no momentum; test
  with synthetic events in the page (`nav-feel.mjs`) or wait for the frames (4 s). (4) `pkill -f`/`pgrep -f` with a pattern
  that is also in your own command line kills your own shell (exit 144): kill by PID.
- **The drone and the round buttons** (superseded on 2026-10-10: both went into Menu > Go > Move; see "less clutter" below): the WebGL page has no round Drone button: Drone and Below ground are buttons in
  its Menu (views group; drone.js line ~649 puts Drone after `#digBtn` there) and the vehicle is a select in the drone bar.
  The port now has round buttons at the top left after Labels: `#digBtn` (Below ground: the gauge, `main.js syncDig`) and
  `#droneRound` (drone.js); under 480 px they go down the left edge at 132 and 184 px (the style select at the top right
  left no room); the bar `#drBar` has a row of six vehicle buttons, Auto and the cross, at 60 px from the top
  (the time wheels, `#locBtns` and the test note hide while the drone flies; before, the bar was at 132 px under the wheels
  and the only way in was Menu > Go > Move > Drone). Menu > Go keeps the Drone button.
- **Test state on 2026-10-09 23:40** (after a container restart): `nav-check.mjs` all pass on WebGL 2 (nav and drone) and
  WebGPU (drone); `photo-leave.mjs` passes; `load.mjs` passes on WebGL 2 (`view=cw&weather=0`, both sizes) and on WebGPU at
  1280 x 800; WebGPU at 390 x 844 was "not ready" in 180 s (the known slow full page in software). `menu-check.mjs` could
  not run: in this container every full-page frame took about 7 s in software and its first `page.click('#menu')` timed
  out at 30 s, on the changed page and on an unchanged copy alike (the same failure: not this change). Re-run it on a
  quiet container.
- **Only a real phone can confirm**: the feel at 60 to 120 frames a second; whether 0.006 rad a pixel is fine enough on
  an iPhone; the click (no `navigator.vibrate` on iOS: the ring only).

## Three.js port: less clutter, labels switch, label occlusion (2026-10-10)

Owner, 2026-10-10, iPhone, after the navigation release (6c0e0343): "Nav is good but too much clutter / Cam label ignores
depth / buildings in front / Drone and icon and day/night toggle belong in bamburger menu, and label toggle should hide
plane labels, cam labels. Also wind and other metadataand credits hidden when labels off". "Nav is good" is the owner's
confirmation of the navigation section above on a real phone. "Icon" was read as the Below ground button (`#digBtn`):
on a phone it was the unlabelled icon under the time wheels, beside Drone.

- **What moved.** On the map, top left, only Menu and Labels (`#labelsBtn`, layers/search.js, now at 62 px; `#hud` at
  114 px, under the wheels at 10 px on a phone). Night (`#nightBtn`, "☾ Night") is in Menu > Look; Drone (`#droneBtn`,
  drone.js, first in the row) and Below ground (`#digBtn`, labelled, with its icon) are in Menu > Go > Move. The round
  `#droneRound` is deleted; `#nightBtn` and `#digBtn` keep their ids, so main.js (`syncDig`, the night handler), styles.js
  (hides Night outside the Map style), xr.js (`nightBtn.click()`) and Time > Day or night work unchanged. Each shows its
  state with `aria-pressed` (Night: `NIGHT` set in `setClock`; Drone: `syncUi`/`stop`). Below ground and Drone close the
  menu on a screen under 900 px (the gauge and the vehicle bar must show); Night does not. Entry points that stay: `?night`,
  `n=1` in the share hash, `?drone=`, `#dr=`, `?view=under`, `?cut=`, the drone keys while it flies, Menu > Time > Day or night.
- **Labels switch.** `#showLabels` (Layers > City, now "Labels, notes and credits on the map") drives `body.noLabels`
  (main.js `syncLabelsUi`, also called each frame because styles.js sets the box with no change event). index.html:
  `body.noLabels #labels{visibility:hidden!important}` (every label of every layer lives in `#labels`: places, `.pnl`,
  `.lab.plane`, `.lab.ais`, `.lab.pier`, `.camLab`, `.ovLab`, `.lab.src`, `.rtEnd`; `visibility` with `!important`
  because styles.js and xr.js set `#labels.style.visibility` inline, and a hidden button takes no taps) and
  `display:none!important` for `#blNotes` (wind and water note, aircraft note and adsb.lol credit), `#credit`, `#attribI`,
  `#stat`, `#hud`. KML names on the canvas already followed the box. Not hidden: the drone bar and HUD, the route panel,
  toasts, `#testNote` (it warns of a `?layers=` link). The credits stay in Menu > About (`#credits`: the
  `<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>` link that
  `check-data-register.mjs` looks for, adsb.lol, Open Waters, Open-Meteo, TfL). Kept on the device (`localStorage`
  `d3.labels`); `?labels=0|1` wins. Before this, the box was not kept at all.
- **Occlusion** (`docklands/occlude.js`, `ctx.occluded(el, x, y, z)`, `ctx.occVersion()`; test hook
  `__docklands3.occ()`). Chosen over a depth readback (async, different on WebGPU and WebGL 2, a GPU stall on phones) and
  over three.js `Raycaster` on the tiles (no BVH: 16 to 17 ms a ray here, 1.1 M triangles in 80 tiles). A height grid of
  4 m cells over the model box (1875 x 1400 = 2,625,000 cells, Int16 decimetres, two arrays: 10.5 MB): the bilinear DTM at
  each centre, raised to the highest vertex of every roof-like triangle (|normal y| >= 0.25: 309,853 of the tiles'
  triangles) whose xz projection covers the centre (a triangle that covers no centre stamps its centroid's cell); the
  detailed models too (their matrixWorld). Built in 8 ms slices (`setTimeout`), again after each `rebuildBuildings`
  (skyline year, models, roofs). A ray marches from the anchor to the eye in 2 m steps and stops above the highest cell or
  6 m short of the eye; a cell 0.5 m or more above the ray hides the label; the solid cells the march starts in are the
  label's own structure and never hide it (area.js places sit 20 m up, inside their tower). Buildings hidden or
  see-through (`bmode`, Floors): ground only. The cut (`U.cut`) clips every cell. Results are cached per element and
  recomputed when the eye moves 0.5 m, the anchor 2 m, or the cut or building mode changes; at most 160 marches a frame
  (an answer older than 10 frames is recomputed anyway); `draw()` is asked while some wait. Applied to: place names
  (main.js), placenames.js, cameras (about-extra.js, anchor ground + 3 m), aircraft, ships, piers, overlay labels
  (overlay-kit.js). Not to the below-ground source labels (under.js: they are meant to be seen through the cut) or the
  route ends. placenames.js only re-places on a change of its key: the key now holds `ctx.occVersion()`.
- **Measured** (`docklands/test/labels-check.mjs`, WebGL 2 in software, 4-core container, 2026-10-10): one march 5.6 to
  10.8 µs (300 to 320 steps; 24 µs with a second headless test running); one exact three.js ray 15 to 17 ms (about 2,000
  times more); the grid: ground 0.66 to 1.27 s, roofs 0.38 to 1.08 s (3.4 s under the second test; in 8 ms slices, not
  one stall); the most march time in one frame 2.9 to 4.3 ms while the camera moved (1,680 to 1,743 marches in a run).
  Grid against the exact ray (own building = the footprint that holds the anchor): 77 of 80 and 80 of 83 labels agree in
  the test view; the 3 others are building names at the edge of a neighbouring tower (25 Bank
  Street, 25 and 1 Cabot Square): 4 m cells. Test runs 4 to 6: 22 of 22 checks pass, no page errors. Also on 2026-10-10 after the change: menu-check.mjs "all passed" (86 Menu map items at each size; it needed
  `page.setDefaultTimeout(180000)`: a Playwright click on `#wHide` timed out at 30 s while a software frame drew),
  nav-check.mjs --only nav 12 of 12 (run alone; the pinch drifted 6.8 px > 6 when a second test ran beside it), the drone
  part 22 of 22, load.mjs 4 of 4 with `weather=0` (Open-Meteo answered HTTP 429 without it). At 390 x 844 the full page
  shows 31 labels at view=cw with 27 of 56 tested labels hidden by occlusion. Not measured on a phone.
- **Faults met.** (1) Playwright's `page.click` waits for a free frame; with the full page each software frame takes
  seconds and a click on a menu tab timed out at 30 s: click by `element.click()` in one `evaluate`. (2) `ctx.newPage()`
  of a shared context ignores `viewport`: the "390 px" run was 1280 x 720; make a context per size. (3) At 390 px the
  corner credit line (its first 5 s) lay over the frame line `#stat`; index.html now hides `#stat` while
  `#credit:not(.off)` on a screen of 600 px or less. (4) A first version limited the own-structure skip to 40 m: tall
  place labels (One Canada Square, 25 Bank Street, anchored 20 m up inside the tower) were hidden from 400 m up. (5)
  `pkill -f labels-check` and `ps | grep [l]abels-check | xargs kill` killed the agent's own shell (exit 144) because the
  pattern was in its command line: list with `pgrep -af "node docklands/test"` first and kill by PID.
  (6) A trailing `// comment` put inside a one-line block (`if (...) { // ... placed.push(r); ... } } }`) swallowed the
  rest of the line; `node --check` passed (the braces still balanced further down) but placenames.js drew no names and
  its menu row was missing (menu-check: "Station, district and dock names: not found"). Put a comment on its own line
  or at the true end of a line, and look at the diff. (7) The labels switch on again: the place names come back only on
  the next frame (5 to 10 s in software with the full page); a fixed 4 s wait saw only the camera labels (they are never
  hidden one by one): wait for the frame.
- **Open.** A thin building (under 4 m) or a gap between towers narrower than a cell can be wrong; trees, cranes and
  the station models do not occlude; the grid is per page load, about 10 MB; a phone must confirm the feel.
- Deep links: the occlusion test view
  https://danbri.github.io/londat/docklands/#v=1&c=-35,-10,100,698,0.2569,0.4446 (the TfL camera "Limehouse Tnl Aspen
  Way" behind One Canada Square: no label; "ASPEN WAY - UPPER BANK STREET": label); labels off
  https://danbri.github.io/londat/docklands/?labels=0 .

## Three.js port: parks on the terrain (2026-10-10)

Owner, 2026-10-10, iPhone photo of Greenwich Park: "Greenwich has a grasslike plane in midair intersecting treetops :(".
- **Cause**: `build.js greensGeometry` drew each `A.greens` polygon flat at `groundAt(first vertex) + 0.4 m` (copied from
  the WebGL page, `cwplans/docklands/index.html` ~line 590, which still has the fault). The worst polygon (Greenwich Park,
  `?view=greenwich`) has 36.7 m of relief: the slab hung 32.1 m over its lowest ground and was 4.6 m under its highest.
- **Fix**: `surfaceAt(x, z)` (exported) is the height of the terrain mesh itself: the two triangles a 20 m cell,
  diagonal (i+1, j) to (i, j+1), from `T.dm` (no water sink). Each earcut triangle of a green is kept whole when the
  terrain under it is within 0.1 m of the plane through its corners (grid points inside, and every 2 m along its sides;
  checking only the side middles left points 0.9 m under the ground); else it is clipped (Sutherland-Hodgman) to each
  terrain triangle it covers, so every piece lies on one terrain plane. Vertices at `surfaceAt + 0.4`.
- **Measured** (`docklands/test/greens-check.mjs`): largest vertex error 0.00006 m; lift at 4 random points in every
  triangle 0.29 to 0.51 m; 341,203 vertices (390,013 when every triangle is clipped). `load.mjs` ok at both sizes on
  `view=greenwich`; `wildlife-check.mjs` passes: `layers/wildlife.js` now takes the green top per 10 m cell from
  `surfaceAt` + 0.45 (it used the slab height, so animals would have stood in the air).
- The WebGL page (`cwplans/docklands/index.html` `buildGreens`) got the same method the same day, with each piece shaded
  by its slope (its terrain uses the same diagonal); headless load at 390 and 1280 px: no page errors, 456,885 indices.
- Trees stand on `surfaceAt` too (port `layers/trees.js`; WebGL page: the normal, pixel-art and tree-box builders), not
  on `groundAt` (the nearest 20 m cell, steps of metres on slopes). `groundAt` stays for the other users.

## Night windows by use and hour (Three.js port, 2026-10-09)

Monuments by night (2026-11-24): facade style 8, masonry (the Tower of London, the Tower Bridge towers and its two low
parts w934056844 and w934056845; `cwplans/tools/build-material-overrides.mjs`), has no lit windows. It gets a floodlight
wash of its wall colour, brightest at the foot and half as bright at the top, and its roofs stay dark. The owner's phone
screenshots of 2026-11-24 02:47 had shown both monuments lit as offices, because the night program reads the building's
use and not its style. A change to the overrides tool needs a new `op.version`, or its Flow cache gives the old output
(`"new":0`).

Owner, 2026-10-09: "the binary division of night lighting into warm-white grids of tiny square windows (residential) vs cold
blue white light horizontal bar shaped windows… this feels artificial and weird. Investigate a more realistic set of simple
patterns we could use." `docklands/materials.js` `nightNew` (default) replaces `nightOld` (the 2026-10-04 rule, kept with
`?nightstyle=old`). The WebGL page is unchanged. No new vertex attribute: use from `gk.w` (night kind), facade type from the
Realistic style code in `col.a`, height from `gk`, the clock from two uniforms.

What the photos show (`cwplans/docklands/reference/night-2026-10-03/`, Saturday 3 Oct 2026, about 23:56 BST): residential
towers dominate; lit rooms are irregular, mostly warm (the phone's white balance makes 2700 K read as yellow-white), with
some neutral and cool LED rooms and a few blue TV rooms; dim amber rooms behind curtains; one block shows a 2-window column
of green-white stair or corridor lights on every floor (the core); some towers have one or more whole floors lit (amenity
floors); offices still have many floors lit at midnight on a Saturday, and close up their glass shows rows of ceiling
panels; low-rise riverside blocks show few, separate warm windows; street and riverside lamps dominate at the ground.
General knowledge used (not measured here): UK time-use surveys (evening peak 19 to 22 h, fewer lights after 23 h and in the
small hours), office occupancy (cleaners and late work to about 22 h; floors left lit all night), hotels lit early evening
with lit corridors and lobby, shops lit to closing and display lights after.

| pattern | when (use code, style, height) | grid and window | lit rule | colour |
|---|---|---|---|---|
| office | use 2, One Canada Square (5); no record: Realistic office, ribbon, curtain | 1.5 m x 4.0 m, floor-to-ceiling glass (Realistic: its own bay and storey) | whole floors with p = U.nP.y, in zones of 6 to 11 bays (82 % of the zones of a lit floor); a few zones on dark floors; dark plant floor every 14 to 23 floors over 100 m, dark top storey over 45 m; lit lobby | 3700 to 5200 K by building, a little by floor; brighter to the ceiling, LED panel rows close up; 12 % of bays with a blind (x 0.45); dark floors a faint cool glow |
| homes | use 1, Newfoundland (4); no record: house, flats, estate | 2.3 to 3.4 m x 3.05 m by building, window 45 to 80 % of the bay wide, 55 to 77 % high (Realistic: its own box); a pier of at least 12 % of the bay on each side | flats of 2 to 4 windows (the same split on every floor) lit with p = U.nP.x x patch noise (0.4 to 1.6); 68 % of the rooms of a lit flat; a few lone rooms | per flat t = u^2: about 58 % 2200 to 3000 K, 24 % to 4000 K, 18 % to 6500 K; 35 % curtains (x 0.6, cloth tint); TV rooms blue-white, flickering (U.nQ.y: 7 % from 19 to 01 h) |
| core | homes and hotels over 24 m (35 % of blocks; every hotel) | a column two bays wide every 40 to 64 m of wall | 88 % of the floors | fluorescent green-white or LED warm white, dim |
| whole storeys | towers over 60 m (about 1 floor in 40, while p > 0.15); the ground storey of a block over 20 m (65 %; every hotel) | the storey's windows | always | 2800 K |
| hotel | use 3 | 3.6 m x 3.15 m, one room a window | p = U.nP.z, rooms independent, 60 % curtains | warmer (t x 0.55) |
| low-rise | homes under 15 m | as homes | ground floor x U.nQ.x (1.3 at 17 to 22 h, 0.4 after midnight), upper floors x (1 + 0.4 x lateness) | as homes |
| shed, civic | no record: Realistic shed (6), civic (7) | style box | 3 % (security); p_office x 0.15 | as homes |
| shopfront | Realistic shopfront band | 2.6 m units | lit with p = 0.85 x U.nP.w + 0.05 by unit | 2700 to 4000 K, brighter |
| no record, no style | use 0, Map look | as homes | p x 0.75 | as homes |

The clock: `nightClock(t)` (materials.js) gives `U.nP` = lit share of home rooms, office floors, hotel rooms, shopfronts, and
`U.nQ` = ground-floor factor, TV share, lateness, weekend, from a 24-value table per use (linear between hours, London time).
Weekend days: offices x 0.75 (at least 0.15); Friday and Saturday nights: homes x 1.15 from 21 to 03 h; weekend mornings
homes x 0.6; Sunday evening shops x 0.6. A uniform `onFrameUpdate` reads `__docklands3.clock` once a minute of clock time, so
no other file changes; before the page hook exists the defaults are a weekday at 22:00. Values at Saturday 23:56: homes 0.20,
offices 0.17. Far away (a window under a pixel) each pattern shows its mean light, offices first along a floor, so lit floors
stay bands. All branch-free (`select`, `mix`, `step`): derivatives stay in uniform control flow (WGSL).

Measured (`node docklands/test/night-windows.mjs --base <server>`; WebGL 2 in SwiftShader, 1400 x 1050, `t=2026-10-03T23:56`,
`layers=registry,nightlights,water,trees` so that data overlays do not count as light; region: the skyline box, the same
fractions of photo and render; lit = sRGB luma > 0.32, red aviation lights out; colour temperature by McCamy from the lit
pixels that are not clipped):

| view | frame | lit % | spots per Mpx (median px) | CCT p10 / p50 / p90 K | under 3000 K / over 5000 K |
|---|---|---|---|---|---|
| rotherhithe | photo | 5.13 | 2547 (10) | 3379 / 4434 / 6207 | 0.04 / 0.31 |
| rotherhithe | old | 8.10 | 5843 (8) | 4284 / 5101 / 7815 | 0.02 / 0.55 |
| rotherhithe | new | 6.19 | 3401 (8) | 2939 / 4816 / 6094 | 0.10 / 0.45 |
| greenland | photo | 6.28 | 1779 (9) | 3048 / 4018 / 5181 | 0.09 / 0.14 |
| greenland | old | 3.42 | 2284 (7) | 4296 / 5294 / 7450 | 0.04 / 0.60 |
| greenland | new | 2.89 | 1570 (8) | 2920 / 5119 / 5964 | 0.10 / 0.55 |
| pier | photo | 7.90 | 3155 (6) | 3274 / 4306 / 7163 | 0.03 / 0.40 |
| pier | old | 8.30 | 2897 (19) | 4648 / 5324 / 7558 | 0.00 / 0.70 |
| pier | new | 6.01 | 1513 (23) | 3337 / 5069 / 6433 | 0.07 / 0.55 |

By the hour (rotherhithe, new): Wednesday 19:30 11.2 % lit (5786 spots per Mpx), Saturday 23:56 6.2 %, Thursday 03:00 4.0 %
(mostly cores and office floors, so cooler: p50 5469 K). Read the numbers with care: the photo's auto white balance and the
render's AgX tone mapping both pull bright pixels to neutral, so CCT compares appearance, not lamps; the greenland render
has fewer buildings in the box than the photo (view fit), and the pier photo has haze lit by the city. The new pattern has
fewer, larger-spaced spots, a spread of colour temperatures instead of two colours, and a cooler tail from cores and offices.
A first try with saturated 2200 K colours and darker curtains read as pink-brown blotches on low-rise blocks; one core column
of one bay every 9 to 16 bays read as dotted lines up every tower: both changed.

Open: One Canada Square is now an office (it was lit as homes before) and reads darker than in the photo at Saturday midnight;
the registry layer's `NIGHT_USE` (layers/registry.js) has no car park, school or warehouse code (they fall to offices or
"no record"); balconies are only a darker strip at the foot of a window on the Map look; the CCT and lit-share numbers have no
camera model; not yet seen on a phone GPU.

## Frame cost by cause (2026-11-24)

Owner, 2026-11-24: "Now deep dive on perf". Tool: `docklands/test/frame-profile.mjs` (renderer.info, triangles by
top-level group, ms a frame, JavaScript self time a frame by function and file through the CDP profiler, and `--ablate`:
each layer, shadows and pixel ratio off in turn with time, draw calls and triangles). SwiftShader rasterises on the CPU,
so its ms are not a phone's; the draw calls, triangles, programs, JavaScript time and relative costs carry over. For the
JavaScript a frame use a small canvas (`--size 120x260@1 --settle 30 --secs 15`); the first seconds after start include
the building rebuild and the label-occlusion grid (`occlude.js build`), which are start-up work. WebGPU does not run in
the cloud container (Chromium 1243: "Instance dropped in popErrorScope"); `--webgpu` is there for a machine where it does.

Measured at the default view (`view=cw`, noon, 390 x 844 @1, WebGL 2), before -> after:

| what | before | after |
|---|---|---|
| triangles a frame (main + mirror) | 2,247 k | 1,797 k |
| mirror pass | about 1,050 k | about 690 k |
| underground layer, cut-away off | 142 k | 62 k |
| buffer uploads (bufferSubData) a frame, small canvas | 1.9 ms | 1.5 ms |
| shadows on (`?shadows=1`, WebGPU default), still view animating: SwiftShader ms a frame | 2,439 | 2,193 |
| same, JavaScript a frame | 32 ms | 27 ms |

Changes:
- The mirror (`layers/water.js wrapHide`) does not draw the underground, the foreshore (flat at the water line: the mud
  covers its own image), the wind field, wildlife and debris (hidden for its render only).
- The underground layer (`layers/under.js`) builds the tunnel segments near the surface first and the deep ones after,
  and the basements after the rest; with the cut-away off and the eye above ground it draws only the first range
  (`G.userData.nearTris`, setDrawRange). The tap cards keep working: the item list stays in triangle order.
- The cascaded shadow maps (3 x 2048^2) are redrawn when the camera matrix or the sun moved, else every 3rd frame
  (`main.js shadowStep`, `?shadowstep=1` every frame); the cascade cameras follow the view camera, so a map is reused
  only while both are still.
- Instance buffers that change each frame upload only the used part (`docklands/upload.js uploadFirst`: wildlife's three
  32,768-slot buffers, about 1.5 MB a frame before; ships, moored boats).
- Fragment work that SwiftShader cannot show: the night light tails' 8 mirror samples only by night (a branch on the
  night uniform); the tree crowns' about 8 Perlin noises a pixel (also in the shadow pass) are fetches from a 32^3 noise
  texture (`docklands/noise3d.js`), here and in `globe/place-look.js` (render compared at the IMG_2587 camera in June:
  the same crowns, slightly fewer holes at the lower edge).
- Checked and left: the wind field already uploads one range a step; building rebuilds after start are already merged
  (2 at start). A pixel-ratio change with the page's resize leaves the counts as they were (a test that changed the
  ratio without the resize saw 350 draw calls; that was the test).

Open, by size: the buildings (1.1 M triangles, in the main pass, the mirror and the shadows); the foreshore (199 k in one
mesh) and the ring (174 k) in the main pass; 115 to 228 shader programs (compile stalls at start and on first use); the
trees still cost 16 to 19 % of a SwiftShader frame (their alpha-cut leaves); JavaScript about 12 ms a frame on the
container's CPU, mostly three.js's own work for about 140 draw calls.

### AIS placeholder dimensions (2026-11-24)

Some transponders report the AIS dimension fields at their maxima (to bow and stern 511 m each, to port and starboard 63 m
each): 512 x 64 m for tour speedboats, a tug and a river bus at Tower Bridge, drawn as 512 m ships (the owner's screenshot
of 11:28). `ships-data.js aisDims`, used by all four loaders: a length of 400 m or more or a beam of 60 m or more is not
given (the layer's typical size for the type); `dims_reported` keeps the values for the card. Check the live data with
`curl -s https://raw.githubusercontent.com/danbri/londat/live-cache/ships.json` and the vessels' `length` and `beam`.

### Low resolution on the iPhone (2026-11-24)

Owner, 2026-11-24 (iPhone, Painted style, screenshots with "memory is short, so light detail (tier 2 of 2)"): "Snappy but
sometimes" ... "Sometimes lowres". Two causes, both quality steps that went down easily and came back rarely:

- The memory governor (`governor.js`). Measured at a wide Painted view at iPhone size with the iPhone budget
  (`?mem=ios-phone`, 430 x 932 @3, Chromium): 610 to 740 MB counted against 640 MB (JS heap 290 to 410, GPU 255 to 267,
  canvas 61 at the page's ratio 2). Tier 2 set the pixel ratio to 1 (a quarter of the pixels) and freed at most 46 MB, so
  the view stayed over 78 % of the budget and the tier never came back. Now: tier 1 keeps the pixel ratio (coarser far
  tiles, fewer images); tier 2 lowers it to 1.5 at most; tier 2 needs 10 s over the budget (tier 1 5 s); one step back
  after 20 s under 88 % of the budget (was 15 s under 78 %).
- The Painted style's automatic tiers (`styles.js`, `?paint=auto`): a median frame over 25 ms stepped to lite (0.75
  samples a CSS px) or low (0.5), and the step back needs frames under 18 ms for 3 s, which a phone rarely gives; the still
  view then stayed coarse. Now a still view (redrawn at most every 100 ms) always uses the full tier's density (2 samples a
  CSS px) and the data-layer mask at full resolution; the tiers lower only the density while the camera moves.

## Water surface from the weather (2026-11-24)

Owner, 2026-11-24: "Reflection coherence depends on water surface which depends on weather - wind and rain and snow and
temperature" and "If v v cold ducks and swans walk on the ice etc". The surface uniforms in `water.js` (`SU`):

- `slope2` and `tail` (`layers/wind.js`, each frame): the ripples' mean square slope from the wind, 0.003 + 0.003 U
  (Cox and Munk 1954 give 0.003 + 0.00512 U for the open sea; lower here for sheltered docks and an airport wind). It
  sets the moon glitter's lobe and the length of the light tails by night (0.11 of the screen at 3.1 m/s, IMG_2587,
  scaling with the square root; 0.04 to 0.2).
- `rain` (`layers/weather.js`): 1 - exp(-mm/h / 1.5) from the hour's precipitation, not snow. Drop rings (a 0.7 m
  cell, a ring to 0.35 m in 1.1 s; shown where a pixel is under 8 cm), a broken (+0.012) and dimmer (-30 %) mirror,
  rougher water, a wider glitter lobe (+0.02), longer tails.
- `ice` and `iceSnow` (`layers/weather.js`, `iceOf`): a freezing index from the daily mean temperatures of the 14 days
  before the clock (Open-Meteo daily, forecast host to 85 days back, archive host before): + the degrees below 0 C a
  day, - 1.5 x the degrees above; ice from 12 to full at 25, in patches (value noise); still water only. Snowfall of
  0.5 cm or more on the ice lies until a day above 1 C. Check: 8 Dec 2010 index 15.9 (about 30 % ice), 23 Nov 2026 0.
- Waterbirds (`layers/wildlife.js`) on frozen still water stand 4 cm above the water level, use the walking pose, do not
  dive; the card says "standing and walking on the ice".
- Tests: `?rain=4`, `?ice=1`, `?icesnow=1` (these set the surface only; the falling rain comes from the measured
  weather). The menu's weather note names the ice and its index.

## Moon glitter at a distance (2026-11-24)

The moon glitter on the water (`materials.js`, `moonSpark`) uses 0.4 m glint cells on ripples of 1.2 and 3.1 m. Where
a cell is smaller than a pixel, both alias to white noise over the whole river: a render of the towerbridge view at
2026-11-24 02:47 showed this. A distance limit did not fix it, because the pixel size depends on the field of view and
the screen. The fix uses `fwidth` (cells per pixel): from 0.35 to 1.2 cells per pixel, the cells give way to their
mean (0.18), the normal to the flat water, and the lobe's mean square slope from 0.012 to 0.04. The peak is lowered by
the same ratio, so the light per area stays the same. Near the camera the mean square slope is 0.012 (Cox and Munk,
about 1.5 m/s of wind). Test: render `?view=towerbridge&t=2026-11-24T02:47`, then the same with `MOON_GLINT = 0` in
`sky3.js`, and compare the two.

## Water over the LiDAR ground (2026-10-08)

The LiDAR ground under the river and the docks is the survey's water surface (Thames median 2.8 m OD = the water level).
Drawn after the water at alpha 0.5, it painted over it on the 20 m grid: 26 to 66 % of the cells of the Thames, Lea and
Deptford Creek polygons, 7 % of Greenland Dock, 16 to 50 % of South Dock (owner, 2026-10-08: "blotchy and shallow").
Now `waterMask()` (index.html, was `tidalMask`) sinks the ground inside every water polygon, eroded by one cell, to the
water's level - 1.5 m, always (a set tide sinks the tidal part further, terrainSink), and the ground is drawn with
polygon offset (2, 8) by day as by night. Measured by eye on before and after renders (SwiftShader, 1600 x 900): the grey
patches on the Thames and in the docks are gone; the edge cells stay as a bank strip. Still open (the "shallow" part):
depth colour from the UKHO soundings and dock bed levels (Greenland Dock and South Dock have no bed level in under.js),
fresnel and sky reflection, moving ripples by day.

## Testing

Headless Chromium with SwiftShader (repo `CLAUDE.md`, "Development"), from a local server (fetch needs http):

    python3 -m http.server 8791 --bind 127.0.0.1      # from the repo root, in the background; stop it afterwards

```js
import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
await page.goto('http://127.0.0.1:8791/cwplans/docklands/index.html?view=rotherhithe');
await page.waitForFunction(() => window.__docklands?.AT && window.__docklands.NIGHT.built, null, { timeout: 240000 });
const png = await page.evaluate(() => { window.__docklands.renderNow(); return document.getElementById('c').toDataURL('image/png'); });
```

- **Load test before every push**: the page loads with no `pageerror` and no console error. The inline script can be
  syntax-checked alone: extract the one inline `<script>` block to a file and run `node --check` on it.
- **renderNow + toDataURL in one `evaluate`.** The canvas has no `preserveDrawingBuffer`, so read it in the same task
  as the render. `page.screenshot` re-renders and times out on heavy frames (a splat frame takes about 30 s).
- **`renderNow()` returns before SwiftShader has drawn**: measured 2 ms, then about 2.2 s in the next
  `readPixels`/`toDataURL` (1600 x 900, Rotherhithe view, 2026-10-04). Time a frame as renderNow plus a 1-pixel
  `readPixels`.
- **Two sizes x two pixel ratios x the photo views** for any visual change: 1600 x 900 at DPR 1 and 390 x 844 at
  DPR 3, from `?view=rotherhithe`, `greenland` and `pier`. The page draws at most 2 device px per CSS px, so 390 x 844 at
  DPR 3 is a 780 x 1688 canvas. The first night build passed one 800 x 600 low view by eye and failed on the owner's
  phone.
- **Compare numbers, not one look**: mean luma, the share of red pixels, counts of light points, and the counts in
  `__docklands.NIGHT.n` (tall, red, lamps, columns, reflections, signs). Measured 2026-10-04, Rotherhithe view:
  mean luma 0.100 and red pixels 0.077% at 1600 x 900 DPR 1; 0.073 and 0.064% at 390 x 844 DPR 3; `NIGHT.n` = 84 tall,
  587 red, 1,449 lamps, 160 columns, 1,769 reflections, 12 signs.
- Then look at the pictures as well, and say which renderer made them (SwiftShader WebGL here; fp16 faults do not show).
- **Mean luma is not always repeatable now.** On 881f5c98 (Line drawing added), three runs of `?view=greenland` with the
  same files gave 0.0925, 0.0925 and 0.211 (2026-10-07; cause not investigated; open). On a2781653 the same day, three
  fresh pages at 1600 x 900 DPR 1, each read 12 s after `__docklands.MVP` appeared (renderNow, toDataURL, Rec. 709
  luma of every pixel), gave 0.08836, 0.08835 and 0.08835: stable. The odd value may be a page read before it settled;
  wait the same time in every run. Run a photo view three times and compare the medians; report the spread, and do
  not call one odd value a regression or a pass.
- **Wait on a condition that can end.** A shell loop `while pgrep -f <script>; do sleep …; done` matched its own
  command line (the loop's text holds the script name) and never ended (2026-10-07). Wait on a PID (`wait $pid`,
  or `kill -0 $pid` in the loop), or run the wait as a background command that exits when its condition is met
  (a file that appears, a line in a log), with an upper time limit.

## Known limits (from the README and the code)

Window light is drawn, not known; the window grid is 1.8 m x 3.6 m everywhere in the Map look (the Realistic look has bays and storeys by style); red lights still outnumber the photos
(the model lights every 100 m roof); the LiDAR foreshore at Greenland Pier is one tide state; reflections are of point
lights and columns, not a mirror image of the facades; a level is a floor index, not a measured height; the splat order
is sorted for the still model, so strong music stretch shows small sorting errors. Not yet measured on a phone GPU.

## Three.js port: Painted style (2026-10-11)

Owner, 2026-10-11: "Can we nudge from low poly style towards a more realistic / impressionistically painterly
(pointillist, splat-like, impressionist, particle system art style that will adapt gracefully as 3DGS data becomes more
broadly available)." Reference: the owner's CC0 photo of Greenland Dock at 12:45 BST (deep blue sky, sunlit plane trees,
a dark-blue dock with sky reflections).

What it is: `?style=paint` (Look > Style and the selector at the top right: "Painted"), in `docklands/styles.js`
(`PT`, `paintOutput()`, `paintFrame()`). It is a screen-space pass over the normal scene pass (`styleHook.scenePass`),
so it paints the buildings, the species trees, the water mirror, the splat layer and the sky in the same way. Gaussian
splat data added later goes through the same pass with no change. The style changes no material and no camera.

- **Copy.** An `rtt()` at half resolution (RGBA16F): rgb is the scene colour (the bilinear fetch at the half-resolution
  texel centre gives the mean of 2 x 2 pixels); alpha is 100 / view depth (m). Store 1 / z, not z: the bilinear fetch
  then mixes the depths of a silhouette into a value that fails the depth gate on both sides.
- **Dabs.** A jittered grid of screen cells. Each pixel looks at the 3 x 3 cells round it. The cell size has three levels
  by the depth at the pixel: `size`, `size` x 1.34, `size` x 1.8 CSS px (x the device pixel ratio), from 40 m to 1,500 m
  (log scale); the sky takes the largest. The level boundary is dithered by value noise at 22 CSS px. Each cell has a hash
  (Hoskins hash44 of the cell and the level; four more values are made from it with one `fract`): centre jitter,
  priority, value jitter, warm-cool and green-magenta jitter, stroke turn, bristle phase. The dab is an elliptical Gaussian, exp(-sharp x e), axes `radius` x cell x sqrt(aspect)
  and `radius` x cell / sqrt(aspect). Its colour is the copy at the dab centre.
- **Direction.** The tangent of the luma gradient at the pixel (central differences over one cell), mixed with a near
  horizontal stroke (hashed +-20 degrees) where the relative gradient is small (sky, water, plain walls), then turned by
  a hashed +-`turn`/2.
- **Blend.** Order-independent: weight = depth gate x exp(8 x priority - sharp x e) (one `exp` a dab); colour = sum(w c) / sum(w). The dab
  with the highest priority is on top, with a soft edge. No sorting and no loop: the 9 dabs are unrolled in JavaScript.
- **Depth gate.** clamp((min(iz) / max(iz) - `gate`) x 5, 0, 1) between the pixel and the dab centre. A dab does not
  cross a step in depth of more than about 1.4 : 1, so the skyline does not smear into the sky.
- **Underpainting.** Where the nearest gated dab has a footprint under 0.03 (full paint at 0.2) (thin masts, small far buildings round which every dab centre
  falls on the sky): the mean of the 5 copy taps that are on the pixel's own surface (same gate).
- **Finish.** Saturation x `sat` (in linear light), a canvas weave and a 1 CSS px grain (x `grain`), then AgX and sRGB:
  the style keeps `outputColorTransform` on, as the map does (the other styles turn it off). No grey is mixed in.
- **Night.** The lit windows become dabs of light where a dab centre falls on them. With Look > Bloom on and `U.night`
  over 0.01 the output adds `bloom()` of the half-resolution copy (the map's settings 0.9, 0.45, 0.6). The Night button
  shows in this style.
- **Cost.** Per pixel: 9 fetches for the dabs, 5 for the gradient and the underpainting, 1 for the depth; once per frame
  the half-resolution copy (2 fetches a texel).

Tuning: `__docklandsStyles.paint` holds the uniforms (set `.value`, then `__docklands3.draw()`): `size` (6, near cell in CSS
px; also `?paint=<size>`, 1 to 40), `far2` (1.8, the far cell / near cell), `aspect` (2.5), `radius` (0.72), `jitter`
(0.85, centre jitter in cells), `vjit` (0.3), `hjit` (0.45), `bristle` (0.15), `turn` (0.5 rad), `sharp` (6, the edge of
a dab), `gate` (0.6), `sat` (1.22), `grain` (0.045). The long axis must stay under about 1.1 cells (radius x
sqrt(aspect)): a dab whose centre is two cells away is not in the 3 x 3 search, and a longer dab is cut off by a straight
edge. With radius 0.72 and aspect 2.5 it is 1.14 cells; the Gaussian is 0.002 there, so no cut shows. (Values of the
first round. The second round changed the pass and some values: see "Three.js port: Painted style, second round".)

Measured (headless, WebGL 2 in SwiftShader, 2026-10-11; `node docklands/test/paint-check.mjs`):
- Checks (`paint-check.mjs`: mean absolute RGB difference from the map at the same camera; mean standard deviation of
  luma in the 8 x 8 px blocks that are flat in the map, map then Painted): all pass, no page or console errors (only
  network failures: a 404 and timeouts that the map has too).
  `view=greenlanddock&t=2026-10-11T12:45` 1288 x 966 @2: difference 11.9 to 13.5, flat blocks 0.21 to 0.24 -> 2.99 to 3.04;
  390 x 844 @2: 5.9, 0.24 -> 2.97; 1000 x 640 @1 WebGPU (Dawn SwiftShader): 11.2, 0.44 -> 3.73;
  `view=cw` 1288 x 966 @2: 7.5, 0.44 -> 3.54; `view=rotherhithe` (night) 1288 x 966 @2: 12.9, 0.13 -> 3.57.
- Cost of the output pass alone (`--cost --bare`: the scene hidden, pipe.render() and a 1-pixel readPixels, median of 3
  rounds of 7 frames): 1000 x 640 @1 WebGL 2: map 18 to 21 ms, Painted 134 to 152 ms, so the paint pass is about
  115 to 130 ms, or 0.2 ms per 1,000 pixels in SwiftShader; 2576 x 1932 (1288 x 966 @2), night with bloom: map 122 ms,
  Painted 1,033 ms. WebGPU (Dawn SwiftShader) 1000 x 640: map 97 ms, Painted 235 ms. Folding the two `exp` and the
  two hashes of a dab into one each took 7 % off (144 -> 134 ms), so the texture fetches are probably most of the cost.
  SwiftShader runs on the CPU, so these numbers only compare the styles. Not measured on a phone.
- With the whole scene drawn the same method gave map 16 ms and Painted 18 ms at 1000 x 640, and 131 to 142 ms for
  both at 2576 x 1932: less than the bare pass alone. The 390 x 844, cw and rotherhithe checks ran before the `exp`
  fold; the last code ran the greenlanddock checks at 1000 x 640 on WebGL 2 and WebGPU. Those numbers are not consistent; do not use them (cause not
  found: the full-scene frame may not wait in readPixels in the same way).

Faults met and lessons:
- The first try (cell 5 px, radius 0.62, sharp 3, value jitter 0.16, hue jitter 0.1) read as a soft "oil paint" filter,
  not as dabs. Visible dabs need a sharper Gaussian (6) and stronger broken colour (0.3, 0.45).
- The first underpainting (5-tap mean) mixed the sky into the far buildings: a white haze round the skyline. The taps
  are now gated by depth like the dabs.
- Several style tests in parallel in this container make the frame times useless (one frame took 7 to 35 s at
  2576 x 1932 with the page drawing all the time). Time single frames with a 1-pixel `readPixels` (it waits for the GPU)
  and run the cost test alone.
- In the weather-loaded run the cirrus showed; in later runs of the same view the cloud deck had not loaded. Compare the
  map and the painted frame from the same page (paint-check.mjs does), not two page loads.

Open: the dabs are fixed to the screen, so when the view moves the colours slide under them (the "shower door" effect).
Strokes fixed to the world (dab centres from world positions, or from splat centres when 3DGS data is used) would remove
it. Not measured on a phone GPU. Labels and the HTML overlays are not painted.

## Three.js port: page API, WebMCP and non-visual access (2026-10-11)

OKR O3 (mission-critical, https://github.com/danbri/londat/issues/8). Owner, 2026-10-11: "We need to offer much more
universal access including growing towards nonvisual access including scripting accessibility for blind, llms, mcp,
webmcp." Reference for callers: https://github.com/danbri/londat/blob/main/docklands/README.md "Page API, WebMCP and
non-visual access" and https://danbri.github.io/londat/llms.txt (repository root `llms.txt`, published by Pages).

- **Files.** `docklands/describe.js` (pure: no DOM, no three.js; `makeIndex`, `describeView`, `featuresAt`,
  `findPlaces`, `viewGeo`, `parseTime`, `zonedToUtc`): the one source of every description, used by the page API, the
  text view and the MCP server, so all three say the same. `docklands/adapters/uk.js`: the locale (model frame from the
  data's own WGS84 fit `A.meta.geo`, inverse by Newton steps, 0.03 m; the datum ODN; `Europe/London`; the name of
  unnamed tidal water, "River Thames": area.js has no name for the Thames polygons). New locale facts go in an adapter,
  never in describe.js or api.js (OKRS.md architecture rules 1 and 3). `docklands/views.js`: the named views, moved out
  of main.js so the text view and Node read them without three.js. `docklands/api.js`: `window.docklands` (version
  1.0.0), WebMCP, the live region, the keys V and T, Menu > Views > Access, `?ll=` and `?place=`. `docklands/textview.js`:
  the text view. main.js changes: `import { VIEWS } from './views.js'`, the hook has `VIEWS`, `keys`, `LAYER_IDS`,
  `viewName`; `LAYERS[id].input` (the layer's checkbox, for `setLayer`); a renderer that cannot start fires
  `docklands-no3d` and waits forever (no page error); the last line imports api.js.
- **Interface rule.** WGS84 lon/lat in degrees, metres, degrees clockwise from TRUE north, ISO 8601. True heading: the
  bearing from the eye to a point 100 m along the horizontal view direction, both through the adapter (grid north is
  about 1.5 degrees off true north here; `goTo` converts a true heading back with the convergence at the point). Pitch:
  negative = looking down. A time without Z or an offset is the wall clock of the place (`zonedToUtc` with Intl, any
  time zone).
- **describeView.** The camera is read from `camera.matrixWorld` (model metres, so `?vz` does not distort it). In the
  frame (projection by the camera's own field and aspect, roll ignored) and within max(6 km, 25 x eye height, at most
  14 km): area.js places and under.js stations (anchor ground + 10 m), named water (one entry a name, up to 60 outline
  points each; the nearest point in the frame gives the distance), parks (places whose Wikidata class says park, garden,
  woodland ...), and the tallest model buildings (25 m or more, top in the frame; parts of one building once by name).
  Names: atlas record (registry), else OSM name or house name (building-keys.json), else an area.js place inside the
  footprint, else the address. In the page, places and building tops behind buildings are left out with the label
  occluder (`OCC.test` with one persistent key object per place or building; the march skips the building's own cells).
  In Node and in the text view without 3D there is no occlusion: say so (the MCP answer has a `note`).
- **featuresAt.** A 100 m bucket grid of building bounding boxes (built on the first call: about 150 ms in Node), then
  point-in-polygon with holes; the tallest part at the point wins. At the screen centre: the first building on the
  centre ray (three.js Raycaster) or the ground by a march on the bilinear DTM (`nav.groundB`), and `pickAt` for the
  building. Occupant names come from `../cwplans/registry/buildings.json` (2.7 MB, loaded on the first registry hit).
- **WebMCP.** Read the explainer before changing it (https://github.com/webmachinelearning/webmcp): on 2026-10-11 it is
  `document.modelContext.registerTool({ name, description, inputSchema, execute }, { signal })` (abort the signal to
  unregister); earlier drafts and the MCP-B polyfill have `navigator.modelContext` with `registerTool` or
  `provideContext({ tools })`. api.js tries all three, records what it did in `docklands.webmcp`, and never throws. The
  test installs a mock host with `page.addInitScript` before the page loads (`docklands/test/api-check.mjs` MOCK).
- **Live region.** `#a11yLive` (polite, atomic, visually hidden): cleared, then set 60 ms later, so the same text is
  spoken again. A 250 ms poll of `camState` and the clock minute; 1.5 s without change = settled (event
  `docklands-view-settled`); spoken only with the switch on (`?describe=1`, Menu > Views > Access, `localStorage`
  `d3.describe`). A page cannot detect a screen reader, so the switch is off by default.
- **Keys and focus.** `#menu` is now first in the body (Tab order: Menu, Labels, the map, the labels). The canvas has
  `tabindex=0`, `role=application` (keys pass through in a screen reader's browse mode) and a label with its keys. menu.js:
  tabs are a tablist with roving tabindex, arrow keys, Home, End, `aria-controls`, and each panel `aria-labelledby` its
  tab; the Menu button moves the focus to the selected tab (in a `setTimeout`, not `requestAnimationFrame`: in software
  rendering a frame takes seconds and rAF did not run before the test looked); closing puts the focus back on Menu
  (`focusin` tracks whether the focus was inside: a hidden element can lose the focus before the observer runs).
- **Text view.** Works with no renderer: area.js and astronomy-engine are classic scripts that load before any module,
  so textview.js describes the camera of the link (`?ll=`, the share hash, `?view=`, else Canary Wharf) with the sun
  from astronomy-engine. Links are `?ll=lat,lon,range` (+ `&text=1` without 3D); with the 3D page a link calls `goTo`
  and the text is redrawn. 500 to 600 place links (every named place by kind).
- **MCP server.** `tools/view-mcp/page-api.mjs`: Node tools from the data (`goto`, `describe_view`, `features_at`,
  `find_places`, `set_time`, `get_view`; links to https://danbri.github.io/londat/docklands/ with the share hash) and
  `page_call` (one headless page kept open per base and query; any tool of `docklands.tools` by name). Node's ICU writes
  "Sunday, 11 October" where Chromium writes "Sunday 11 October": do not compare the time strings across them.

**Measured (2026-10-11, WebGL 2 in SwiftShader, 4-core container).** `node docklands/test/api-check.mjs`: all 29 checks
pass (view=cw 26, view=greenlanddock 2 with describeView naming Greenland Dock, no WebGL 4 checks with
`--disable-webgl --disable-webgl2 --disable-3d-apis`: the text view opens in 1.1 s, 526 to 529 place links). The page API
is ready 29 to 63 s after load with `layers=placenames,registry,keys,search,ships,planes,under` (81.8 s for greenlanddock
while another test ran). describeView in Node: 164 ms the first time (index), the page about the same. At view=cw it
names One Canada Square (235 m, 1.4 km ahead), Landmark Pinnacle, Newfoundland, Hampton Tower, South Dock, the River
Thames, Millwall Inner Dock; featuresAt(-0.01952, 51.504938) gives One Canada Square, way/432777466, cwb-0413, 80
occupants. Keyboard: 3 arrow presses and 2 "+" moved the target 139.7 m and the range 800 -> 655 m; the live region spoke
after the move settled. `node tools/view-mcp/test-page-api.mjs`: all pass. axe-core 4.10.3 (`docklands/test/axe-check.mjs`,
drawer open on each of the six tabs, a few layers): BEFORE (HEAD c6cc8ab) 0 critical, 0 serious, 1 moderate (`region`,
43 nodes: the canvas, labels, HUD, card, credits outside landmarks); AFTER 0 critical, 0 serious, 1 moderate (`region`, 4
nodes made by other modules: `#wheels` carousel.js, `#styleSel` styles.js, `#blNotes`, `#testNote`). axe does not test
focus order, live regions or what a screen reader says: those need VoiceOver and TalkBack on a phone (KR3.3).

**Found, not fixed (not this change):** at page load `OCC.dirty()` runs before `const clampN` in main.js and the first
occlusion grid build fails with "Cannot access 'clampN' before initialization" (a console warning); the grid is built
again after the next `rebuildBuildings`, so occlusion works later. Move `clampN` (or the OCC creation) when main.js is
next changed.

**Open (against KR3.2 to KR3.4).** KR3.2: the text view works without WebGL; no 2D map yet. KR3.3: not yet tried with
VoiceOver or TalkBack; the 5 main tasks need a check by hand (find a place: search box and text view; hear what is
there: V, featuresAt card; change the time: the slider and wheels have labels but the wheels are canvas; layers: the
checkboxes; read a card: spoken with the switch); the time wheels (`#wheels`, canvas) need a text alternative and keys
beyond the arrow keys; labels and the tab order of the many label buttons; i18n of the descriptions (KR1.3). KR3.4:
WebMCP is untested in a real browser host (only the mock); the API has no events for selection or layer changes; the
MCP `page_call` loads the port in software (30 s to 2 min).

## No 3D: text view, 2D map and page API (KR3.2, 2026-10-21)

OKR KR3.2 ("a 2D map and a text view work without WebGL and WebGPU; same deep links") and KR3.3. Files:
`docklands/no3d.js` (the 2D map and the data-only page API), `docklands/textview.js` (the text view; it loads no3d.js),
small hooks in `docklands/main.js` and `docklands/index.html`. Test: `docklands/test/no3d-check.mjs` (11 checks + 5 at
390x844@2; also `api-check.mjs --only 3`).

- **The boot fault (found 2026-10-21).** Before, a browser with no renderer showed "Starting the 3D view..." for ever:
  main.js dispatched `docklands-no3d` when `renderer.init()` failed, but index.html loads textview.js after main.js, and
  the failure came before textview.js ran, so nobody heard the event (api-check part 3 failed for `?view=greenlanddock`;
  the `?text=1` case passed only because it opens the text view on a 1.5 s timer, and even then the `#boot` cover,
  z-index 50, hid it: a headless check of the DOM does not see a cover; take a screenshot). Now: main.js sets
  `globalThis.__docklandsNo3d = { error }` and then fires the event; textview.js checks the flag when it runs and listens
  for the event; `startNo3d()` hides `#boot` (`display: none`: the page CSS `#boot{display:flex}` beats `[hidden]`), opens
  the text view, then imports no3d.js.
- **Fast path.** index.html's area loader does not load main.js at all for `?no3d=1` or a browser with
  `!navigator.gpu && !window.WebGL2RenderingContext` (no constructor: the browser has no WebGL 2; test `navigator.gpu`,
  not `'gpu' in navigator`, so a stubbed getter counts). A browser that has the constructor but cannot make a context
  (blocklisted GPU, `--disable-webgl`) goes through main.js and its failure. The static `<link rel=modulepreload>` hints in
  the head still fetch three.js (2 requests, counted by the test, not failed): guard them if the no-3D path must be
  lighter on a slow link.
- **One state: the address.** Every move (goTo, a link in the text, the map's drag, keys or buttons, setTime) writes the
  3D page's share hash `#v=1&c=tx,tz,ty,dist,yaw,pitch[&f=h<hfov>][&vw=<view>][&t=<wall clock>]` with
  `history.replaceState` and removes `ll`, `view`, `place`, `t` from the query; textview.js `linkCamera()` reads the
  address again each time (it parsed `location.search` once at load before). So the link of any no-3D view opens the same
  view in 3D, and `?ll=`, `?view=`, `?place=` (no3d.js reads it) work as deep links in both. A named view keeps its photo
  lens (`f=h`); a map move or a point drops it.
- **Page API without 3D.** `window.docklands` with `no3d: true`, `mode: 'no3d'`, version 1.0.0 (api.js), `reason`, and
  goTo, getView, describeView, featuresAt (no lon/lat = the target point), findPlaces, setTime, listViews, listLayers
  (only `map2d`), setLayer('map2d'), shareLink, tools (8: no list_layers / set_layer), callTool, WebMCP registration,
  `timing`, `keys` (a promise: true once building-keys.json and the registry index atlas.json are in, about 4.7 MB after
  the first answer; then One Canada Square has its name, and findPlaces finds registry buildings). No globe: a point
  outside the model box is an error that says so. No occlusion and no live counts in the description.
- **The 2D map.** Canvas 2D, north up (model grid north, about 1.5° from true north), model metres to pixels by one
  `setTransform`; Path2D objects in model metres made once: water one Path2D per polygon (`evenodd` for its islands;
  all water in one path cancelled where polygons overlap), greens one path, roads by class (widths 2.2, 1.5, 0.9 px, the
  smallest class only when zoomed in), rail dashed; buildings (outer rings only) when the scale is over 0.12 px/m.
  **One Path2D of all 41,803 building outlines took 14 s to make in Chromium (the cost grows faster than the number of
  subpaths; 1,460 greens took 26 ms)**: buildings are cut into 500 m squares by centroid, each square's Path2D made when
  first in view; the first map at `?view=cw` is drawn 80 to 140 ms after no3d.js starts and the API is ready 0.7 to 1.1 s
  after the page opens (headless, local server). Names: districts, water, stations, parks, crossings, places, then
  buildings (zoomed in), no overlap, none cut by the edge, not over the credit line. The eye, the field of view of the
  text view's camera and the target cross are drawn. Drag, two-finger pinch, wheel, arrow keys, + and −, the buttons; a
  tap or Enter writes `featuresAt` text to a polite live region under the map; the time box and "Now" call setTime. The
  canvas has `role=img` with an `aria-label` (width across, the nearest place) and `aria-describedby` help.
- **Not yet.** No layers (ships, aircraft, live data) and no record card without 3D; the atlas page
  (https://danbri.github.io/londat/cwplans/atlas/) remains the fuller 2D map, without the same deep links.

## Three.js port: boats and moored barges (2026-10-11)

Owner, 2026-10-11: "Also the rendered boats, can we make them more realistic? And add generic barge outline shaped boats
where we know residential moorings are positioned?" Reference: the owner's CC0 photo of Greenland Dock
(`data/images/contrib/greenlanddock/`, `?view=greenlanddock&t=2026-10-11T12:45`): boats with masts at the far east end.
A first agent was stopped mid-way (branch `wip/agents-2026-10-11`); its models and the AIS part were kept, its runtime
placement was moved into a tool so that the rule is generic and its output is open data with a register entry.

Where the port draws vessels: AIS vessels `layers/ships.js` (one model per type, below); boats alongside piers
(simulated Clipper, ferry, tour boat) and berthed historic vessels `layers/piers.js`, `piers-models.js` (unchanged; its
`clipper()` (navy hulls, white superstructure) and `tourBoat()` are reused for AIS vessels); river buses of River >
"River buses and piers" (`rbus`, off by default): still beams and a plate; generic boats at known moorings:
`moored-boats.js`, drawn by `layers/river.js` part "Moorings and houseboats" (`rmoor`, on by default).

**Models** (`docklands/boats-models.js`). Local frame as piers-models.js (x starboard, y up from the waterline, z aft, bow
at -L/2). `BB extends GB` adds a lofted hull: stations with deck height `free(t)` (sheer: higher at the bow) and half-beam
`half(t)`; per station five points (deck edge x `flare`, boot top, waterline, bilge, keel); a raked stem and stern
(`rakeBow`, `rakeStern`, m); bands: topsides (painted or not), dark boot top, antifouling; the deck follows the sheer; stem
and transom are fans. `strip()` (bulwarks, rubbing strakes, fendering, coach lines), `windows()`, `band()`, `plate()`
(leeboards). Triangles: narrowboat 321, widebeam 321, Dutch barge 488 (520 with mast), converted Thames lighter 318,
floating home 126, sailing yacht 414, motor cruiser 378, Thames sailing barge 528, tug 586, launch or work boat 388, cargo
550, tanker 602, dredger 512, dumb barge 292, cruise ship 540, Clipper catamaran 708, passenger boat 642. Attributes:
position, normal, color, `gp` = (glow, paint) (WebGPU allows 8 vertex buffers). `boatMaterial(U)`: paint 1 takes the
instanced attribute `tint`, paint 2 `tint2`; windows glow by `U.night`; fragments above `U.cut` are discarded; vz works
through the camera (see "vz everywhere"). One InstancedMesh per model; the instance scale is beam / B0, length / L0 and a
milder height factor. Colours: seeded palettes (`PAINT`); liveries generic: no names, no logos.

**AIS vessels** (`layers/ships.js`). `aisModel(v)`: "S.B" or "SAILING BARGE" in the name: Thames sailing barge; ITU 52,
31, 32: tug; 33: dredger (under 30 m: launch); 40-49: catamaran when 20 m or more and beam/length 0.18 or more or
"CLIPPER" in the name, else launch; 60-69: 100 m or more cruise ship, "CLIPPER" or beam/length 0.3 or more (under 45 m)
catamaran, 15 m or more passenger boat, else launch; 70-79: cargo ship when 45 m or more and slender, else barge; 80-89:
tanker; 50-59 and 30: launch (police, PLA and pilot launches painted by their ITU service type); unknown: by size. Size
from AIS length and beam; none: `TYPICAL` per model. The small-craft rule is unchanged (`ships-data.js` drops ITU 36, 37
and class B non-commercial before drawing: counts only). The type plate shows only beyond 150 m (a marker far away).
Vessels bob; a vessel that holds the camera is hidden. `api.vessels` gives `model` and `W`; `api.describe()` a short
text (counts by model, the largest named vessels, the source, the private-craft count).

**Generic boats at known moorings.** NOT real vessels.
- Data: `cwplans/tools/build-moorings.mjs` (activity `build-moorings`) -> `cwplans/docklands/data/moorings.json`
  (register entry, OSM ODbL, extract `overpass-2026-10-11-moorings`). One Overpass request (maps.mail.ru mirror) for
  `mooring=*`, `houseboat=*`, `building=houseboat`, `seamark:type=mooring`, `leisure=marina` with geometry; the raw
  answer stays in `cwplans/data/raw/moorings/` (git-ignored: houseboat tags hold phone numbers and e-mails). The rule reads
  only tags, shapes and the water polygons of area.js, never place names, so it works for any box (`fetch --bbox`).
- Places: (1) houseboat outline: one boat on its minimum-area rectangle, type by beam, its model buildings hidden
  (`hide`, checked against build.js `MFP`); (2) pontoons of moorings (piers.json, OSM mooring not "no", a name with
  Moorings or Marina, or inside a marina or mooring area; passenger piers left out): both long sides of each pontoon,
  deck, walk; (3) mooring ways: along the water side(s); (4) marina or mooring areas with no pontoon: their quay edges;
  (5) mooring nodes: the nearest water edge within 30 m; (6) seamark buoys: one dumb barge (dolphins, chains and
  historic moorings skipped). Class (canal by water width under 30 m, residential, tidal residential, marina, mixed,
  tier) sets the mix and sizes (tool header and `meta.rules`). Fill: type by hash, empty berths, gaps, rafting two or
  three abreast on tidal residential moorings; kept only on water and clear of pontoons, piers, berthed vessels and other
  boats. FNV-1a seeds of OSM id, part, side, slot: the same place always shows the same boats.
- Data of 2026-10-11: 193 OSM elements, 346 boats at 149 places (houseboat 51, pontoon 280, quay 14, buoy 1; marina 216,
  canal 55, tidal 39, residential 25, mixed 10, tier 1; 145 yachts, 60 widebeams, 54 cruisers, 43 narrowboats, 26 + 4
  Dutch barges, 10 lighters, 2 floating homes, 1 sailing barge, 1 dumb barge); 51 model buildings hidden. Within 120 m:
  Hermitage Moorings 20 boats, Downings Roads 19, Greenland Dock east end 10 (yachts and cruisers: the photo's masts).
- Page (`moored-boats.js`): one InstancedMesh per type (10 draw calls); level: dock = the place's level, tidal =
  max(`WU.tideLevel`, ground + 0.3 m); bob 2.5 cm in docks, 5 cm tidal, plus wind; hidden: a boat that holds the camera,
  a boat under a live AIS vessel (checked each second), boats beyond 3 km (LOD: the drawn boats are packed to the front of
  each mesh and `mesh.count` set, so hidden boats cost nothing). Tap: a ray against each drawn boat's box; the card says
  "Generic boats at a known mooring, not real vessels", the type, size, class, OSM id and tags, the containing marina, the
  licence and data date; a houseboat card shows no name or address. `river.api.describe()` and `moored.describe()`: a
  short text for screen readers and LLMs. `river.api.state.moored`: counts, `drawn`, `drawnTris`.
- Cost (headless, WebGL 2 SwiftShader, `?layers=ships,river,water,piers&ais=snapshot&view=greenlanddock`): moored
  boats 132,525 triangles in all, 126,775 drawn (328 boats within 3 km); AIS 48 vessels; 19 boat draw calls in all.
  Full page (every default layer, same view, one plain render): 2,980,158 triangles and 37 draw calls in all, so the
  boats (about 152,000 with the AIS vessels) are about 5 % of a frame.
- Test: `node docklands/test/boats-check.mjs --base http://127.0.0.1:8203 --out <dir> [--full | --full-only]` (counts,
  card, describe, named places, screenshots: the photo view, Greenland Dock east end, South Dock marina, Hermitage,
  Downings Roads, Limehouse Basin, Blackwall Basin day and night, Limehouse Cut, the river and AIS close-ups,
  `?ships=test`). Passed 2026-10-11, no page errors (one 404: favicon; a warning "occlusion grid ReferenceError:
  clampN" comes from main.js on HEAD, not from this work).
- Open: the 20 m terrain still covers the water near dock walls (fault F54; the dock-edges work on branch
  `wip/agents-2026-10-11`), so boats near a wall sit partly under grey ground; real berth occupancy is not known (CRT and
  marina lists are not open data); boats do not swing with the tide on buoys; no LOD model below the full model; not
  measured on a phone GPU.

## Three.js port: dock edges follow the outlines (2026-10-11)

Owner, 2026-10-11 (live port, from above over Surrey Docks): "why does greenland dock not have straight sides?", and "The
dock border / data fixes sound difficult to generalise". Fault F54 in the curation skill. One generic rule for every
water outline on the terrain grid; no place-specific number in the code (only the tests name places).
- **Cause.** `build.js` `waterSink` sank the 20 m LiDAR grid only at grid points more than one cell inside a non-tidal
  water polygon ("the edge cells stay: the bank"). The ground at quay height (about 5.0 m OD at Greenland Dock; water
  3.3 m) covered the water for up to 20 m along each wall, and the visible edge was the saw-tooth of the 20 m triangles.
  From the quay (`?view=greenlanddock&t=2026-10-11T12:45`) the near water was a grey slab. The tidal water (every grid
  point inside sinks to the bed) had the same saw-tooth when the tide layer is off. With the tide layer on (the default),
  `layers/tide.js` replaces the squares at the tidal water with its 5 m foreshore lattice snapped to the edges.
- **Rule now** (`build.js`):
  - `terrainModel()` (computed once, memoised): the water polygon of each grid point (even-odd scanlines; overlaps in
    `multi`), the sunk heights (non-tidal: min(LiDAR, level - 1.5 m) at EVERY point inside, no erosion; tidal: the bed,
    as before), the outline edges by the 20 m squares they cross (`bySq`: Liang-Barsky against each square of the edge's
    box), and the land heights `LH`.
  - `LH` (the "no dip" rule, against LiDAR water-surface returns): the LiDAR, except at the corners of the squares an
    outline crosses: a corner in the water (its LiDAR is the water surface) and a land corner of a non-tidal water with
    LiDAR under level + 0.3 m take the HIGHEST LiDAR of the land points round it (3 x 3, else 5 x 5) that are at least
    level + 0.3 m, kept within level + 0.3 m to level + 3 m; with none, level + 0.5 m. Land corners of tidal water keep
    their LiDAR (a natural foreshore can be low). Stated defaults, not surveyed.
  - `terrainGeometry()`: the grid points stay the first nx x nz vertices (tide.js reads them by index; land points at
    `LH`, water points at the sunk height). In each square an outline crosses, each of its two triangles (diagonal
    (i+1, j) to (i, j+1), as before) is split along the line of every outline edge that passes through a piece (convex
    pieces only). Each final piece is wholly on one side; it is classed by the parity of the outline edges crossed on the
    straight way from its centre to the square corner farthest from the outline (a known side from the scanlines). Land
    pieces lie on the plane through the corners' `LH`; water pieces on the plane through that water's heights at the
    corners. Along each outline edge's part in a triangle, a vertical quay wall (two triangles, front face towards the
    lower side; the terrain material is one-sided) joins the two sides; skipped on the model box's sides and where both
    sides are the same class or within 2 cm. Shared vertices: an open-addressing hash on (x, z) in mm plus y.
  - Wall colour (`materials.js` `terrainMaterial`): wall vertices have `uv.y` = 2 at the top and 2 + depth at the foot;
    uv.y >= 1.5 gives dock wall stone (weathered granite and concrete) `#87827a`, turning to a dark green-grey `#525447`
    from 1.3 to 1.9 m below the top (the weed line at the water). A ground image is mixed out there. Pixel art and Line
    drawing replace the terrain material and draw the wall flat.
  - `terrainIndexWithout(G, drop)` (exported): the index without the squares where `drop(i, j)`; a cut square gives its
    pieces and walls (`G.userData.cut`: square index -> triangles). `layers/tide.js` calls it for its terrain index
    (before, it rebuilt the plain grid index and would have dropped the cut docks).
  - Machine interface: `G.userData.stats` = `__docklands3.STATS.terrain` (squares cut, pieces, wall faces, wall metres,
    vertices, triangles, model / cut / index-and-normals / total ms). Text: this section and F54.
- **Where the code still assumes one global grid** (OKR architecture rules: rules per tile): `terrainModel` reads the one
  `A.terrain` grid and all of `A.water`, and memoises one result; `bySq`, `LH`, `G.userData.cut` and `terrainIndexWithout`
  use square indexes of that grid. The rule itself is local (a square needs only the outline edges that cross it and
  the LiDAR 5 x 5 round its corners), so per tile: give `terrainModel` a tile (its grid, the water polygons clipped to the
  tile plus a 2-cell margin) and key the memo by tile; the walls and pieces on a tile border are cut by the same edges
  on both sides, so they meet.
- **Measured** (2026-10-11, the whole box, WebGL 2 in SwiftShader, container shared, load average 15 to 23): 4,905
  squares cut (2,328 docks only, 2,524 tidal only, 53 both), 23,530 pieces, 13,618 wall faces, 90.2 km of wall;
  210,000 -> 264,625 triangles (+26 %), 105,656 -> 191,091 vertices. `terrainGeometry` cold (a fresh module, as the
  page calls it once): 110 to 141 ms before (3 runs), 300 to 630 ms after (13 runs, median about 360 ms; model 33 to 140,
  cut 120 to 200, index and normals 50 to 110 ms; 1.2 s in one full-page run under load). Tried: not cutting the squares
  that only tidal outlines cross while the tide layer is on (its foreshore replaces them): 239,622 triangles, but no
  measurable time saved (cold code dominates), so dropped for simplicity. Not measured on a phone; if it is too slow
  there, a worker or a precomputed cut per tile are the next steps.
- **Consumers checked**: tide.js (index through `terrainIndexWithout`; its `land()` reads the grid heights, now `LH`
  at land points); greens (`greensGeometry` uses `surfaceAt`, now the plane through `LH`; greens-check.mjs: largest
  vertex error 0.00006 m, lift 0.30 to 0.50 m, 340,239 vertices, no page errors); trees and wildlife (`surfaceAt`);
  `groundAt`, the navigation ground (main.js `groundB`, bilinear LiDAR), drone.js, ring.js, kml.js and occlude.js read
  `T.dm` (the LiDAR: over a dock the water surface), unchanged: the eye and labels still stop at the water surface;
  riverbed (drawn only in the cut-away; unchanged); the water mirror (one plane at the mean level: the walls reflect,
  nothing else changes); piers and the EA flood `walls` layer (own geometry on the LiDAR; the quay walls are not those).
- **Test**: `node docklands/test/dock-edges-check.mjs [--base http://127.0.0.1:8202] [--layers water,walls] [--tide 0]`:
  vertical rays against the terrain mesh (and the foreshore with the tide layer on) 0.5 m each side of the outline every
  2 m, Greenland Dock (`A.water[65]`, 1,135 points) and 2 km of the Thames (the tidal polygon with the most vertices,
  949 points): the water side at the sunk height, the land side at `surfaceAt` and (docks) at least level + 0.2 m. With
  `?layers=water,walls` (no tide layer): 100 % on both. Full page (tide on): Greenland Dock 0.993 (the misses are the
  last metres at the entrance lock, where the tide layer's foreshore replaces the dock squares: see the open items); the
  Thames is the foreshore and is checked only as "ground, not under the water side"; points with no ground on the land
  side are counted apart as `foreshore_holes` (holes of the tide layer's lattice: the same points have no terrain and no
  foreshore with the code before this change, checked by serving the old build.js, materials.js and tide.js). Full page
  2026-10-11: Thames 0.924 of 894 points, 55 holes apart; the other misses are water-side gaps of the same lattice. Screenshots: the photo view at 1288 x 966 @2, and over Surrey Docks from 600 m
  and 160 m: straight sides, a stone wall face at the projecting quay.
- **Open**: (1) the photo view's eye (`main.js` `greenlanddock`, x -1679.2, z 1234.1) is 5.3 m inside the OSM outline
  of Greenland Dock (the west end wall crosses z 1234.1 at x -1684.5), so with the fix the frame's foot is water where
  the photo shows the quay and its bollards; the solve or the OSM outline is off by about 5 m or more (moving the eye
  7.3 m west, 2 m behind the outline, shows only a corner of quay at the bottom left: the west wall runs NNE-SSW in OSM,
  so the line of sight leaves it at once). Re-solve the view with the quay edge in the foot of the photo as a point. (2) `layers/tide.js` foreshore: holes (no ground, no
  foreshore) at some squares of the Thames edge, e.g. x -883 z 225, x -903 z 911, x -928 z 73 (also on the code before
  this change), and land heights over the dock water at the Greenland entrance lock. (3) Build time on phones. (4) The WebGL
  page (`cwplans/docklands/index.html`, `waterMask()` / terrainSink) keeps the old rule; to port: the same cut in its
  terrain builder (same diagonal; the cut squares need their own vertices and index ranges), the stone colour baked into
  the wall vertices, `LH` for its greens and trees, and its tide sink applied to the tidal pieces.

## Three.js port: wind in 3D (2026-10-11)

Owner, 2026-10-11: "making wind markers visible in a more cool way would be nice. Something subtle and evocative. Do we
have wind vectors that differ at different altitudes? Or could we automatically guess different wind direction for
street level somehow? Very approximately, so wind is more 3D?" Layer `docklands/layers/windfield.js`, Menu > Time
"Wind in 3D (streamlines)", `?windfield=0|1|lite|full`. On by default. The header of the file has every rule and number.

- **Wind by height (data).** `meteo.js` asks Open-Meteo once a day for all layers; the request now also has 80, 120 and
  180 m and the pressure levels 1000, 975, 950, 925, 900 and 850 hPa with their geopotential heights. An HTTP 400 (a
  variable the API does not know) asks again without them, so the wind and weather layers keep their data. Missing or
  null variables are left out level by level. Levels are used as a shape (speed ratio and turn from 10 m), applied to the
  10 m wind of `layers/wind.js` (METAR first), so a METAR at 10 m keeps its value.
- **The place asked for** (OKR architecture rule 1): `METEO_PLACE` in `meteo.js` is the model origin from the area
  file's geo fit (Newton inverse), rounded to 0.001 degrees: no latitude or longitude literal. `layers/wind.js` and
  `layers/weather.js` use the same `METEO_Q` for their archive hosts. (`about-extra.js` and `sky3.js` still hold
  literals or offsets: open.)
- **Stated fallback** (no profile: 429, timeout, `?weather=0`, `?windprofile=est`, days over 85 back or 15 ahead): speed
  x (z / 10 m)^0.3 (city power law, held above 500 m) and +15 degrees veer (clockwise) from 10 m to 500 m. Below 10 m
  the same power law in both cases. The note in the menu says which one is used.
- **Street level is a MODEL, not a measurement.** A 25 m grid made once (about 300 x 224 cells): building footprints at
  5 m (plan share lambda, mean height H, and a roof raster that keeps lines out of buildings); the street axis per cell
  from a structure tensor (doubled angles) of OSM road and footway lines (weight 4) and building edges (0.6 x
  min(1, h / 12 m)); coherence; canyon width 25 m x (1 - lambda); aspect H / W. The 10 m wind turns to the nearer axis
  direction by coherence^0.7 x smoothstep(0.25, 1.5, aspect) x 0.9 and slows by density (0.9 to 0.3) and by the angle to
  the axis. Water, cells with lambda < 0.04 or H < 4 m: the free wind. Blend to the profile from 0.6 H to 1.5 H. Over
  water the height is from the water level (`waterDepth().level`), not the sunk bed: before this fix the lines over the
  docks were under the water.
- **Drawing (TSL only).** 2,400 particles round the camera (a disc ahead of the eye, radius 2.5 x eye height + 150 m,
  250 to 2,000 m), advected on the CPU at 12 steps a second, trails of 18 steps in a ring buffer of quads, one draw call.
  Vertex stage: lines 1 to 2.2 CSS px with a 1 px soft edge, head grows and tail shrinks with the step fraction; pale
  blue (slow) to white (fast), alpha 0.55 by day; at night x 0.5 and a faint warm tint; `U.cut` discards; vz comes from
  the camera view matrix. Fades: near the eye (3 to 12 m), the region edge, the distance from the eye (0.7 to 1.5 R) and
  steep lines more than 15 m over the eye (from the ground they read as rain). A low eye (< 40 m) gets 75 % of the
  particles at 1.5 to 13.5 m (to 35 m in canyons) and 25 % in the roof band, none higher. Time runs 1.5 to 8 x faster
  from high up (stated in the note).
- **Tiers (OKR O3).** Indices are particle-major, so a tier is a draw range: lite = 40 % (`?windfield=lite`, a device with
  4 cores or fewer or 2 GB or less, or the layer's own CPU time over 2 ms a frame, median of 120 animated frames).
- **Text and machine interface.** `api.describe()` (also `STATS.windfield.describe` and a line in the menu, refreshed
  every 3 s, not aria-live): e.g. "Wind at street level about 3 m/s from the west-south-west, turning along the streets
  and slowed between the buildings; at 150 m, 8 m/s from 248 degrees. Street level is a model ...". JS API on
  `__docklands3.layers.windfield.api`: `describe`, `sample(x, y, z)`, `cell(x, z)`, `profile(heights)`, `setTier`,
  `warm`, `bench`, `stats`. No WebMCP tool yet.

Measured (headless WebGL 2 in SwiftShader, a container shared with other agents, 2026-10-11;
`node docklands/test/windfield-check.mjs [--shots | --shots-only --views a,b]`, Open-Meteo mocked by a Playwright route):
- North Colonnade (x -150, z -62; axis 98 degrees, coherence 0.72, lambda 0.75, H 46 m, aspect 5.8): wind 5 m/s from
  238.5 grid turns to 270 (39.6 -> 8 degrees off the axis), 1.37 m/s at 5 m against 4.06 m/s over Middle Dock; at
  150 m 8.5 m/s (profile). Estimate: 11.3 m/s at 150 m, 16.2 at 500 m (ratio 3.2: the power law is strong; it is only
  the fallback).
- Cost: one advection step of 2,400 particles 0.18 to 1.2 ms (median about 0.45 ms; lite 0.2 to 0.35 ms); the layer's CPU time
  a frame, median 0.9 to 1.0 ms (street) and 2.2 to 2.8 ms (300 m up, two runs; the adaptive tier would go to lite). 43,200 quads full, 17,280
  lite. The draw cost could not be measured here: frames read back took 5 to 7 s each under the shared load, with no
  clear difference on / off. Not measured on a phone.
- Screens: from the ground the lines are very subtle (thin, near eye level, mostly against the far shore and facades);
  from 300 m they read as a soft flow over the roofs; at night faint.

Open: the draw cost on a real low-end GPU; lines at street level are hard to see from eye height (could add a little
contrast on bright backgrounds); `describe()` is English only (no message catalogue yet); a WebMCP / MCP tool; the
street model is not validated against measurements (e.g. wind-tunnel or CFD studies of Canary Wharf).

## Three.js port: Painted style, second round (2026-10-11)

Owner, 2026-10-11 (iPhone screenshots of the live site): "The painterly look is promising but too lossy, and suffers dual
problems: close up we reveal underlying low poly models eg trees. At a distance it degrades to speckled noise. But with
work it could be kind of impressionistic and 'splat-ready'." Then: "Still too lossy but it does cover up some of the
artificiality eg tower bridge is textured as if a generic London block but the painty style obscures all that." From high
up the frame was a grey wash, and data overlays on the river were painted into big coloured dabs.

Causes found:
- **Confetti far away.** A dab took the colour of one copy texel at its centre. Far away one texel is a roof, a window or
  a tree, so neighbouring dabs got unrelated colours, and the hue jitter and the saturation lift then pushed grey towards
  colour. Fix: the copy has mipmaps and a dab samples the level of its own footprint (`lod = log2(cell x 0.5 x lp)`, lp
  0.4): the dab gets the mean colour of the area it covers. The hue jitter is scaled by the dab colour's chroma
  (`chroma()`, max-min over max), the value jitter is a third on grey, the saturation lift is applied only where the
  colour has chroma, and a chroma cap limits the dab to `cmul` (1.5) x the source pixel's chroma + `cadd` (0.1) (not where
  a near dab spills), so grey stays grey.
- **Grey wash and loss of form.** The dabs averaged the value pattern away. Fix: "value kept": the dab's luma is scaled
  towards the source luma at 1 CSS px by `keep` (0.7; half on near flat surfaces; ratio clamped 0.03 to 12). Light and
  shade, window rows and outlines stay; colour and texture are painterly. The ratio is taken against the unjittered dab
  colour, so the stroke texture stays. Trap: the copy is half resolution, so its texel is already 2 device px; the mip
  level of 1 CSS px is log2(dpr) - 1, not log2(dpr) (the first code took 2 CSS px and was soft at mid distance).
- **Night.** With keep 0.7 the low-passed warm colour of lit windows spread over the dark walls between them: at `view=cw`
  8 to 11 % of the grey blocks got strong colour (paint-check failed on it) and the windows became soft blobs. Now at night
  (`C.U.night`) keep is `keepN` (0.8), the source is the device pixel of the scene (not the mip), and the ratio may reach 50:
  windows stay points of light, walls stay dark, the style is lighter at night. (keepN 0.95 made the frame almost the map:
  difference 1.8 at rotherhithe.)
- **Low-poly near objects.** The depth gate kept every dab inside its own surface, so the polygon outline of a near crown
  stayed crisp, and the near cells were small. Fix: six levels (-1 to 4); near flat surfaces go up by `big` (3) levels
  (cells to about 19 CSS px), strong edges go down by `edgeK` (1.4) except near, busy areas by `busyK` (0.8). "Spill": a
  dab whose centre is nearer than the pixel and under 80 m away (full under 20 m) may cover it, so the strokes, not the
  polygons, make the outline of a near tree or wall. Value keep and edge fidelity are off where a dab spills.
- **Mid distance.** On strong edges a share `fid` (0.5, `?paintfid=0..1`) of the full-resolution scene is mixed in (not near):
  tower outlines, bridges, window rows and the river edge stay readable.
- **Data painted as scenery.** Fix: the data layers (`OVERLAY_LAYERS`: overlays, river, routes, kml, locate, keys,
  planes, walls (EA flood walls, orange), ships (AIS, plates coloured by type), piers, and the railway lines
  `C.meshes.rail`) are also put on THREE layer 8 (every 30th frame, as layers make objects late). A pass of layer 8 alone
  (full resolution: at half resolution thin lines broke up; no background, clear alpha 0) gives their alpha and depth.
  Where the alpha is over 0.15 and the overlay is not behind the main frame's depth (x 1.02 + 0.5 m), or wrote no depth
  (depth 1), the output is the full-resolution scene pixel (crisp), and the copy's alpha is negative there so no dab
  takes its colour. The first try compared colours (main frame against the overlay's own colour); translucent overlays
  failed it (only 435 pixels, diff 20.7 of 255). Reflections of the data layers in the water mirror are painted with the
  water (they are not in the overlay pass). `__docklandsStyles.paint.showMask = true` shows the mask.

Structure now: overlay pass (layer 8, full resolution) and copy (half resolution, mipmaps) -> dab pass (`PT.dab`, an rtt at `PT.scale`: 2 samples a CSS px at most, so
1 x at dpr 1 and 2, 2/3 at dpr 3; `?paint=lite`: 0.75 samples a CSS px) -> output at full resolution (dabs, edge fidelity,
canvas grain, overlays). The dab pass writes the edge strength in alpha. `setResolutionScale` on an auto-sized rtt
works at run time (r186 `RTTNode`). Machine interface: `__docklandsStyles.paint` (the uniforms), `.paintTier`,
`.setPaintTier('lite'|'full')`, `.describe()` (the text of the style note). Text: the Look > Style note says what the style
does (architecture rule 4 of OKRS.md).

Shimmer: not measured. The low-passed dab colour changes smoothly when the scene slides under a dab, so the flicker of the
point-sampled colour is gone; the colours still slide under the screen-fixed dabs. The earlier agent's grid anchor (grid
moved by yaw and pitch times the focal length) was set to 0 and is removed: in an orbit the target stays still on the
screen while the background moves, so a yaw anchor makes the target slide instead.

paint-check.mjs (2026-10-11, second round): per query the frames paint, map, map without the data layers, map again,
paint again. Pixels or blocks that changed between the two map frames or the two paint frames (cloud drift, aircraft) are
left out. A frame of the style's own mask (`showMask`) limits the overlay check to the pixels the style draws crisp; the
share of changed pixels under the mask is printed (`masked`). Fails on: page errors; no difference or no texture (first
round; at night difference over 1.5 and texture over max(0.25, 2 x map), as the frame is near black); confetti: grey blocks given colour (SPECK.chroma
6, SPECK.invented 0.8 %) or the chroma error of the 8 x 8 block means against the map after a least-squares scale k for
the saturation lift over 7 (SPECK.blockChroma); overlays not crisp. Calibration on the high view (`c=0,500,0,3500,0.3,1.3`,
390 x 844 @2): first-round pass (served with `--styles old-styles.js`): invented 1.38 %, block chroma error 9.8;
this pass: 0.0 % and 3.8. The chroma Laplacian over the frame (chromaHF) is printed but does not fail: the map's own fine
detail dominates it (old 0.68, new 0.58 of the map's).

Measured (headless, WebGL 2 in SwiftShader, 2026-10-11, 390 x 844 @2, `node docklands/test/paint-check.mjs`, one run of
all six queries; no page errors): greenlanddock diff 6.0, block chroma error 3.5, invented 0.09 %; high view diff 4.7,
3.5, 0 %, overlays 14,940 px with diff 0.01 (sharpness 34 of the map's 41); tree row 4.3, 4.0, 0 %; Tower Bridge 3.8,
3.2, 0 %, overlays 18,224 px, diff 0.11; `view=cw` (night) 4.7, 5.5, 0.02 %, texture 1.17 against the map's 0.39 (this
run printed FAIL under a first night rule of 4 x map; the rule is now 2 x map); `view=rotherhithe` (night) 2.0, 1.7,
0.03 %. Before the night fix `view=cw` gave 8 to 11 % invented and block error 11 to 13.

Cost (`--cost --bare`: the output passes alone, median of 3 rounds of 7 frames, the same container and hour):
- 390 x 844 @3 (1170 x 2532, an iPhone): map 29 ms, Painted 68 ms, `?paint=lite` 56 ms; the first-round Painted
  (`--styles` of the old styles.js) 240 ms. So the paint passes cost about 39 ms (lite 27 ms) against 206 ms before, mostly
  because the dab pass now runs at 2/3 (lite 1/4) of the device pixels at dpr 3.
- 1000 x 640 @1: map 18 ms, Painted 31 ms, lite 26 ms.
- Lite does not reduce the fixed cost: the full-resolution output pass, the copy and its mipmaps, the overlay pass (half
  resolution in lite). SwiftShader runs on the CPU: these numbers compare the styles; they are not a phone's frame rate.
  Not measured on a phone.

Open: shimmer not measured (screen-fixed dabs still slide); the night style is close to the map (keepN 0.8); a data
layer whose objects are scenery-like (piers, ships) is now drawn crisp, not painted, as the owner asked for data; the
constellation lines (layer sky-extra) are painted (not in OVERLAY_LAYERS); reflections of the data layers in the water
are painted; with weather the cloud deck moves between frames, so the checks use `weather=0`.
Screenshots of this round (not committed): the scratchpad `paint2/final/` of session 55dc707c.

## Three.js port: Painted style, snappier (2026-10-12)

Owner, 2026-10-12, on the iPhone: "Painted is a bit janky and not v striking visually. Acceptable for now." then "By janky
i meant the usual sense of laggy and jerky." then "Make it snappier". Code: `docklands/perf.js` (new), `styles.js` (paint
section), `main.js` (the loop), `api.js` (`perf()`), `index.html` (the switch); test `docklands/test/paint-check.mjs`.

What changed:
- **Frame times for every style** (`perf.js`, OKR KR3.1). main.js calls `PERF.raf()` each loop callback, `PERF.camera()`
  before drawing and `PERF.drawn()` after `pipe.render()`. A frame time is the interval between two drawn frames of
  consecutive callbacks (a skipped callback breaks the chain, so a page that draws on demand reports only its continuous
  runs; `samples` 0 then). GPU timer queries are not everywhere, so this is the requestAnimationFrame interval. Readout:
  `?fps=1` or Menu > About > Settings "Frame times on the map" (stored, `d3.fps`): top left under the time wheels
  (`#perfBox`; at the bottom left it was under the wind and aircraft notes), "41 ms 24 fps p95 63 ms / paint · full",
  refreshed twice a second; hidden with the labels off unless `?fps=1` is in the URL (`body.perfAsked`). Text: `#perfSr`
  (visually hidden, not a live region) and `docklands.perf().text`. Machine: `docklands.perf()`, `__docklands3.perf`
  (`stats({ since, moving })`, `frames()`, `lastMove`).
- **Motion from the camera, not from NS.** `PERF.camera()` compares `camera.matrixWorld` and `projectionMatrix` with the
  last drawn frame (1e-7 relative), so gestures, momentum, the wheel, fly-to, the drone, `setCam`, a resize and the near
  plane all count. `moving` = a change in the last `settleMs` (200 ms). With `wantSettle` (Painted) each change re-arms a
  timer that calls `draw()` at 220 ms: a page that draws on demand (`?animate=0`) gets one full-detail frame and stops.
- **Motion tier.** `PTIERS` (styles.js): full 2 / 0.75, lite 0.75 / 0.5, low 0.5 / 0.35 samples a CSS px, still / moving;
  the overlay mask at 1, 0.5, 0.5. Two dab rtts of the same graph: `PT.dab` (still density) and `PT.dabM` (moving
  density); only the one in use renders (`autoUpdate`), the output takes one by a uniform (`PT.mvU`). While moving the edge
  fidelity is off (`PT.fidOn`: the full-resolution scene fetch is skipped by a branch). The strokes are the same cells in
  device pixels at both densities, so the change at rest is a sharpening, not a pop (frames: still, moving, after, in the
  scratchpad `snappy/vis/` of session 55dc707c). Trap: the first try resized one rtt at each start and end of a move
  (`setResolutionScale`): the output kept sampling the old texture (black or stale dabs in the moving frame), and with
  `pipe.needsUpdate` to rebuild the bindings each change cost 45 to 60 ms in software. A tier change (rare) still does
  that, once.
- **Hold.** In Painted a still view is redrawn at most every `PT.hold` (100) ms (`perf.hold()`; a `draw()` request still
  draws at once). With "Draw every frame" on (the default) the page drew the full painted frame without pause; now the
  water and aircraft move at 10 frames a second in this style while still, and the GPU is free for the next gesture.
- **Auto tier** (`?paint=auto`, the default; `?paint=full|lite|low` fixes one; `setPaintTier('auto'|...)`). Every 0.5 s,
  from 10 or more frame times since the last change: median over 25 ms -> one step down; under 18 ms for 3 s -> one step
  up (60 Hz gives 16.7 ms, so 18 not 14); a step up that is slow again within 5 s blocks that tier for 15 s, then 30, 60,
  120 s. Steps in `__docklandsStyles.paint.log` and `docklands.perf().paint.steps`.
- **Cheaper passes.** The data-layer pass is skipped while no data layer object is visible (drawn once, cleared, then
  skipped; but the railway lines and several overlay layers are on by default, so it runs on the default page). In the
  output, the overlay depth and the main depth are fetched only where the overlay pass has alpha, and the scene pixel
  only where the edge fidelity uses it (`If` in a `Fn` is fine in the output node; not inside an rtt).

Measured (headless SwiftShader, WebGL 2, view=greenlanddock 12:45, `weather=0`; one frame of the page's loop
`__docklands3.frameNow()` plus a 1-pixel `readPixels`, median of 9; moving = `setCam` with a 0.003 rad turn before each
frame; the old code served with `frameNow` added; scratchpad `snappy/` of session 55dc707c):
- 390 x 844 @3 (the page caps dpr at 2: 780 x 1688, so on the owner's iPhone the full tier's dab pass runs at full
  resolution; the second round's note "2/3 at dpr 3" did not apply): before: map 30 still / 34 moving, Painted 75 / 73,
  lite 68 / 68 ms. After: map 38 / 38, full 76 / 72, lite 54 / 63, low 73 / 58, auto (went to low) 64 / 62 ms.
- 1280 x 800 @1: before: map 44 / 37, Painted 49 / 58, lite 73 / 54. After: map 29 / 30, full 49 / 48, lite 52 / 57, low
  45 / 43, auto (low) 52 / 50 ms.
- The noise between runs is 10 to 15 ms, so in software the motion tier and the tiers show little. Cause, measured with
  the output node swapped (`pipe.render()` alone, the scene hidden): each render pass has a fixed cost of about 12 ms in
  SwiftShader whatever its size (a 0.1-scale rtt cost as much as a full one), the dab pass at 1, 0.375 or 0.175 scale cost
  the same, and the mip chain of the copy cost nothing measurable. Painted has 3 passes more than the map (overlay mask,
  copy, dabs), so in software it stays about 25 to 40 ms over the map. A phone GPU pays per pixel instead: the moving dab
  pass has 14 % of the pixels of the still one at dpr 2 (full tier), 31 % at dpr 1. Not measured on a phone: ask the owner
  for `?style=paint&fps=1` numbers.
- Tried and dropped: the dabs computed inside the output pass where the dab pass is at full resolution (one pass less):
  500 to 690 ms a frame in SwiftShader against 40 to 72 ms for two passes (the big shader with branches).
- Headless trap: after the page yields to the event loop, the next frame with a `readPixels` took 9 to 14 s (every time,
  map too): the compositor's present in SwiftShader. requestAnimationFrame intervals in this container are therefore
  useless (3 to 12 s); time frames in one synchronous loop of `frameNow()` without yielding.

paint-check.mjs (2026-10-12): the look checks use `&paint=full`; a motion check on the first query (scene hidden while it
runs: `animate=0`, the camera turned every frame for 1.5 s, then fails unless the moving tier was drawn, a full-detail
frame came 150 to 700 ms after the last change (or 250 ms + 2 moving frame times in slow software) and at most 3 frames
followed in the next second); `--cost` now times map, paint, lite and auto, still and moving, through `frameNow()`.
Run of 2026-10-12 (390 x 844 @2, all six queries): all pass, no page errors. greenlanddock diff 6.9, block chroma error
5.5, invented 0 %, overlays 1,526 px diff 0.95; high view 5.2, 3.6, 0 %, overlays 15,036 px diff 0.04; tree row 4.2, 3.8,
0.03 %; Tower Bridge 4.0, 3.2, 0 %, overlays 18,698 px diff 0.19; view=cw 4.5, 2.9, 0 %; rotherhithe (night) 2.3, 1.8,
0.02 %. Motion: 6 of 7 frames in the moving tier, the full frame 663 ms after the last change (frames take about 300 ms
there), no frame after it. With `--cost` at 390 x 844 @3 (full scene): map 41 / 46, paint full 76 / 72, lite 74 / 75,
auto (low) 84 / 74 ms still / moving. `docklands/test/api-check.mjs`: all passed.

Open: no phone numbers yet; the stroke character ("not v striking") is unchanged; the shower-door slide of screen-fixed
dabs is unchanged; in software the per-pass cost dominates, so a real cut there needs fewer passes (e.g. the copy and the
mask in one multiple-render-target pass).

## Three.js port: globe and world skeleton (2026-10-13)

OKR O2 (mission-critical; KR2.1 first step, KR2.2, KR2.7; https://github.com/danbri/londat/issues/7). Owner, 2026-10-12:
"skeletal coverage of world geography including planet-shaped world; also skeleton of uk with more open data vector and
factoid content. Then leiden after we can fly around uk and world without getting totally lost." Earlier: "sphericalish
planet model cf google earth". Design: https://github.com/danbri/londat/blob/main/docs/planet-architecture.md .
Live: https://danbri.github.io/londat/docklands/?view=globe (the default page still opens on the Docklands).

- **Renderer path: our own quadtree, not 3d-tiles-renderer (step 1 of the design note, done on 2026-10-13).** Spike:
  3d-tiles-renderer 0.5.3 (Apache-2.0) core, `TilesRenderer` + `ReorientationPlugin`, a 4-tile 3D Tiles 1.1 set with glTF
  content in ENU frames, under three.js r186 `WebGPURenderer`: it loads and draws on both backends (WebGPU on Dawn's
  SwiftShader and WebGL 2), 4 of 4 tiles, no errors, 1 to 5 ms a frame after the first. One fault: its plugin bundle
  imports `WebGLRenderer` from 'three', which three.webgpu.js does not export (a module error at import); an import-map
  scope that maps 'three' to a shim (`export * from three.webgpu.js; export { WebGLRenderer } from three.module.js`, both
  share three.core.js) fixes it. Chosen anyway for the globe surface: our own patches, because (1) no terrain tiles exist
  yet (the tile writer is step 4) and one global texture is enough for a skeleton, (2) its terrain, fade and overlay
  plugins patch GLSL and do not run on WebGPU, (3) it keeps the whole set in one ECEF group (or one fixed reoriented
  origin), and the globe needs a floating origin. 3d-tiles-renderer stays the plan for content tiles (KR2.3): the spike
  shows the core works under r186 with the shim.
- **Files.** `docklands/globe/globe.js` (frames, camera, navigation, flights, hand-over, background, labels, readout, UI,
  API), `globe/terrain.js` (quadtree and TSL material), `globe/vectors.js` (lines), `globe/labels.js`, `globe/world.js`
  (pure: contract, decoding, lookups, search, describe; Node and `npm test` use it), `globe/skeleton-layers.js` (a
  skeleton-1 set such as the UK skeleton on the globe). main.js: `GLOBE` hooks in the loop (`tick`, `frame` in globe mode,
  `background` before `pipe.render()`), `NV.DMAX` raised to 40 km, the zoom-out hook in `zoomTarget` / `zoomAbout`, `tap`
  in globe mode, Share in globe mode; api.js: goTo, getView, describeView, findPlaces and featuresAt at globe scale,
  `?ll=lat,lon,alt&ht=heading,tilt`; search.js: world results after the model's (providers async, near the view).
- **Frames and precision.** The globe scene's world frame floats: origin = the eye (ECEF, doubles), axes = east, up,
  south at the eye. Every mesh (a terrain patch, a line chunk, the atmosphere) holds float32 offsets from its own centre C
  (ECEF) and gets `matrixWorld = R (C - O)` each frame, computed in JS doubles (`matrixAutoUpdate` and
  `matrixWorldAutoUpdate` false); the camera sits at (0, 0, 0) with a rotation only. So the GPU never sees 6,378 km
  numbers. Depth: `material.depthNode = viewZToLogarithmicDepth(positionView.z, cameraNear, cameraFar)` on every globe
  material (the renderer's own depth mode is unchanged, so the model's materials are untouched); near = 0.3 x the eye's
  height above the ground, far = the horizon distance + 3,000 km.
- **The model on the globe.** The model stays flat in its frame (curvature left out: up to 3.1 m at 6.3 km, as before).
  It is placed by the region (`geo/current.js` REGION: the ENU frame at the Docklands origin) and the adapter that has a
  `modelFrame` (geo/adapters/uk-os.js `modelFrame`, loaded by the module path in the region config, so globe.js names no
  country). Model camera <-> orbit: eye and target through `ENU.enuToEcef(MF.toEnu(p))`; the orbit made from them gives the
  same eye exactly (`orbitFrom`), and back the model target is the ground on the view ray (eye kept). Measured: the flight
  Home ends at `?view=cw` with eye and target 0.000 m off; the wheel hand-over in keeps the eye to under 0.05 m.
- **Modes and hand-over.** "model": the existing scene and navigation; above 3 km eye height the globe is drawn into a
  `RenderTarget` (half float) and set as `scene.backgroundNode = texture(rt.texture, screenUV)` (the sky dome, stars and
  moon disc hidden), so the world goes on past the model's ground and its 37 km haze ring. "globe": globe.js draws and
  moves the camera; `controls.enabled` is false (main.js navigation rests; `blocked()` tells the globe's own state from the
  drone's or a headset's). Globe -> model: orbit range under 36 km with the target over the model box (1 km margin) and no
  finger down; model -> globe: a zoom out past 40 km (`NV.DMAX`; main.js `zoomTarget`, `zoomAbout` call `GLOBE.wantOut()`)
  or the target 3 km outside the box. A flight crosses modes frame by frame (`applyOrbit`).
- **Surface.** Patches of a geodetic quadtree (2 roots of 180 degrees, then 4 children; 33 x 33 vertices plus skirts;
  positions on the ellipsoid in doubles, offsets in float32, an `up` and a `geo` (lon, lat) attribute). The vertex stage
  samples the terrain texture (`texture().level(0)`) and the geoid and moves the vertex along `up`: h = water ? 0 :
  height, + N. Split while the vertex spacing on screen is over 12 px, to level 8 at most (0.7 degree patches, vertices 2.4
  km apart; the data are 9.8 km a pixel); culled by the frustum and by the horizon (+0.06 rad for mountains). Colour:
  land by height and latitude (green, olive, brown, grey, snow; a dry band at 12 to 36 degrees: no land-cover data, a stated
  simplification), sea by depth, lakes; relief from four texture samples (x5, x1.75 under water); sun from Astronomy
  Engine (the subsolar point of the page clock: `Equator('Sun')` and `SiderealTime`); a glint on water; a blue rim by
  view angle. Atmosphere: a back-faced shell 100 km up, glow by how close the view ray passes the earth, lit by the sun.
- **Data** (`cwplans/tools/build-world-skeleton.mjs fetch|build`; register entries and the `build-world-skeleton`
  activity; `cwplans/docklands/data/world/`, 16 MB): terrain 4096 x 2048 PNG (3.5 MB: R height code, G land fraction, B
  lake fraction) from ETOPO 2022 60" box means (public domain, read by OPeNDAP in 20 bands, about 933 MB) and Natural Earth
  land and lakes; EGM96 1-degree geoid PNG (21 kB; NGA, public domain); Natural Earth 5.1.2 (public domain): coastline
  50m, countries 50m (names in 26 languages, label points, population, Wikidata), boundaries 50m, admin-1 10m (polygons
  and lines), rivers 50m, lakes 50m, marine areas 50m, populated places 10m (7,342), and `names-<lang>.json` per language
  (only the visitor's is loaded). Format wsk1: integers in 1/1000 degree, delta-coded per line or ring.
- **Layer contract** (world.js header; for the UK skeleton and later sets). A manifest (JSON) lists layers `{ id, label,
  kind: lines | polygons | points, url | data (GeoJSON or wsk1), style { color, opacity, minAlt, maxAlt }, labels { text,
  names, at, minZoom, maxZoom, rank, class }, gazetteer { kind, text, names, at, rank }, lookup (country | admin1 | sea |
  lake | any word), nearest }`; `globe.js MANIFESTS` lists them. In code: `globe.addLayer(spec with features)`,
  `addGazetteer(items)`, `addCellLayer({ id, label, kind, style, labels, levels: [[maxEyeAltM, level]], query(bbox,
  level) -> GeoJSON features })` (streamed by view cell of the same geodetic quadtree), `addSearchProvider(async (q, n,
  near))`, `addWhereProvider(async (lon, lat))`. `SKELETONS` lists skeleton-1 sets; `skeleton-layers.js` turns one into
  cell layers (levels 3 / 6 / 8 by eye height 800 km / 120 km), search near the view, cards, and the readout.
- **Not getting lost.** Search: the search box (top of the menu) and `findPlaces` / `goTo(name)`: the model first, then the
  world gazetteer (countries in all their languages and ISO codes, admin-1, seas, lakes, rivers, places by population;
  the region configs first: "León" finds Casco Histórico, León; "Leiden" finds Leiden centre), then the UK skeleton
  (`near` = the centre of the view: from Wales "Snowdon" is Yr Wyddfa). Flights: target on the great circle of the
  geodetic normals, range up and down in log space (peak about the distance), 1.2 to 5.5 s, none with reduced motion.
  Readout `#whereAmI` (bottom centre, hidden with the labels): lat, lon, eye height, region and country (the UK
  skeleton's district, county, country inside the UK), nearest place. Buttons in globe mode (right, under the wheels):
  Home (the flight to `?view=cw`), North (shows the heading; north up and straight down), World. Menu > Go > Globe: World,
  Home, North up. Menu > Layers > World (globe): one switch a layer and "Place names on the globe". Labels: Natural Earth
  zoom ranges against the view's web-map zoom, horizon, declutter by box, at most 70. Names in the browser's language
  (`navigator.languages` -> one of the 26; `?lang=`), else the data's default name; the local name as the title.
- **Measured (2026-10-13, headless, software).** globe-check all passed on WebGL 2 and WebGPU (SwiftShader), 1280 x 800 @1 and 390 x 844 @2. Triangles and
  patches (draw calls) at orbit, 1,000 km, 100 km, 10 km: 1280 x 800: 113k (38; 101), 131k (45; 190), 55k (15; 157),
  31k (6; 148); 390 x 844: 47k (12; 75), 65k (19; 164), 39k (9; 151), 26k (4; 146). CPU time to submit a frame 1.5 to 5
  ms; frame interval in software 0.4 to 0.8 s on WebGL 2 and 0.5 to 1.5 s on WebGPU (SwiftShader, not a phone). World data
  load 1.0 to 1.3 s. Flight orbit -> Canary Wharf ends at `?view=cw` with eye and target 0.000 m off; wheel hand-over in
  at 30.3 km range with the eye 0 m off; wheel out hands over after 9 (1280) or 17 (390) notches. Search and fly:
  Sarajevo, León, Leiden (the region configs), Tokyo (Natural Earth); "Snowdon" from Wales finds Yr Wyddfa (UK
  skeleton).
  Test: `node docklands/test/globe-check.mjs [--webgpu] [--sizes ...] [--full]` (server on the worktree root, port 8211;
  screenshots in `docklands/test/out/globe/`).
- **Faults met.** (1) `layerList()` spread `{ key, ...L }`: a manifest field called `key` overwrote it ("no layer a3"):
  the field is now `idProp`. (2) The names tables were keyed by the index before features without geometry were dropped
  ("North Sea" became the Barents Sea in German): keyed after the drop now (test in world.test.mjs). (3) A slerp of ECEF
  positions gives geocentric latitude: the zoom to the pointer moved the target 0.19 degree south at London each step; the
  slerp is on the ellipsoid normals now. (4) A pick before the next frame used the last frame's camera: `pick` brings the
  camera up to date first. (5) Level 11 at a tilted 22 km view drew 539 patches and 1.4 M triangles: level 8 and 12 px.
  (6) The test's default-page step waited for the world data, which load only on the first need.
- **Open.** Terrain is 9.8 km a pixel: a tile pyramid (or quantized-mesh through 3d-tiles-renderer) for detail under 100
  km; no land cover (deserts and forests by latitude and height only); lines are one device pixel (WebGPU has no wide
  lines); globe labels are not occluded by mountains; no momentum on the globe; the MCP server's Node tools
  (`tools/view-mcp/page-api.mjs`) do not use world.js yet; the world data and the UK skeleton draw the coast twice (Natural
  Earth 50m and ONS) inside the UK; a real phone must confirm the gestures and the cost; Leiden (KR1.2) comes next.

### Globe controls (2026-10-13)

The owner, 2026-10-13: "the controls are very jumpy and counter intuitive, please verify that their logic is correct
including scaling and direction". Test: `node docklands/test/globe-controls.mjs` (synthetic pointer and wheel events sent
with no frame between them, as a phone sends 2 to 4 touch moves a frame). Before the fix it gave these faults:
- Drag overshoot: `dragTo` cast its ray from the camera of the last drawn frame. Each move between frames counted the
  earlier moves again, so the map ran ahead of the finger. 40 moves in one frame put the grabbed point off the screen.
  Fix: `anchor(P, x, y)` brings the camera up to date (`syncCam`) before each ray, and repeats 4 times. A change of target
  longitude is a turn about the polar axis, so longitude is exact after one step. Error now 0.0 px.
- Wheel and pinch did not stay on the pointer: zoom-in moved the target by a slerp of (1 - f), and zoom-out did not
  move it. Error was 7 to 11 px in and 125 to 132 px out a burst of 5 notches. The pinch error was 205 px. Fix: pick the
  point, change the range, then `anchor`. Error now 0.0 px in and out, with tilt 0 and 45.
- Twist was reversed: `heading += da`. A twist of 23 degrees clockwise turned the view 23 degrees the wrong way. The map
  must turn with the fingers, as in the model (`s.yaw += da`, and heading = -yaw). Fix: `heading -= da`.
- The turn drag was reversed against the model. The model's turn drag (one finger, or the left button) is
  `yaw -= dx * 0.006`, so heading += dx. The globe's turn drag (right button or Shift) was `heading -= dx * 0.005`. Fix:
  `heading += dx * 0.006`, and tilt at the same 0.006 rad a pixel.
- A drag that began in the model died at the hand-over (the globe did not know the pointer). Fix: the globe takes over
  a pressed pointer that it does not know.
- Wheel: one event is limited to 250 px (x 1.45). A trackpad flick can send 1,000 px.

Open: the two modes use different one-finger gestures. The model turns and tilts with one finger, and moves with a
right or Shift drag or with two fingers. The globe moves with one finger (Google Earth) and turns with a right or Shift
drag. The owner must choose one rule. Fling momentum on the globe: since 2026-10-13 (`release`, `stepFling`); test (4b) in
globe-controls.mjs (a 120 px fling at 2,000 km glides 6.6 degrees on, then stops).

## Three.js port: places as 3D Tiles (2026-10-18)

OKR KR1.2 (places outside the UK by the same pipeline) with KR2.3 (one tile format: 3D Tiles 1.1 + glTF). Owner's order
(2026-10-18, through the coordinator): León first, then Sarajevo; Leiden waits. Tool
`cwplans/tools/build-place-tiles.mjs --region <id>`; reader `docklands/globe/places.js`; data
`cwplans/docklands/data/places/<id>/`; test `docklands/test/place-check.mjs`. Live (after the merge):
https://danbri.github.io/londat/docklands/?ll=42.59732,-5.56654,1500&ht=0,55 (León).

- **Region config, not constants.** A region config gets a `place` block (`size_m`, `level`, `dem`: the adapter whose
  `dem` block gives terrain, `heights`: adapters with a `buildingHeights` block, `names` / `alt_names`: OSM name keys,
  `label`, `search`). The DEM and national-height blocks hold the service URL, CRS (a proj4 string) and credit. The tool
  has generic handlers only: OSM API 0.6 `map.json`, WCS 2.0 GetCoverage, Copernicus GLO-30 COG windows, INSPIRE BU
  building parts. `tools/check-locale.mjs` counts nothing new.
- **Fetch.** Overpass was down on 2026-10-18 (overpass-api.de reset the TLS connection; kumi and private.coffee
  answered 500; maps.mail.ru 504). The OSM API `/api/0.6/map.json` answered at once; it refuses more than 50,000 nodes
  with 400, so the tool cuts the box in four on 400 (León: 4 requests, 1 s apart, 69,869 elements). IGN MDT05 through the
  IDEE WCS (`Elevacion4258_5`, ETRS89 degrees, so no projection) is Int16: 1 m steps. The Catastro ATOM zip of the
  municipality (5 MB; 78 MB of building-part GML) is parsed by regex per `gml:featureMember` and reprojected by proj4;
  zip and parts stay in `cwplans/data/raw/places/<id>/` (git-ignored: licence, transformed data only).
- **Dataflow.** Three operations in `log.json` (activity id = sha256 of op, version, input hashes, params):
  `place-select-osm`, `place-heights`, `place-tiles`; intermediates in the raw `work/` folder, named by hash in the log.
  A re-run with the same inputs prints "in the log" and writes nothing. A building outline that holds parts is not drawn, so its parts take its name, address and Wikidata id and name it as `parent` (place-select-osm version 2: before, Sarajevo's Vijećnica, drawn as 16 parts, had no name in the text interface).
- **Heights** (fault class F55, counted not patched): OSM `height` > `building:levels` x 3 m > national floors x 3 m
  (area-weighted median of the national parts whose centroid is in the OSM outline) > 9 m (3 m for garage, shed, kiosk
  ...). León: 105 / 1,452 / 2,454 / 177 / 25; levels and Catastro differ by 2 or more floors for 61. Outlines that hold
  `building:part`s are not drawn (Simple 3D Buildings). Since 2026-10-20 (place-heights v2): a raster step before the
  default (GHSL, below) and sloped roofs.
- **Tiles.** Cells of the geodetic quadtree at level 15 (180/2^15 degrees: 610 m north-south, 450 m east-west at 42.6 N)
  whose centre is inside the square (León: 5 x 3 = 15 tiles, about 2.25 x 1.83 km). Each glb is in the ENU frame of its
  cell centre at the DEM height + EGM96 geoid (the globe's own geoid grid, `data/world/geoid-egm96-1deg.png`), glTF y-up
  (`[e, u, -n]`), so the tile `transform` is `enuFrame().matrix()`. Ground: 33 x 33 heightfield, normals, 300 m skirts on
  the place's outer edges, a 512 px JPEG texture drawn with @napi-rs/canvas from OSM water, green, squares, streets
  (cased), rail and footprints (the canvas clips each feature to the cell). Buildings: walls from the lowest DEM point of
  the outline (minus 0.5 m) to the mean ground + height, earcut roofs, COLOR_0 (OSM `building:colour` / `roof:colour` or
  defaults), `_FEATURE_ID_0` = row of `features.json` (EXT_mesh_features), no NORMAL (glTF clients compute flat normals;
  saved 25 %). The official `3d-tiles-validator` (which runs the glTF validator on each tile): 0 errors, 0 warnings (15
  infos: EXT_mesh_features not checked by it). Sizes León: tiles 5.21 MB, features.json 0.59 MB, 122,333 triangles,
  4,044 buildings. First try with PNG textures, normals and every cell touching the square: 25 tiles, 11.3 MB.
- **Reader (places.js), not 3d-tiles-renderer.** GLTFLoader per tile, our TSL materials (vertex colour or the texture, sun
  `U.sun`, `normalFlat` for buildings, logarithmic `depthNode` like every globe material). Each tile's `matrixWorld` =
  R_frame x (ENU->ECEF rotation x y-up->z-up) with translation R_frame (C - O), computed in doubles each frame
  (`G.onFrame` in `drawGlobe`). Load within 30 km of the place centre, free (dispose) beyond 45 km. Hooks in globe.js are
  small: `G.onFrame`, `G.detailAt` (no 60 km floor over a place: 300 m), `G.placesReady` awaited by `G.goTo`,
  `G.placesDescribe` in `describe`, `G.placeTap` in `tap`, `G.U`.
- **Meeting the coarse world.** The world terrain is ETOPO box means at 9.8 km, drawn with vertices 2.4 km apart, so it
  is metres to hundreds of metres off a city's real ground (León centre: see place-check's "ground at the centre" line).
  Three fixes: (1) `terrain.js` takes `U.hole` (lon w, s, e, n): fragments of the world terrain inside it are discarded
  (opacity 0 + alphaTest); (2) the globe's ground sampler (`G.sampler().h`) answers from the place's 33 x 33 DEM grid inside
  a loaded place (the eye guard, picks, orbit target and readout sit on the real ground; the original is kept as `h0`);
  (3) a curtain: a wall round the area from the lower to the higher of the two grounds (+4 m), so no sky shows through the
  gap. Without (3) a blue line (the scene background seen under the higher world terrain) ran along the far edge.
  (4) **The terrain ring** (place-tiles version 3): features.json holds a 97 x 97 grid of an 8 km square round the place
  (`place.ring_m`; DEM adapter `ringCoverage`, León MDT25, Sarajevo the same GLO-30 COG); places.js draws it as a mesh
  coloured like the globe's land (same height ramp and light), its fragments inside the place's area discarded, its outer
  40 % blended (smoothstep) into the world terrain's height (`S.h0`); the hole and the curtain move to the ring's edge
  (curtain top +25 m there). Sarajevo before: the city in a 247 m pit; after: the valley, the Miljacka and Trebević's
  slopes go on past the tiles. Remaining: a thin strip of sky near the horizon beyond the ring's far edge.
- **Text and machine interface.** Search provider: the place's own words (`place.search`, kind place), named buildings and
  addresses, named points, streets, squares, water. "Plaza Mayor" -> the place; `goTo("Plaza Mayor")` from orbit ends 1.2 km
  above it. Where provider (featuresAt, readout): the place label, the building at the point (OSM id, name, height and its
  source), the nearest named building, local time in the place's zone (`Intl` with the region `timeZone` and `locale`).
  `describeView` adds `places: [{ buildings_in_view, nearest_named, tallest_named, local_time }]` and one sentence.
  `getView` on the globe adds `place_time`. A tap on a building opens its card (OSM link, height and source, credit).
- **Sarajevo** (2026-10-18, second place, same tool and module): `--region sarajevo`, DEM adapter `world-base` with a
  `dem` block of kind `copernicus-glo30` (the 1 x 1 degree COG on the AWS open data registry, read by range requests with
  geotiff.js `fromUrl` through the proxy: one window of 114 x 75 pixels; a surface model, EGM2008). One OSM request (57,298
  elements). Names: `names` Latin keys, `alt_names: ['name:sr', 'name:sr-Cyrl']`: the second name is kept beside the first
  when it differs (12 buildings, 296 of 333 streets, 31 points), shown as "Bijela tabija (Бијела табија)" in search, cards
  and descriptions; the place's own words include "Вијећница". Vijećnica is an outline with 16 parts (20 to 29 m from OSM
  `height`); before place-select-osm version 2 the parts had no name. 15 tiles, 7,424 buildings, 5.50 MB + 0.93 MB.
  Heights: 95 % at the 9 m default (no national source yet; the owner's waiver, issue #9, allows FGU / RGURS data);
  since 2026-10-20 the GHSL cell estimate instead (below).
  The world terrain (ETOPO box mean) is 805 m at Vijećnica, the real ground 558 m: the place sat in a 247 m pit walled by
  the curtain; the fix is the terrain ring ("Meeting the coarse world", item 4).
- **Measured** (headless, SwiftShader, WebGL 2): León deep link at 390 x 844 @2: tiles loaded 21 s after page load,
  177,652 triangles in the frame (122,333 of the place), 187 draw calls; 1280 x 800 @1: 238,302 triangles, 211 calls.
- **Provenance layout, GHSL heights and roofs (2026-10-20).** Owner: "Data - is fine for now, bring it in with subdirs
  and readmes and provenance clear." Each place folder: `tileset.json`, `tiles/`, `features.json`, `sources/` (small
  committed extracts that are operation inputs, open licence only: the GHSL crop), `provenance/log.json` (moved from the
  place root; the tool moves an old one on its first run) and a generated `README.md`; `places/README.md` lists them.
  `build-place-tiles.mjs readme --region <id>` (also at the end of each build) writes every README from log.json and the
  data register (sources need `publisher` and `licence_url` there): files with SHA-256, each source (licence, exact
  credit, request, SHA-256 as fetched and as stored, committed or not), each operation, derivation, height and roof
  counts, review status. Never edit a README by hand. Fetch records now hold `as_fetched` (the SHA-256 of each answer:
  OSM map.json, the WCS GeoTIFF, the zips); a COG read by range requests has no single file, so its window is recorded.
  - **Sarajevo heights, national data not reached.** katastar.ba (FGU) lists WMS / WFS / WCS (5 m DEM, cadastral
    buildings "Zgrada" for Stari Grad and Centar) behind a log-in, and its terms ask for a written request and a fee;
    geoportal.fgu.com.ba and gispp.zavodzpr-sa.ba refused the connection through the proxy. GlobalBuildingAtlas (per
    building heights, Europe too) is CC BY-NC 4.0 and its mediaTUM page is behind a bot wall: not used. Google Open
    Buildings 2.5D does not cover Europe; Microsoft and Overture buildings are ODbL: ask first. Used: GHSL
    GHS-BUILT-H R2023A ANBH (CC BY 4.0, JRC; adapter `docklands/geo/adapters/world-ghsl.js`, kind `ghsl-raster`): an OSM
    building with no height, levels or national floors takes the 3 arc-second cell value under its centroid (min 3 m).
    The 4326 tiles are 10 x 10 degrees on a grid offset by 9.5 pixels (west -180.0079167, north 89.0995833), R and C from
    1; the tile zip (43 to 72 MB) stays raw, the 41 x 28 crop (6 kB) is committed. Sarajevo: default 9 m 7,096 -> 0;
    GHSL 7,096 (3 to 18.2 m, median 10.4, 102 values). It is a cell AVERAGE (towers too low, sheds too high): F55 stays
    open; national LiDAR or cadastre floors would replace it in the adapter list. León: the last 177 defaults take GHSL.
  - **Roofs.** OSM `roof:shape` is rare (Sarajevo 141 of 7,500 outlines, León 59 of 4,211), so a region `roof_rule`
    (shape, pitch, kinds, `min_rect` = area / oriented-box area, `max_area_m2`, `max_wall_m`) gives the old towns pitched
    roofs, counted apart as "rule" (features.json `roof`: "hipped (rule)"). Geometry: the minimum-area oriented box (hull
    edges), the roof as the minimum of planes in its frame (gabled 2, hipped 4 with equal pitch, pyramidal 4, skillion 1),
    the outline refined where the LOWEST plane changes (only there: refining at every plane crossing doubled the tiles),
    walls up to the roof surface (so gable ends close), each plane clipped to where it is lowest (Sutherland-Hodgman with
    half-planes, then earcut), domes as six rings scaled to the box centre. Sources whose height is the top (OSM
    `height`, GHSL) keep it and lose the roof from the walls; levels, national floors and defaults get the roof on top.
    Outlines with holes stay flat. Sizes: walls share one bottom and one top vertex per outline point (no normals are
    stored, flat normals in the reader): 9.3 -> 6.25 MB for León before the refinement fix, 4.62 MB after; drop degenerate
    triangles (the validator lists them as infos). Counts: Sarajevo OSM gabled 38, hipped 4, pyramidal 24, skillion 44,
    dome 27, rule hipped 6,817, flat 478; León OSM gabled 19, hipped 2, pyramidal 5, skillion 14, rule hipped 2,635, flat
    1,538 (irregular 1,234: the perimeter blocks). Validator 0 errors, 0 warnings, 45 infos (EXT_mesh_features only).
    Sizes: León 4.62 + 0.69 MB, Sarajevo 5.79 + 1.09 MB.
- **Overture and Microsoft footprints (2026-10-20, place-heights v3).** Owner: "Use ms/overture" (ODbL, share-alike,
  registered next to OSM). Order: OSM height > OSM levels > national floors > Overture height > Overture num_floors x 3 m
  > Microsoft height > small kinds 3 m > GHSL > default. Adapters in `docklands/geo/adapters/world-buildings.js`.
  - Overture: DuckDB (Python package; env `CWPLANS_DUCKDB_PYTHON`) via `cwplans/tools/fetch-overture-buildings.py`. The
    `s3://` glob answered 403 through the agent proxy; list the bucket with the XML listing (`?list-type=2&prefix=`) and
    give DuckDB the HTTPS URLs. A bbox filter reads 512 footers and 1 or 2 files' row groups (about 2 minutes).
  - Each Overture record has `sources`: one entry per property (`/properties/height`, ...) plus the base entry
    (property ""). Take the value's source from its own entry, else the base. Values from OpenStreetMap are dropped (our
    OSM extract comes first). Licence per value: only ODbL / CDLA-Permissive / CC BY / CC0. León has 1,009 num_floors
    from "Instituto Geográfico Nacional (España)" with an EMPTY licence field: not used, not committed (ask the owner).
  - Microsoft: `dataset-links.csv`, the zoom-9 quadkey(s) of the area corners, gzip GeoJSON lines, height -1 = none.
    Bosnia and Herzegovina quadkey 120233030: 164,318 footprints, none with a height; León 031333200: 18,919 of 57,779.
  - Match: the centroid of one outline inside the other, smaller area >= 0.5 of the larger, best ratio wins. Commit only
    the crop of usable records in `sources/` (León 125 kB + 382 kB; Sarajevo two empty crops kept as evidence).
  - Result: León 7 buildings from Overture (Microsoft heights through Overture), 6 from Microsoft, 2 small kinds now
    measured; GHSL 177 -> 166. Sarajevo: no change (no non-OSM heights exist in either source there); GHSL stays.
- **Open.** Roofs of L-shaped and irregular outlines (a straight skeleton); roof:direction for skillions; one ground texture resolution (1.2 m a pixel); beyond the extent (about 100 x 90 km) the world is the coarse
  terrain; no national building heights for Sarajevo yet (FGU needs a log-in and a request; owner's waiver, issue #9); since 2026-10-20 the city and the surroundings by level of detail (next section;
  no implicit tiling yet); the page clock and the time wheels stay on the Docklands zone (the place's time is given in
  text only); 3d-tiles-renderer can read these sets but is not used.

## Three.js port: places, city and surroundings by level of detail (2026-10-20)

Owner, 2026-10-20, after seeing León and Sarajevo: "Both sarajevo and leon we now show very dense but accurate
building/landscape for a rectangular core of central city."; "They both need geographic features and at least basic
roads for surrounding land and substantially more city."; "Both feel sluggish and janky, we need to work on scaling."
Tool `cwplans/tools/build-place-tiles.mjs` with the new library `cwplans/tools/place-lod.mjs`; reader
`docklands/globe/places.js` (rewritten); tests `docklands/test/place-check.mjs` (far view added), `place-perf.mjs` (new),
`cwplans/tools/test/place-lod.test.mjs`. Views: core https://danbri.github.io/londat/docklands/?ll=42.59732,-5.56654,1500&ht=0,55 ,
city https://danbri.github.io/londat/docklands/?ll=42.59732,-5.56654,8000&ht=0,50 , surroundings
https://danbri.github.io/londat/docklands/?ll=42.59732,-5.56654,30000&ht=0,45 (Sarajevo: ll=43.85917,18.43335).

- **Three tiers, one tree.** Region config `place.city.bbox` (León 8 x 8 km with San Andrés del Rabanedo; Sarajevo the
  valley from Ilidža to Baščaršija, 14 x 6.7 km) and `place.surround` (`size_m` 70 km, `top_level` 10, `refine`
  [[30000, 11], [16000, 12], [9000, 13]], `land_cover`, `outer` adapters in `docklands/geo/adapters/world-surround.js`).
  The tile set is a quadtree of whole level-10 cells over the surround square (the extent is about 100 x 90 km because
  whole cells are used), REPLACE refinement: a cell is refined (all four children, never fewer) to 11, 12 or 13 by its
  distance from the origin, to 14 when it meets the city box, to 15 when it meets the core. The core leaves are the old
  level-15 tiles unchanged (place-tiles, full detail); the other level-15 siblings are outer tiles. `geometricError` of
  a refined cell = max(2 x its terrain vertex spacing, 40 m at level 12 over the city (no blocks there), 12 m from level
  13 in the city); leaves 0. Each tile has its ENU frame as a `transform` RELATIVE TO ITS PARENT (3D Tiles transforms
  compose down the tree; region volumes do not); the reader multiplies them back in doubles.
- **Outer tile content.** Terrain grid 16 (level 10), 20, 24, 28, 32 cells; heights box-filtered from the surroundings
  DEM; its outer 8 km eased to a 10 km box mean so the edge meets the globe's ETOPO box means with a small step (the
  curtain hides the rest); NORMALS FROM THE DEM (central differences one grid step apart), not computed per tile: per-
  tile `computeVertexNormals` with skirts showed every tile edge as a light line at 30 km. The grid is one triangle
  strip (mode 5, rows joined by two repeated indices; 35 % of the list's indices), the skirts a list primitive sharing
  the same accessors; the reader joins them into one index list (one draw call). KHR_mesh_quantization: int16
  positions with ONE UNIFORM node scale (a per-axis scale would bend the normals in any glTF viewer), int8 normals,
  uint16 texture coordinates. Texture 256 px JPEG q70: ESA WorldCover classes (overview 1, about 20 m, box-averaged),
  water polygons, rivers and canals (streams from level 12), roads by class (motorway to secondary everywhere,
  tertiary from 11, streets from 13; minimum widths in pixels so a motorway still shows at 76 m a pixel), rail, the
  city footprints. City blocks from level 13: at 13 only big or tall buildings (>= 600 m2 or >= 18 m) as oriented
  boxes; from 14 every building of >= 40 m2: an oriented box when it fills >= 85 % of the box or is under 300 m2
  (most houses), else the outline simplified at 2.5 m; flat tops; base at the lowest ground minus 1 m. Boxes are
  EXT_mesh_gpu_instancing instances of one unit box (40 bytes each instead of 124 for merged geometry: Sarajevo's city
  12.4 -> 8.3 MB); the reader makes an InstancedMesh (one draw call).
- **Sources outside the core.** Overpass was down again (overpass-api.de reset, kumi and private.coffee timed out,
  mail.ru 504) and Geofabrik reset the connection; openstreetmap.fr has no Bosnia. So OSM comes through Overture
  (release 2026-09-23.1) by DuckDB: `cwplans/tools/fetch-overture-theme.py <release> <theme> <type> <bbox> <out>
  <columns> [<where>]` (any theme; each column written with to_json). Queries in the adapter: roads (motorway to
  tertiary) and rail over the extent, streets and buildings over the city box, water, localities, peaks. Only records
  whose base source is OpenStreetMap give geometry (`surround.geometry_sources`, default ['OpenStreetMap']); building
  records of other datasets give heights only and are counted: León city 11,201 OSM drawn, IGN España 10,858 and
  Microsoft 1,909 not drawn (OSM has about half of León's city buildings); Sarajevo 48,736 OSM drawn, Microsoft 8,945
  not drawn. Adding them is one config line, but needs the owner (CLAUDE.md allows Microsoft / Overture for heights).
  Terrain: León IGN MDT25 by WCS, but the service answers 400 for about 1 x 1 degree, so the tool asks in parts of at
  most 0.5 degree (6 requests, 1 s apart) and pastes them into one grid; Sarajevo Copernicus GLO-30 COGs N43 and N44
  as one mosaic (`cogMosaic`, range requests). Land cover: ESA WorldCover 2021 (CC BY 4.0), the N42W006 and N42W009
  tiles for León. City heights: operation place-city-heights, the place-heights order over the city buildings (no roof
  rule). León city: OSM height 14, OSM levels 1,176, Catastro 5,050, Overture 913, Microsoft 208, small 163, GHSL
  3,674, default 3. Sarajevo city: OSM height 32, levels 2,370, small 200, GHSL 46,106, default 28. GHSL and Catastro
  raw parts now cover the city box (GHSL crop 125 x 95 and 219 x 81 cells, committed).
- **Dataflow.** Six operations with a surround block: place-select-osm v3, place-heights v4 (IGN class and the
  validation counts), place-tiles v5 (the core tileset is an intermediate `work/core-tileset.json`; place-lod writes
  the whole `tileset.json`), place-select-outer v1, place-city-heights v1, place-lod v1. A code change without a
  version bump is a memo hit ("in the log") and writes nothing: bump the version (or `--force` while developing). The
  8 km terrain ring of features.json is dropped when the surroundings exist.
- **Reader (places.js).** Load the place (index, tileset.json, surround.json, features.json) within 150 km, free
  beyond 220 km. Each frame: walk the tree, skip a tile out of the frustum (`G.cull.inFrustum`, the one line added to
  globe.js), screen-space error = geometricError x K / distance with K = CSS height / (2 tan(fov / 2)) (CSS pixels, so
  a DPR-3 phone is not penalised); refine above `MAX_SSE` 24 (`?sse=`). The walk SKIPS LEVELS: the wanted tiles (small
  enough error, or leaves) are all fetched at once, nearest first; a part of the view whose wanted tiles are not all
  ready is drawn by its nearest ready ancestor (never a tile with one of its descendants). Level by level (the first
  version: refine only when all children are ready) a fly-in needed six rounds of fetch and activation: 102 s to settle
  in software rendering against 53 s skipping. The top cells are always wanted; the world terrain is cut (`U.hole`) over the
  extent only when they are all in. Fetch at most 6 at once, highest priority first; parse our glb directly (typed-array
  views of the binary chunk, dequantised to float32 on the CPU: WebGPU wants float attributes for an int16 position
  without normalisation); JPEG by `createImageBitmap` (decoded off the main thread; GLTFLoader uses an Image element
  on Safari); at most 3 tiles activated a frame and 10 ms; a fetch that ends asks for a frame (`H.draw()`: the page's
  loop rests when nothing moves, and without it the tiles waited for the next input); least recently used tiles freed over 220 (never the top
  cells). One building material and one block material for every tile (ground materials stay per tile: one texture
  each: the program is shared, the cost is small). SHADER PROGRAMS are the largest cost of a fly-in: in software
  rendering each new program blocks 1 to 4 s at its first draw (`getProgramParameter`, `getUniformBlockIndex` in a CPU
  profile; 21 programs on the page). The reader compiles its five (ground, core buildings, blocks, instanced blocks,
  curtain) with `renderer.compileAsync` (KHR_parallel_shader_compile) when the first place loads, 150 km out (warm-up meshes kept), on
  geometries with the same attribute sets as the tiles (the attribute set is part of the program: a first try with one
  geometry carrying every attribute compiled useless variants and doubled the cost); the block colour is a uniform, not
  a shader constant. Ground materials are POOLED (texture node value swapped), the curtain material shared: three.js
  deletes a program when its last material is disposed, so freeing a place made the next visit compile all again (a
  second fly-in had 5 s long tasks). No per-frame allocation in the placement (matrixWorld written in place from the content matrix in doubles).
  Labels: surround.json towns, villages, hamlets and peaks ("Brestovac 1413 m") into the globe's labels (minimum zoom by
  kind; a name the globe already has within 6 km is skipped). Search: towns, peaks, rivers, roads. Where: in the
  surroundings, the nearest town and peak, the ground height. describeView: tiles drawn by tier, rivers, km of roads and
  rail in the tiles drawn, places in view. `G.placesStats()`: drawn by level and tier, loaded, `settled`.
- **Sizes** (on disk, under the 25 MB a place the owner's coordinator set): León core 4.62 MB (15 tiles), city 4.63 MB
  (90 tiles, 13,795 blocks), surroundings 8.70 MB (289 tiles), sources 1.69 MB (IGN crop 1.14), tileset 0.18, features
  0.64, surround 0.28, log 0.14: 20.9 MB. Sarajevo core 5.79, city 7.93 (132 tiles, 51,776 blocks), surroundings 7.31
  (267 tiles), features 1.04, the rest 0.7: 22.8 MB. Steps that got there: per-level grids (16 to 28 cells under level
  14), instanced boxes (city 12.4 -> 8.3 MB in Sarajevo), triangle strips (-1 MB a place); stored normals cost +1 MB a
  place. 3d-tiles-validator 0.6.0: 0 errors, 0 warnings (infos: EXT_mesh_gpu_instancing and EXT_mesh_features not
  checked by it, "may be unused" objects).
- **Performance** (headless SwiftShader WebGL 2, 390 x 844 @2, `node docklands/test/place-perf.mjs`; fly-in from 300 km
  to the deep link, then still views; `--layers none`, so the Docklands model is not built):
  | measure (León / Sarajevo) | main (15 tiles at once) | this branch (tile tree) |
  |---|---|---|
  | cold fly-in 300 km -> 1.5 km, main-thread long tasks | 2,172 / 1,413 ms (max 2,172 / 1,413) | 0 / 1,211 ms (max 0 / 688) |
  | cold fly-in, longest frame gap | 2.8 / 2.6 s | 2.5 / 3.6 s |
  | second fly-in (programs compiled), long tasks | 712 / 419 ms | 3,171 / 3,083 ms (one compile of about 3 s left) |
  | frames until settled (second fly-in) | about 5 | about 30 (wanted tiles in 3 a frame) |
  | still view 1.5 km: frame interval, submit, calls, triangles | 1,682 / 1,297 ms; 2.3 / 3.1 ms; 178 / 184; 184,007 / 208,819 | 1,685 / 1,788 ms; 4.2 / 3.7 ms; 223 / 206; 234,884 / 242,690 |
  | still view 30 km: frame interval, calls, triangles | 902 / 1,393 ms; 181 / 184; 205,065 / 255,373 | 923 / 1,342 ms; 200 / 204; 97,601 / 105,025 |
  | JS heap (no model layers) | 245 / 248 MB | 251 / 263 MB |

  Read: in software rendering a frame costs about the same with the city and 35 km of land as with the 2 km core alone
  (the far tiles are coarse, the core leaves only near), triangles at 30 km are halved, the cold fly-in has no long
  main-thread task in León, and the old full-detail core is no longer drawn from 30 km. Settling needs about 30 frames
  (about 40 s at SwiftShader's 1 frame a second; about half a second at 60 frames a second). With the Docklands model
  layers on, its background build (main.js) adds 2 to 5 s of long tasks to any deep-link fly-in, on main and here alike.
  A real phone was not measured: software rendering cannot show GPU costs.
- **IGN floors via Overture (León).** Owner: "use the data but keep it distinct and easy to remove if requested. Use for
  validation at least". Adapter `overture-ign-floors` (world-buildings.js), its own crop
  `places/leon/sources/overture-ign-floors.json` (9,782 records over the city box, rings delta-coded in micro-degrees:
  1.14 MB; plain rings were 3.0 MB), height class `overture-ign-floors` after the Catastro floors, switch = its id in
  `place.heights` (remove the id and the file, rebuild). Finding: these are WHOLE BUILDINGS whose geometry is from IGN
  (BTN), the ones OSM lacks: 1 of 9,782 matches an OSM outline (centroid inside, area ratio >= 0.5), and only 4 of
  525 in the core have their centroid in any OSM outline. So as a height they give 0 buildings; as a check they are
  good: against the Catastro parts inside each record (area-weighted median), 4,490 records: same floors 89.9 %,
  within one floor 97.9 %, mean difference +0.05, mean absolute 0.15, max 9; against OSM building:levels only 1
  record overlaps. Their geometry could fill León's city (10,858 buildings) if the owner agrees.
- **Extra geometry classes (2026-10-21).** Coordinator follow-up on the owner's "substantially more city", "Use
  ms/overture" and, for IGN, "use the data but keep it distinct and easy to remove if requested": adapters
  `overture-ign-geometry` (León) and `overture-ms-geometry` (both) in `docklands/geo/adapters/world-surround.js`, switched
  on by their ids in `place.surround.geometry`; each a class of its own (`cls` ign / ms; register sources of the same
  names; counts in log.json `city_geometry` and the README table "City buildings by geometry class"). OSM first: a
  footprint is dropped when its centroid is inside an OSM outline, an OSM centroid is inside it, or a point pulled 20 %
  toward its centre is inside the other (plain vertex tests dropped touching neighbours). Overture had already
  conflated them: León dropped IGN 6 and Microsoft 2, Sarajevo Microsoft 1. Drawn buildings: León OSM 11,201 + IGN
  10,852 + Microsoft 1,907 (23,960, was 11,201); Sarajevo OSM 48,736 + Microsoft 8,944 (57,680). Blocks in tiles (levels
  13 to 15, buildings >= 40 m2): León 13,795 -> 23,575 (IGN 9,144, Microsoft 636), Sarajevo 51,776 -> 55,627 (Microsoft
  3,851: most Microsoft footprints there are small). Heights by the same order: León IGN blocks take their own IGN
  floors (4,927; the IGN-floors class now gives heights, through the record's own footprint) or the Catastro floors
  (4,524); Microsoft blocks mostly GHSL. Sizes: León 20.9 -> 21.8 MB, Sarajevo 22.8 -> 23.5 MB. The block card (tap):
  "City block", "Footprint from" the class label, height and its source, from glb `extras.blocks` (per block: class,
  height in dm, height source; boxes in instance order, outlines with the end of their triangles; an InstancedMesh hit
  gives `instanceId`, a merged mesh `faceIndex`). describeView counts the drawn blocks by source. place-check taps a
  city block (León San Andrés, Sarajevo Novi Grad). The tap loop must try several points: label cards answer first.
- **Traps.** Another agent's `http.server` held port 8190 and served its own worktree: the first baseline measured the
  wrong code. Check with `curl http://127.0.0.1:<port>/docklands/globe/places.js | head` and use your own port. The
  baseline of main was served from a `git archive origin/main docklands cwplans/docklands/data/places` copy with
  symlinks for the rest. During a deep-link fly-in the Docklands model builds its buildings in the background
  (main.js `rebuildBuildings` from layers/piers.js: 3.5 s of main-thread work in one profile) whatever place is shown;
  `place-perf.mjs --layers none` measures the place alone.
- **Open.** Implicit tiling (the explicit tree is 180 to 190 kB of JSON); meshopt compression (about 3x on the blocks
  and grids; needs the decoder and a validator check); IGN and Microsoft geometry for the city (owner); a worker for
  the CPU dequantisation and InstancedMesh matrices; the Docklands model build during a place fly-in (main.js, another
  agent's file); hillshade in the coarse textures; Leiden.

## Three.js port: Greater London as blocks (2026-10-22)

Owner, 2026-10-22: "can we bring basic buildings to all of London, or all of UK now?" Region config
`docklands/geo/regions/london.js` (place `kind: 'blocks'`), tool `cwplans/tools/build-place-tiles.mjs --region london`
(blocks mode) with `cwplans/tools/place-blocks.mjs`, reader `docklands/globe/places.js` (a small hook), tests
`docklands/test/place-check.mjs --place london`, `place-perf.mjs --place london-central|london-croydon`,
`cells-check.mjs` (London around the model), `cwplans/tools/test/place-blocks.test.mjs`. UK estimate and hosting:
https://github.com/danbri/londat/blob/main/docs/planet-architecture.md section 3b. Views: whole city
https://danbri.github.io/londat/docklands/?ll=51.4950,-0.1276,20000&ht=0,45 ; BT Tower
https://danbri.github.io/londat/docklands/?ll=51.5215,-0.1389,700&ht=200,60 ; Croydon
https://danbri.github.io/londat/docklands/?ll=51.3762,-0.0982,2000&ht=0,55 .

- **A place with no core and no ground.** `place.kind: 'blocks'`: the buildings of a boundary polygon (a skeleton
  feature: ONS region E12000007 in `cwplans/docklands/data/uk/`) as blocks only. The globe's terrain and Sentinel-2
  imagery stay: the blocks stand on the globe's own world-base heights (GLO-90 box means, the deepest level with a tile;
  `worldBaseGround`) + the EGM96 geoid, bases 3 m deep. places.js `hasGround(p)` (p.ground, p.sur or p.ring): without
  ground no hole in the world terrain, no curtain, no sampler patch; the where provider leaves `builtUp`, `country` and
  `source` to the skeleton sets (else the model's describeView "Area: ... (source)" changed in the Docklands); `settled`
  waits for the top cells; describeView counts the blocks drawn by class (`blocks_drawn`, `blocks_by_source`) and the
  named buildings in view.
- **No duplicates at the model.** `place.exclude: ['docklands']`: a building whose centroid is at least 1 m inside the
  model box (BNG, in the docklands region config `modelBox`, tested through the uk-os `modelFrame`) is left to the
  model, the model's own rule (build-docklands.mjs `inside(x, z, 1)`): 38,824 buildings. Side effect, open: in GLOBE mode
  the model box (the City, Canary Wharf, Greenwich) shows no 3D buildings until the hand-over (under 36 km over the box).
  In model mode above 3 km the London blocks show in the globe background around the model (cells-check).
- **Fetch.** One DuckDB query of the Overture buildings theme over the boundary box: 2,026,838 rows, 1.44 GB. A JSON
  array of that size is longer than a Node string (512 MB): `fetch-overture-theme.py` writes NDJSON (`.ndjson` output,
  rows ordered by id in SQL, header in `<out>.meta.json`); the tool streams it (readline), hashes it by stream and
  writes its intermediates as gzip NDJSON. GHSL: London crosses the 10-degree tile edge at 0.008 W: a mosaic of R4_C18
  and R4_C19, committed as `sources/ghsl-built-h.json.gz` (360 kB).
- **Heights.** Overture had already put Microsoft ML heights on 333,782 OSM outlines (`/properties/height` source
  "Microsoft ML Buildings"): the record's own ring matches exactly. Those and the Microsoft-geometry records are the
  class `ms` (place.blocks.footprint_classes), so the place-heights order holds: OSM height 1,354, OSM levels 224,148,
  other Overture sources 0, Microsoft 189,445, small kinds 22,477, GHSL 685,028 (61 %), default 124. No separate download
  of the Microsoft quadkey files (the same data). OSM `height` is rare in London (2,247 records).
- **Microsoft footprints where OSM has none (owner, 2026-10-22: "yes").** Switch: `place.blocks.geometry:
  ['overture-ms-geometry']` in london.js (plus `msGeometry` in its adapters); the same adapter and the same OSM-first
  overlap rule as `place.surround.geometry` of León and Sarajevo (place-select-blocks version 2; the rule is copied from
  place-lod.mjs `selectOuter`). Records outside the boundary or in the model box are left out by the same centroid tests
  as OSM. Only 171 of 405,101 overlapped an OSM outline: Overture's conflation already drops Microsoft records under OSM
  ones, so the 571,817 "in the box" were mostly outside the GLA polygon (165,463) or kept. Block class index: 0 OSM, 1
  merged, 2 and up the extra classes (`extras.blocks.classes` holds the labels; places.js needs no change: card and
  describeView read the labels). Merged boxes mix classes, so the merged label no longer says "OpenStreetMap". Heights:
  the Microsoft record's own height is a footprint-match input already (class `ms`, the exact ring), so 93 % of the
  Microsoft outlines get it; the rest GHSL. Counts per class in the log (`block_geometry`), README ("Buildings by
  geometry class"), index.json (`buildings_by_class`). Cost: +57 tiles, +26 MB (84.4 -> 110.6 MB, 79 bytes a building),
  build 4.5 min. place-check London has a Yiewsley view (`extra`) where Microsoft blocks are 40 % of the blocks drawn.
  The raw NDJSON is not kept between sessions: `fetch --region london` re-made it in 5 minutes with the same SHA-256
  (Overture releases are fixed; the query orders rows by id).
- **Tiles.** Quadtree of the cells with buildings only (an empty child is left out; REPLACE stays correct: nothing to
  draw there), levels 10 to 14; leaves every building >= 25 m2 (box or simplified outline, as the León city ring), named
  buildings >= 1,500 m2 or >= 20 m as their own outline with COLOR_0 and `_FEATURE_ID_0` (the card names them: BT Tower
  188.4 m, OSM height); coarse levels: tall or big buildings as boxes, the rest one box a square (400 / 200 / 100 / 50 m).
  A merged box of sqrt(area) left a grid of separate cubes from 20 km; now its side grows with the built share (full at
  50 %) and its centre moves to the square's centre. Instance rotations as int8 normalized (4 bytes; under 1 degree).
  Block classes are written as their labels in `extras.blocks.classes`, so the card says "Footprint from: OpenStreetMap
  (via Overture)" with no surround.json. 2,394 tiles, 80.9 MB; total 84.4 MB (75 bytes a building). Named set first at
  400 m2 / 15 m: 19,728 rows, features.json 2.58 MB (loaded at 150 km): too heavy, cut to 5,562 rows, 0.73 MB. Transforms
  of the tileset: rotation to 10 digits (1.08 -> 0.97 MB). 3d-tiles-validator 0.6.0: 0 errors, 0 warnings.
- **Shader programs per instance count (trap, all places).** three.js r186 puts an InstancedMesh's matrices in a uniform
  array when count x 64 bytes fits the uniform buffer limit, and the array LENGTH is in the shader: every tile with
  another small count compiled its own program (London fly-in: 7 programs, 6 s of long tasks in software). places.js now
  makes each instanced block mesh with a capacity of at least 1,025 (`INST_MIN`, over 64 kB) and `mesh.count = k`: one
  program for all tiles (León and Sarajevo profit too). Find such costs with a CPU profile (`getProgramParameter`,
  `getUniformBlockIndex`) and by wrapping `renderer._pipelines._getRenderPipeline` to log the objects that make new ones.
- **Measured** (`place-perf.mjs`, 390 x 844 @2, `--layers none`, software WebGL 2; fly-in from 50 km to 2 km):
  | measure | central London (Holborn) | Croydon |
  |---|---|---|
  | main-thread long tasks, cold fly-in (before the INST_MIN fix) | 4,828 ms, max 2,986 (12,867, max 4,146) | 1,610 ms, max 1,313 (7,027) |
  | long tasks, second fly-in (before) | 3,637 ms, one task (11,365) | 3,043 ms, one task (8,542) |
  | still 2 km, tilt 55: frame interval, submit, calls, frame / place triangles | 1,486 ms, 5.8 ms, 149, 363,694 / 193,381 (levels 10 to 14) | 1,424 ms, 4.8 ms, 175, 387,493 / 195,882 |
  | still 20 km (the whole city), tilt 45 | 1,427 ms, 4.6 ms, 162, 259,209 / 74,120 (levels 10, 11) | 1,460 ms, 8 ms, 167, 291,699 / 106,610 |
  | JS heap | 356 to 364 MB | 347 to 350 MB |

  León in the same session (same code, 1.5 km / 30 km): 191 / 191 calls, 409,118 / 284,481 frame triangles (place
  218,242 / 63,552), 2.2 / 3.0 s a frame, long tasks 2,073 ms cold and 1,055 ms on the second fly-in, heap 306 to 310
  MB. So London draws fewer calls and as many triangles as León (boxes are 10 triangles an instance, one draw call a
  tile kind); its heap is 40 to 60 MB higher (tileset.json of 2,394 nodes, the UK skeleton's London layers) and one
  task of about 3 s remains in its second fly-in. place-check London: the deep link settles in 40 to 80 s of software
  rendering. Before the INST_MIN fix (first column, in brackets) the London fly-in compiled 7 programs.
- **Testing traps.** The globe is drawn behind the model only after it has been opened once (`G.ready`) and only with
  the eye over 3 km (`HANDOVER.bg`): cells-check's 8 km view (`c=...,8000,1.2,0.3`) has the eye at 2.4 km, so London
  shows only from its 12 km step after the globe round trip. A wait loop `while pgrep -f place-perf.mjs` matches its own
  shell's command line and never ends (use a runner script); a background `http.server` stops at the 30-minute default
  timeout and later tests read nothing: start it with the long timeout.
- **Open.** Buildings in globe mode inside the model box; building parts; the merged far view still reads as a grid of squares; implicit tiling
  (tileset.json 0.97 MB, loaded at 150 km, also in the Docklands model's globe background); the UK (section 3b).
  (The bullets Tiles and Measured above describe place-blocks 3; version 4 below.)

### Greater London rebuilt the UK lite v2 way: compact boxes at the leaves (place-blocks 4 and 5, 2026-10-22)

Owner, 2026-10-22: "Yes, do all of London eventually" (issue https://github.com/danbri/londat/issues/13 ; from 11 km
straight down London was a field of grey squares: https://danbri.github.io/londat/docklands/?ll=51.41793,0.07111,11347&ht=347,0 ).
Switch `place.blocks.leaf_boxes: 'compact'` in london.js (without it the tool still builds the place-blocks 3 tree).

- **Rule.** Leaves at level 13 (not 14): every building that is not named = one compact box (`footprintBox` in
  place-blocks.mjs: the AREA centroid of the outer ring (b.c of the selection is the vertex mean), the footprint area,
  angle and long / short ratio of `obbBox`), written by place-lite.mjs `compactBoxes` kind `buildings`; the 5,562 named
  buildings stay outlines (blockTile leaf path, items = named only). Coarse levels 10 to 12: tall or big buildings as
  instanced boxes (blockTile coarse path, items = those only), the rest `boxSquares` -> `squareBoxes` -> `compactBoxes`
  kind `squares`. Class indexes: 0 and 2 OpenStreetMap, 1 merged, 3 Microsoft (the reader maps a compact box to 2 +
  its class bit, so the extra class MUST be index 3; one extra class at most). Height sources must be in `HSRC` (3 bits):
  the tool throws on any other label.
- **Irregular buildings keep their outlines (place-blocks 5; ARCHITECTURE RULE 6).** Version 4 made every unnamed
  building a box: courtyard and L-shaped blocks became plain rectangles of their area (BT Tower 700 m). That drops a
  capability for size, which needs the owner's agreement; the coordinator sent it back. Version 5 keeps the place-blocks 3
  leaf rule (`wantsOutline`: 300 m2 or more and filling less than 85 % of the oriented box -> outline simplified at 2.5 m,
  outer ring only, as in version 3; a simplify failure falls back to an instanced box, 15 cases) and compact boxes for the
  rest (`leaf_outlines: true` in london.js). Cost: 63,607 outlines, +26.1 MB (22.6 -> 48.7 MB). Lesson: before a size
  cut, list every capability the old output had (outlines, holes, ids, cards) and keep each one or ask.
- **Where the leaves show.** err_m 1,680 / 840 / 420 m: leaves within about 420 x 731 / 24 = 12.8 km on a phone. New
  tile extra `extras.refine_within_m` (13,000 on the leaves' parents): places.js refines such a node only when distance
  minus bounding radius is under it (big screens; oblique whole-city views keep the turned squares).
- **Reader.** `compactInto` was already generic (parseGlb). places.js: the card of a compact box is chosen by its INDEX
  (the reader appends the compact boxes after the tile's own boxes; `extras.blocks.compact_boxes` gives kind and count),
  not by class: "Building" card (Footprint from: ...) or the "Building mass" card. describeView `boxes` (blocks places):
  building_boxes by source, mass_boxes, mass_buildings, own_boxes, tiles_by_level, and the check pair
  `buildings_in_leaf_tiles` (glb `extras.blocks.buildings`, all buildings of the cell, from the build) =
  `building_boxes` + `outline_blocks` + `own_boxes` + `named_in_leaf_tiles` when only leaves are drawn and each building once.
- **Sizes (place-blocks 5).** 681 tiles 47.2 MB (10: 0.13, 11: 0.46, 12: 1.59, 13: 45.02 MB: 1,330,253 compact boxes,
  63,607 irregular outlines, 5,562 named outlines), tileset.json 0.28, features.json 0.72, log 0.14 MB: 48.7 MB in all (was
  110.6; version 4 without the irregular outlines 22.6). Build 4 minutes (select 2.4, heights 1.3, tiles 0.4).
- **Measured** (390 x 844 @2, software WebGL, `--layers none`; `place-perf.mjs --place london-nadir | london-city`):
  | view | levels drawn | place / frame triangles | calls | submit | frame interval | heap |
  |---|---|---|---|---|---|---|
  | 11.3 km straight down | 13: 30 tiles | 1.13 M / 1.32 M | 176 | 4.5 ms | 4.5 s | 426 MB |
  | the whole city, 20 km at 45 degrees | 11: 2, 12: 30 | 0.36 M / 0.74 M | 196 | 7.4 ms | 2.3 s | 398 MB |

  The table is place-blocks 4. Place-blocks 5 (owner-view script, deep-link semantics, all layers): 11.3 km nadir 1.06 M
  place / 1.25 M frame triangles, 198 calls, submit 5.4 ms, interval 2.7 s (99,208 boxes, 2,422 irregular outlines, 2
  own boxes, 109 named = 101,741 of 101,741); BT Tower 700 m 2.21 M frame triangles, 221 calls (6,997 outlines); Bloomsbury
  700 m 1.45 M, 176 calls (4,468 outlines); 20 km at 45 degrees unchanged (0.84 M, 207 calls, 2.3 s).

  Fly-in from 50 km: long tasks 5.3 s in all (max 1.8 s) to the nadir view, 5.5 s (max 2.9 s) to the city view; second
  fly-in 5.7 and 5.8 s. Owner-view counts (deep-link semantics, alt = eye height): 11.3 km nadir 101,632 building boxes
  (77,085 OSM, 24,547 Microsoft) + 109 named = 101,741 of 101,741 in the leaf tiles drawn, 0 squares; 20 km oblique
  36,237 squares standing for 647,215 buildings and 2,936 own boxes; BT Tower 700 m 122,661 boxes, 6,841 squares far
  off, 2.09 M frame triangles.
- **Traps.** `run()` memoises by operation, version, input hashes and parameters: a code change that leaves those the same
  is NOT rebuilt (stop the job and restart, or `--force`). The raw Overture answer must exist for the select step's input
  hash even when its activity is in the log (re-fetch: 5 minutes, same SHA-256 bfe11fba...). The README file table matched
  `tiles/*.glb` by `startsWith('tiles/')` first (wrong text for blocks places): the exact key is tested first now.
  Superseded activities (place-blocks 1 to 3 listed 2,396 to 2,453 outputs each) were pruned from the committed log
  (`pruned` lists them; 1.94 -> 0.14 MB).
- **Open.** From 20 km the turned squares still read as a fine lattice (the far half of issue #13; done 2026-10-23: "Far views" below); big non-rectangular
  courtyard holes of unnamed buildings are not drawn (outer ring only, as in version 3; a closed courtyard block fills its box and is a box).

## Three.js port: build cells, the worldwide building layer (2026-11-24, issue #20 stage 2)

Owner decisions of 2026-11-24 (https://github.com/danbri/londat/issues/20#issuecomment-7135728004): our own tile sets in
more GitHub repositories with Pages; no run-time fetch from open projects' tile servers. Size plan and measurements:
https://github.com/danbri/londat/blob/main/docs/scale-estimate.md (tool `cwplans/tools/overture-building-counts.py`:
buildings per country from the Overture Parquet footers only, about 1 minute for the world).

- **Tool.** `node cwplans/tools/build-cell-tiles.mjs --cell <z-x-y> [--tier london] [--out <folder>] [fetch|build]`. A
  cell of the geodetic quadtree (180 / 2^z degrees, x from 180 W, y from 90 S; level 8 = 0.703 degrees). It writes a region
  config (`cwplans/data/raw/places/cell-<z-x-y>/region.mjs`) and runs build-place-tiles.mjs with `--region-file`. Default
  output `../docklandia/data/cells/<z-x-y>/`. Changes in build-place-tiles.mjs for it: `--region-file`; `place.boundary.bbox`
  (a rectangle by building centroid, half-open on the east and north edges); `place.blocks.ground_fallback:
  'world-texture'` (the UK lite ground rule); `place.index: false` (no places/index.json entry, no READMEs). Greater
  London's build is unchanged (its parameters and inputs give the same activity).
- **Fixed bug (all blocks places).** A leaf tile whose buildings are all outlines (named or irregular, no compact box)
  went into the coarse-level branch and failed on `LV.min_m2` (LV is null at a leaf). Leaves now never take the far-form or
  square branches. London never had such a leaf; the first Wales cell did.
- **Measured (2026-11-24).** Mid Wales 8-250-202: 60,881 buildings, 1,109 tiles, 5.37 MB, 88 bytes a building, about 2
  minutes. West London 8-255-201: 1,797,507 buildings, 1,360 tiles, 63.47 MB, 35.3 bytes a building, about 12 minutes
  (DuckDB fetch of 2.0 M rows most of it). Fit: 3,030 bytes a tile + 33 bytes a building. The glTF JSON of each tile is
  about 2.7 kB (the full credit string, about 0.9 kB, in every glb); in Wales it is 2.55 of the 5.37 MB.
- **Credit per set; sparse leaves (2026-11-24; owner: "Credit per set").** `place.blocks.credit_per_set`: the full
  credit in tileset.json and features.json, a short one (about 110 bytes) in each glb. `place.blocks.sparse_leaf_n`
  (tool `--sparse`, default 2,000): place-blocks.mjs `blockTree({ sparse })` makes a node with at most that many buildings
  a leaf (descendants dropped); every node has `n.leaf`; the builder tests `n.leaf`, never `n.l === p.leaf` (far forms,
  refine_within_m on a node with a leaf child, the leaf key of named rows). Wales 1,109 -> 89 tiles, 5.37 -> 1.98 MB;
  London cell 63.47 -> 61.93 MB. places.js needs no change for leaves of any level.
- **Valid glTF for tiles that draw little.** blocksGlb leaves out every empty array (nodes, meshes, materials, buffers,
  bufferViews, accessors) and the BIN chunk when there is no binary data (`scenes: [{}]`); places.js `parseGlb` reads
  `json.nodes || []`. Before: 18 validator errors a cell. Trap: `run()` memoises by operation, version, inputs and
  parameters, so after a code change of the tile writer use `build --force`.
- **Page check without an index commit.** Copy places/index.json aside, add an entry with `tileBase`, link the cell
  folder to `docklands/test/out/places/<id>` (ignored), serve the repository root and open the page with
  `?placebase=<id>:<local url>`; restore index.json after. Chromium here: `/opt/pw-browsers/chromium` (the
  chromium-1194 path in CLAUDE.md is gone in this image).
- **Open.** Masks of our detailed sets (Docklands model box, London, places) and the tile index: stage 3. Tiers other
  than london (one box a building, squares only). describeView `buildings_in_leaf_tiles` counts level-13 leaves only.
- **Population (2026-11-25; owner: "please go ahead and set everything up and begin population with data as
  discussed").** Repositories `moglob/moglob-1.1` (Great Britain south of 52.73 N) and `moglob/moglob-1.2` (north), served at
  https://moglob.github.io/moglob-1.1/ and https://moglob.github.io/moglob-1.2/ . Tile index
  `cwplans/docklands/data/cells/index.json` (129 level-8 cells that touch the UK; state planned / built / published /
  failed). Driver `node cwplans/tools/populate-cells.mjs [--repo moglob-1.1] [--limit n]`: builds each planned cell into the
  clone `../../<repo>/` beside londat (clone it first, add_repo access push), deletes the raw Overture answer, shares the GHSL
  zips in `cwplans/data/raw/ghsl/`, pushes every 150 MB, then commits and pushes the index in londat. Cells have
  `--exclude docklands` (the model box) by default. Page: `?cells=1` reads the published cells and leaves out the
  `london` and `uk-lite` sets (trial switch; default unchanged).
- **Traps of the population.** (1) Overture keeps only the newest releases: 2026-09-23.1 (London set, UK lite) was gone on
  2026-11-25, the listing answered KeyCount 0 and DuckDB failed "read_parquet needs at least one file". Cells use
  `--release` (default 2026-11-18.0). The fetch record in a cell's log is rewritten when the raw file name changes. (2) The
  driver pulls and pushes in the londat checkout: keep that checkout clean while it runs (work in a worktree), else the
  rebase fails. (3) Pages in a one-job workflow: deploy-pages found "0 artifacts" right after the upload, again and again;
  build and deploy as two jobs (GitHub's starter workflow) works. (4) A cell expected at 0 records can hold buildings
  (8-247-199: the Isles of Scilly, 5,306): the footer count gives a row group to the cell of its box centre.
  (5) Two drivers at once (2026-11-25, cost: one full run of moglob-1.2, 78 failed cells and 13 suspect cells pushed and
  rebuilt). A background job waited for the moglob-1.1 run and then started moglob-1.2; I checked for it with
  `ps aux | grep "until grep"`, which found nothing because `ps` cut the long command line, judged the waiter dead and
  started moglob-1.2 by hand. Both drivers then built the same cells and deleted each other's raw files. Now the driver
  takes a lock (`cwplans/data/raw/populate-cells.lock`, the pid; a second run exits 3). Look for a running job with
  `pgrep -af <name>` or `ps -ww`, and read the task's own status, never a cut `ps` line.

## Three.js port: pitched roofs on house-sized compact boxes (2026-11-25)

Owner, 2026-11-25, with phone screenshots of the cells near Eastergate: "Building default textures remain bad". Measured
first (leaf tiles round Eastergate, boxes under 200 m2): heights were not the cause (GHSL median 3.0 m, Microsoft 4.2 m,
0 to 1 % at 7.5 m or more); every box had a flat roof colour and a flat top. Now (places.js `compactInto`, place-look.js
`blockFacts(..., pitched)`):
- A compact box of kind `buildings` under `HOUSE_M2` 200 m2 and at most `HOUSE_H` 12 m (the "house" style rule of
  blockFacts) keeps its walls to the eaves and gets a gabled prism (`UNIT_GABLE`, ridge along the long side), roof height
  min(0.45 h, short side / 2 x tan 35 degrees), at least 1 m; the record's height stays the top. The roofs are a second
  instanced primitive `roofs` with `inst.map` (instance -> box record): blockInstAttrs seeds the facts by the record, so
  walls and roof match; a tap maps `instanceId` through `mesh.__instMap`. The material needs no change: a slope of 35
  degrees or less has |n.y| >= 0.82 > 0.42, so it takes the roof colour (rcol, from `roof_pitched` weights); gables are walls.
- The card has a row "Roof: pitched ... drawn by a rule ... not measured" (O4: realism measured, not guessed).
- Applies to every compact-box set: the cells, Greater London and the UK lite set. `?roofs=0` gives flat boxes as before.
- Cost (software WebGL, 390 x 700): Eastergate 300 m 8,420 roofs of 24,221 instances, cell triangles 124,652 -> 175,172;
  York 1.1 km (UK lite) 62,084 roofs, 1.32 M place triangles (was about 1 M). No page errors (BT Tower default, York,
  Eastergate with ?cells=1).
- Open: walls of houses still use the facade grid of the "house" style.

### Roads of the building cells (2026-11-25)

Owner, 2026-11-25: "Missing roads?" Outside the model and the places the UK had only the skeleton's Zoomstack motorways and
A roads. Tool `cwplans/tools/build-cell-roads.mjs --cell 8-x-y --out <repo>/data/roads` (Overture transportation segments,
subtype road, classes motorway to pedestrian; footways, paths, tracks, cycleways, steps left out; Douglas-Peucker 2 m;
1e-5 degree; one file per level-11 cell by bbox middle, format cell-roads-1; summary `8-x-y.json` with the input hash).
Driver `populate-cells.mjs --roads` (the index entry gets `roads`). Page (?cells=1): places.js `addCellRoads` adds two cell
layers through `G.addCellLayer` (major below 12 km, streets below 6 km; `levels: [[alt, 11]]`; both read one decoded file
per level-11 cell, an LRU of 200); lines on `G.heightAt` + 2 m (globe.js buildLines). Test cell 8-255-200: 144,544
segments, 484,746 points (971,958 before simplification), 51 files, 5.73 MB, 1.7 s (the fetch 19 s); about a third of the
cell's buildings. Lines are one pixel wide (no road surface width yet). The straight imagery edge in the owner's
screenshot at 0.703 W is a level-8 quadtree edge of the imagery tiles (the cells use the same tree), not a cell fault.
- **At their width (2026-11-25; owner: "real width please").** `docklands/globe/road-ribbons.js` `buildRibbons`: one
  mesh per level-11 cell, triangle strips by class (`WIDTH`: motorway 14, trunk 11, primary 9, secondary 8, tertiary 7,
  unclassified and residential 5.5, living street 4.5, pedestrian 4, service 3.5 m; typical, not measured), densified to
  15 m on `G.heightAt`, 0.4 m up, log depth x 0.997 and polygon offset, asphalt by class, MeshStandard (the place's sun).
  globe.js `addCellLayer({ build })` makes a layer's own meshes; `userData.rebuild(heightAt)` redraws them on new ground
  (`G.onBaseDem`). Below `RIBBON_ALT` 2,500 m the ribbon layer draws all classes and the line layers stop
  (`style.minAlt`). Checked headless at Eastergate 300 m and 1.5 km: no page errors.
- **Misaligned roads behind the model (2026-11-25, fixed).** Owner, after a flight from the BT Tower to Rotherhithe with
  `?cells=1`: "the road network we see at same time doesn't seem well aligned". Causes: (1) globe.js updates cell layers
  only in `G.frame` (globe mode); in the model's background (eye above 3 km) the draw loop kept each mesh's last on/off
  state, so the cells' roads stayed on, stale, behind the model; (2) the UK skeleton's road lines are generalised at 50 m
  (level 8), so they never follow the streets. Now `style.background: false` hides a cell layer outside globe mode;
  `style.minAlt` is also applied in the draw loop; `G.addLayerRule(fn)` changes a layer by id; with ?cells=1 the layer
  `uk-skeleton:roads` draws from 12 km up only. The ribbons were black until a place loaded (MeshStandard lit only by
  the place's lights): now MeshBasic lit by `U.sun` (place blocks' rule), normals turned up in `fill()`. The model
  itself was never affected: over Rotherhithe the page is in model mode with its own lights and roads.
- **Architecture.** Base layers by cell and extras as packages (a JSON-LD registry, declared replacement, cell cards,
  Google Earth Enterprise lessons, where each London layer goes): https://github.com/danbri/londat/blob/main/docs/cell-architecture.md
Trap (2026-11-25): a command `git pull --rebase && python3 edit && git commit` lost the skill edit when the pull failed
on unstaged files, and the commit that followed held only the page files: check `git show --stat` after each commit.

### House walls on compact boxes (2026-11-25)

Owner, 2026-11-25, with phone screenshots near Eastergate: "walls that looks plausible and varied and real" (every small
house had the same small window grid, like a block of flats). Now a compact box of style 'house' (blockFacts: under 200 m2
and at most 12 m) has a house facade made in the shader (materials.js `houseFrame`, `houseLayout`, `houseWall`,
`houseNight`), seeded by the building's centre. Rule:
- **Only the place city blocks.** placeBuildingMaterial with `inst.bx` (place-look.js BA) takes the house path; the
  model's buildingMaterial, lookWall and the core tiles (BMAT) are not changed (a JS flag, so their graphs are the same).
  The Docklands default view was compared before and after (screenshots below).
- **Box frame per instance.** blockInstAttrs adds `bx` = (cos, sin of the box's turn, half long side, half short side);
  the fragment finds its wall (long or gable end, which side), the metres along it from its left end and the height over
  the ground. Outlines get bx = 0 and keep lookWall. `gk.z` of compact boxes is now the ground (it was 3 m below:
  `drop_m`); a roof prism's gk is (ground, eaves), so its gable ends have no windows above the eaves.
- **Layout.** Dwellings along a long wall of 5 to 7.5 m (one, a semi-detached pair or a terrace; every other unit
  mirrored); storeys of about 2.6 m from the eaves height (1 to 3); bays of 2.3 to 3.4 m; windows of four kinds by
  building (single portrait sash 40 %, paired casements 22 %, wide post-war 26 %, small cottage 12 %), frames (white 70 %,
  else black or brown), sills, lintels (brick soldier course or stone), a door with a fanlight in one bay of each unit on
  the front long side (door colour by unit), a plinth, gable ends with one small window on some storeys. Low walls (the
  data's houses are often 3 to 4 m to the ridge, walls 1.7 to 2.5 m): smaller windows and lower sills, not none. Garages
  (14 to 45 m2, walls under 3.2 m): an up-and-over door; sheds (under 25 m2 or walls under 1.5 m): no windows.
- **Finish** (rcol.a, place-look.js FINISH from the picked wall material): render, brick (75 mm courses, stretcher bond,
  each brick its own shade), stone courses, pebble-dash speckle, tile-hung upper storeys on brick, weatherboard. DEF_LOOK
  house weights (no region look: the cells, Greater London, the UK lite set): brick red 24, brown 14, yellow stock 8,
  render white 14, cream 10, pastel 4, pebble-dash 9, stone 7, tile-hung 5, timber 2, white board 3 (stated assumptions,
  not data; a region config's `place.look.wall.house` still wins).
- **Distance.** Frames are at least about a pixel wide until the window is a few pixels (fw = clamp(0.8 px, 0.07, 0.22));
  brick and pebble texture fade to their mean under 3 cm a pixel; windows fade to their mean share from 0.5 to 1.3 m a
  pixel by day, 0.7 to 1.8 m by night (lit windows stay points longer).
- **Night.** Rooms lit by the clock (V.nP.x; ground floor in the evening, upper floors late), in patches of neighbours,
  one fixture colour a room, curtains, a porch lamp by 45 % of front doors. Branch-free select against nightNew, so every
  derivative stays in uniform control flow (WebGPU).
- **Others.** Flats, estates and offices of the blocks get bay width x 0.82 to 1.22 and storey height x 0.95 to 1.07 by
  building (blockVary); curtain walls and sheds as before.
- **Cost** (software WebGL, 390 x 700, DSF 1; CPU time to submit a frame, median of 14 frames): Eastergate 300 m
  5.0 -> 3.4 ms (a second run 4.6 ms), 190 m 4.9 -> 3.3 ms, night 5.5 -> 3.7 ms (3.2), York 1.1 km 2.4 -> 1.9 ms, BT
  Tower 3.9 -> 4.2 ms: no rise beyond the run-to-run spread (submit is CPU time; the extra shader work is on the GPU and
  is not separable in SwiftShader here). The Docklands default view at a fixed clock (`?t=2026-11-25T12:30`): 18 of
  167,700 scene pixels differ by more than 24 levels (moving traffic), so the model is unchanged. No page errors in any
  view. `npm run check`, `npm test` pass.
- **Test views**: http://127.0.0.1:8195/docklands/?ll=50.8406,-0.6589,190&ht=60,75&t=2026-11-25T12:30&cells=1 then
  16 wheel steps in (range about 105 m); the globe's goTo has a 300 m floor over a place, so `?ll=` alone cannot come
  closer.
- Open: houses of more than 200 m2 or wide low blocks (barns, bungalow rows, schools) keep the flats style; the front side
  is a seeded guess (no road side yet: the cell roads could give it); no bay windows, porches or chimneys in geometry.

## Three.js port: the UK lite set (2026-10-22)

Owner, 2026-10-22, about buildings for the whole UK: "can we pick a lite subset or slice somehow? Key landmarks, modest
resolution?" Built: the UK outside Greater London as a place of kind "lite". Region config
`docklands/geo/regions/uk-lite.js` (build-only: NOT in `regions/index.js`, because its box would make the whole UK one
project region for the page's zone and gazetteer lookups; the tool imports `regions/<id>.js` when the index has no such
id), tool `cwplans/tools/build-place-tiles.mjs --region uk-lite --out <docklandia>/data/gb/uk-lite` with
`cwplans/tools/place-lite.mjs` and `place-blocks.mjs` (blockTile, lite options), fetch `fetch-overture-theme.py` slim mode,
reader `docklands/globe/places.js`, tests `docklands/test/lite-check.mjs` and `cwplans/tools/test/place-lite.test.mjs`
(`UK_LITE_DIR=<set folder>` adds the check of the built set). Data: https://github.com/danbri/docklandia
`data/gb/uk-lite/` (its README: sources, hashes, the rule, sizes by part, level and class), served at
https://danbri.github.io/docklandia/data/gb/uk-lite/ ; register: `external` entry in `cwplans/data-register.json`.

- **Scope, no duplicates.** Parts = ONS BGC polygons of the UK skeleton (8 English regions but London, then Wales,
  Scotland, Northern Ireland). A building belongs to the first part whose polygon holds its centroid; London's polygon
  (E12000007) is tested first and excluded (London's own build uses the same polygon and centroid rule). Outside every
  polygon (generalised coast; the England-Wales and England-Scotland edges of two ONS products): the nearest part within
  250 m, never inside Natural Earth's Ireland. Counts per part in the README ("outside every UK polygon (left out)" is
  mostly the Republic of Ireland in the Scotland and Northern Ireland boxes: 173,395 and 262,622).
- **Fetch (slim).** One DuckDB query per part box (`fetch-overture-theme.py` 11th argument: a geometry condition; 12th: a
  file of OSM ids as table `ids`): every record gets its centroid `c` and area `a` (m2, flat rule), sources cut to base,
  height and num_floors; the outline only for named, tall (20 m), big (2,000 m2), notable-class records and the OSM ids of
  the landmark tags. 39.6 M rows read over the 11 boxes (boxes overlap; SE and East also read London's 2.6 M), 0.4 to 2.2 GB a part, about 3 to 8 minutes each; with
  `--clean-raw` each answer is deleted after its select activity (hash kept), so the disk holds one part. Without the id
  list a third of the wikidata landmarks (unnamed listed buildings) had no outline.
- **Landmark tags.** One SPARQL POST to the QLever OSM endpoint (https://qlever.cs.uni-freiburg.de/api/osm-planet; planet
  2026-09-21; `osmrel:62149 ogc:sfContains ?w`): 76,131 rows in seconds. Overpass (overpass-api.de and mirrors) was not
  reachable through the agent proxy (reset / timeouts) on 2026-10-21.
- **Landmark rule (the README states it).** OSM outline and (1) wikidata or wikipedia, or (2) a notable kind (building
  or Overture class cathedral, castle, palace, stadium, grandstand, tower, lighthouse, windmill; historic castle, palace,
  fort, tower, monastery, abbey, city_gate; man_made tower, lighthouse, windmill, water_tower; leisure stadium), or (3) a
  name and a MEASURED height >= 25 m (OSM, Microsoft, other Overture; not GHSL, not a default) or footprint >= 3,000 m2.
  Result 82,784 landmarks: wikidata 63,193, wikipedia 151, named-big 15,148, named-tall 1,513, building kind 1,384, man_made 1,067, historic 292, leisure 36. Heights of
  landmarks are weak: Durham Cathedral 18.7 m (Microsoft roof height; the tower is 66 m).
- **Mass.** Heights in the place-heights order (OSM height > levels x 3 > Microsoft / open Overture > floors > small kinds
  3 m > GHSL cell > 7 m); every non-landmark OSM or Microsoft building of 20 m2 or more summed into 200 m atoms of its
  level-11 cell (the cell's own metric grid, as blockTile merges). Leaves (level 11): 200 m squares where the 400 m square
  has a built share >= 8 %, else 400 m; coarse levels 10 to 7: 800, 1,600, 3,200, 6,400 m (mergeItems re-merges the
  children's squares). Box side grows with the built share, full at 35 % (London: 50 %; 50 % left suburbs as a sparse
  grid from 20 km). 22.7 M buildings in the mass (7.0 M of them Microsoft-only footprints).
- **Ground.** London's blocks read the world-base height tiles; most of the UK has none, and `worldBaseGround` returned
  0 there (blocks at sea level under hills). Now a fallback: the globe's world terrain texture
  (`world/terrain-4096x2048.png`, decoded as terrain.js does), bases 8 m deep (the globe draws that 9.8 km texture with
  2.4 km patches).
- **Tiles.** Levels 7 to 11, REPLACE, geometricError 4,800 / 2,400 / 1,200 / 600 m, leaves 0. External tile sets: the
  level-8 tiles have one child whose content is `tilesets/8-x-y.json` (levels 9 to 11; content URIs written `../tiles/`,
  relative to that JSON). Root tileset.json 97 kB (7,054 tiles in all). Landmarks: outlines simplified at 1.5 m with
  `_FEATURE_ID_0` at the leaves (glb `extras.blocks.named` lists the rows), oriented boxes with the row in
  `extras.blocks.boxes.f` at coarse levels when tall or big (level 10: 40 m or 10,000 m2 ... level 7: 150 m or 150,000
  m2); `extras.blocks.mass_buildings` per tile. Features in shards, one a part (`features/<code>.json`, rows ordered by
  part then id), `names.json` for search (2.8 MB, read on the first search), `features.json` 6 kB.
- **Sizes.** 146.4 MB in all (tiles 129.5 MB: landmarks 53.6 MB, mass 75.9 MB; tilesets 2.8 MB; shards 9.8 MB; names 2.8
  MB; log 1.4 MB). By level: 7: 0.4, 8: 1.3, 9: 4.5, 10: 14.5, 11: 108.7 MB. By part (tile MB, landmarks): NE 4.9 (2.2),
  NW 10.3 (4.9), Yorkshire 10.0 (4.7), E Midlands 9.3 (4.1), W Midlands 9.6 (4.6), East 13.4 (6.6), SE 16.2 (8.5), SW
  16.9 (8.3), Wales 9.9 (3.2), Scotland 23.0 (5.7), NI 6.1 (0.9). Build: select 10 to 60 s a part, tiles 20 s.
- **Reader.** Index entry `kind: 'lite'` with `tileBase` (absolute URLs), `load_m` 1,200 km / `free_m` 1,500 km (the UK
  from 300 to 800 km; León at 1,450 km does not load it), `boxes` (part boxes: `inArea`, `detailAt`). `?placebase=<id>:<url>`
  serves a set with a tileBase from another base (tests: a local copy). External tile sets: a node whose content is a
  JSON is transparent; `fetchExt` grafts its children on first need (counted in inFlight). Shards: read for the parts
  under drawn tiles of level >= 9, at a where query, or on a tap on a row not read yet (`rowCard`). describeView `lite`:
  "a lite set, key landmarks plus merged building mass (not every building)", landmarks drawn (outlines, boxes), mass boxes
  and the buildings they stand for. Card: "Landmark because ..." and a "Building mass" card for merged boxes.
- **Traps.** A background command stops at the 30-minute default (the first full run was killed in the middle of a part:
  rerun with a long timeout; a part answer without its fetch record is fetched again). `pkill -f <name>` and `pgrep -f`
  match their own shell. `featsP` cached an index copy made by an earlier search, so the where provider read no shard rows:
  it now returns `p.feats` when the place is loaded. Rows pushed twice by two index copies: deduped by row.
- **Before the merge of londat:** push docklandia (branch uk-lite to main) first; until its Pages serve the set the
  index entry gives 404s (globe-check "no page errors" fails on the live tileset and features URLs).
- **Open.** Landmark heights (towers, spires: OSM building parts or a kind rule; done, then shapes on 2026-10-23); the mass reads as a grid from 20 km (done 2026-10-23: "Far views"); the
  Republic of Ireland's buildings are not drawn; names.json for search is 2.8 MB; Isle of Man and the Channel Islands are
  not UK and not in the set. (The bullets Mass, Tiles, Sizes and Reader above describe place-lite-tiles 2; version 3 below.)

### The UK lite set, version 2: one box a building at the leaves (2026-10-22)

Owner, 2026-10-22, with a screenshot of York from 1.1 km
(https://danbri.github.io/londat/docklands/?ll=53.9620,-1.0793,1100&ht=0,60 ): "re UK something is wrong, UK data looks
like literal tiles". Cause: the leaves drew one merged box a 200 m or 400 m square (height the area-weighted mean, 5 to
8 m), so a town was a pavement of slabs 100 to 200 m wide with gaps. Now (place-lite-select 2, place-lite-tiles 3):

- **Rule.** At the leaves (level 11) every non-landmark building (OSM and Microsoft footprints, 20 m2 or more; 22,661,675)
  is its own box at its true centroid: its footprint area, the angle and long / short ratio of its minimum rotated
  rectangle (so the box keeps the footprint's area and grain), its height (place-heights order). No outline, no id; a tap
  gives a "Building" card (footprint source, area and box sides, angle, height and its source). Landmarks keep their
  outlines and rows. The coarse levels keep merged squares, now 200 / 400 / 800 / 1,600 m at levels 10 / 9 / 8 / 7, each
  turned to the grain of its buildings (area-weighted mean of 4 x their angles) and full only at a 50 % built share, so
  streets show between them; from 20 km a town reads as turned squares, no longer as a grid of tiles (it is still not
  every building). All UK buildings fit (no town / country split was needed).
- **Where the leaves show.** Level 10 geometricError 160 m (was 600): the leaves draw within about 160 x 731 / 24 = 5 km
  of a leaf tile on a phone (MAX_SSE 24), where a 10 m house is still about 1.5 px wide. Errors 2,560 / 1,280 / 640 / 160 m
  at levels 7 to 10.
- **Fetch.** `fetch-overture-theme.py` slim mode writes `o` = [angle of the long side from east toward north, long m,
  short m] for every record: GEOS MinimumRotatedRectangle of the outline scaled to metres (`ST_Scale(geometry, 111320
  cos(lat), 110574)`), in the same DuckDB pass (about 5 to 7 minutes a part, as before). Trap: `by` is a reserved word in
  DuckDB SQL (column aliases `rax`, `rby`).
- **Records.** place-lite-select 2 writes `lite-<code>-buildings.bin.gz`: one 20-byte record a mass building (int32 lon
  and lat x 1e7, float32 area, uint16 height dm, uint8 angle, uint8 aspect code, uint8 class, uint8 height source; sorted
  by leaf cell). place-lite-tiles 3 reads the records (not the atoms) and finds each leaf cell's ranges.
- **Compact boxes (layout `cwplans-boxes-1`).** 8 bytes a box: int16 east and north in the tile frame (q = extent /
  32,000 m, about 0.15 m at a leaf), area code (2^(code / 10) m2), height code (0.25 m to 50 m, then 5 m steps), angle code,
  flags (aspect 2^(k / 3), class, height source). Ground: a 17 x 17 int16 grid (decimetres of the frame's up, so the earth's
  curvature is in it) a tile, bilinear; a box stands from ground - 8 m to ground + height. Two buffer views named in glb
  `extras.blocks.compact` (place-lite.mjs `compactBoxes`, appended by blockTile `opt.compact`); the layout is described
  once in features.json `lite.compact`, the tile extras in `lite.tile_extras` (the per-tile note strings cost about 4 MB
  over 7,054 tiles). Unit tests decode a box as the reader does (place-lite.test.mjs).
- **Reader.** `places.js` `compactInto`: decodes the compact boxes into instances of the unit box appended to the tile's
  instanced primitive (or a new one), and their class (1 merged, 2 OSM, 3 Microsoft), height (dm) and height source to
  `extras.blocks.boxes`, so `blockInstAttrs` (facade style now from the box's own height, not height + drop), the card
  and describeView treat them as any box. describeView `lite`: `building_boxes` (and by source), `mass_boxes` (merged
  squares) and `mass_buildings`; text "N buildings as boxes at their true positions (footprint area, orientation and
  height; no outlines)". Cost: the per-box facts (hash01 and pick) take about 150 ms for a 90,000-box tile on the build
  machine (more on a phone); York from 1.1 km draws 72,000 boxes, about 1 M triangles.
- **Sizes.** 292.7 MB in all (budget about 300 MB of docklandia's 950 MB: Dublin and three German places come too).
  Tiles 275.8 MB (landmarks 53.6 MB; buildings and squares 222.2 MB), tilesets 2.8, shards 9.8, names 2.8, log 1.4 MB.
  By level: 7: 0.8, 8: 2.4, 9: 6.2, 10: 14.3, 11: 252.1 MB (about 8.6 bytes a building at the leaves). With 100 m squares
  at level 10 the set was 301.3 MB. By part (tile MB): NE 10.9, NW 27.3, Yorkshire 24.2, E Midlands 22.7, W Midlands 23.2,
  East 30.3, SE 38.2, SW 33.4, Wales 18.3, Scotland 34.4, NI 13.0. Build: fetch 11 parts about 55 minutes (12.7 GB of
  answers, one to three on disk at once), select 15 to 45 s a part, tiles about 55 s.
- **Traps.** A fetch loop that calls the build tool for each part failed on every part after an edit left a syntax error
  in the tool (a `//` comment swallowed the rest of a line): check with `node --check` before saving a tool that a
  background job is running. The QLever endpoints moved to https://qlever.dev/api/<name> (the old address answers 308;
  Node fetch follows it for a POST, curl needs the new one). A trial build with `--only` writes the index entry with only
  those parts' boxes: restore `cwplans/docklands/data/places/index.json` after a trial. A trial into another `--out` needs
  the set's `provenance/log.json` copied there, else place-lite-select runs again and needs the deleted raw answers.
  Each tiles run appends an activity listing 7,054 outputs (about 1.3 MB) to the log: after trial runs, superseded
  activities (an earlier run of the same operation and part) were pruned from the committed log (the commit history of
  docklandia keeps them).
- **Before / after (York, 1.1 km, 390 x 844):** before 6,304 merged squares and 497 landmark outlines; after 72,249
  building boxes (62,648 OSM, 9,601 Microsoft), 384 landmark outlines and 20,922 merged squares farther away.

### The UK lite set: landmark heights, towers and spires (2026-10-22)

Owner, 2026-10-22, to "should I improve the landmark heights next, with OSM spire and tower parts or the heights in
Wikidata?": "Yes do that". Before: Durham Cathedral 18.7 m (Microsoft roof), York Minster 12 m (OSM height tag of the
outline), Liverpool Cathedral 10.7 m (GHSL), Salisbury 9.5 m. Now (place-lite-landmark-heights 1, place-lite-tiles 4;
module `cwplans/tools/place-lite-heights.mjs`, tests `place-lite-heights.test.mjs`):

- **Inputs.** (1) OSM `building:part` heights through Overture's `building_part` theme for the UK box (one DuckDB query,
  `height IS NOT NULL`: 26,690 parts, 17.7 MB, about 2 minutes), joined to the landmark by `building_id` (= the
  landmark's Overture id: no spatial join). QLever OSM can list a building's parts (`?b ogc:sfContains ?part`, heights in
  under 1 s) but asking for their WKT geometry timed out (200 s). (2) Wikidata P2048 of the 69,053 wikidata items of the
  landmark tags: QLever Wikidata (https://qlever.dev/api/wikidata), VALUES chunks of 5,000, 14 POSTs: only 323 statements
  (304 items) have a height. Trap: Lincoln has 159.7 m (the spire that fell in 1548, qualifier end time P582) and 83 m
  (preferred): ask for rank and end time; leave out ended and deprecated statements, prefer preferred ones.
- **Rule** (README "Landmark heights"): parts whose top is above the body by max(3 m, 15 %) are drawn as their own
  blocks (outline, from the ground to the top; at most 64 a landmark) with the landmark's row (`_FEATURE_ID_0`; tower ids
  `<id>:t<k>` map to the row); a Wikidata height above the highest top by the same margin (and <= 330 m) is a spire on the
  tallest part (0.35 x sqrt of its area) or else a square tower at the centroid (0.2 x sqrt(footprint), 4 to 15 m). The
  body keeps its height. At coarse levels a landmark gets its own box when its highest point (not the body) is tall
  enough, and its towers are boxes too. Feature rows gain `height_top_m`, `height_top_source`, `towers`.
- **Counts.** 490 landmarks with parts drawn (2,700 parts), 88 Wikidata towers, 2 Wikidata spires; 107 Wikidata heights
  not used (not above the top). Highest point by source: osm-part 488, wikidata 90.
- **Checked.** Salisbury 123 m (osm-part), Liverpool Cathedral 100 m, Norwich 96, Chichester 84.4 (wikidata), Lincoln 80,
  Lichfield 77, Canterbury 69, Durham 66, Ely 66, York Minster 63 (osm-part; its tower is about 72 m), Blackpool Tower
  158 m (osm-part), Royal Liver Building 104 m, St Giles' Cathedral 39 m, Spinnaker Tower 170 m and Scott Monument 61 m
  (OSM height of the outline). Edinburgh Castle and the Angel of the North are not landmarks of the set: not OSM buildings
  with these names (the castle is a site, the Angel is an artwork).
- **Reader.** Card row "Highest point" (with its source); describeView `tallest_named` by the highest point; landmark
  outline counts unique rows (towers share the row).
- **Size.** +1.1 MB of tiles (294.8 MB in all).

### Far views: buildings and street blocks, no squares (place-blocks 6, place-lite-tiles 5, place-far-lod 1; 2026-10-23)

Owner, 2026-10-23: "Do 13 and 14" (issue https://github.com/danbri/londat/issues/13 : from 20 km a town read as a lattice
of tiles in the UK and in London; Berlin showed no 3D blocks at 20 km). Module functions `streetBlocks`, `farKeep`
(`cwplans/tools/place-lite.mjs`), `farLod` (`place-lod.mjs`); config `place.lite.far` (uk-lite.js), `place.blocks.far`
(london.js), `place.city.blocks_from_m` (default 25 km); command `build-place-tiles.mjs far-lod --region <id> [--out]`;
test `docklands/test/far-check.mjs` (far views measured: tiles fetched and their bytes, tiles drawn by level, frame and
place triangles, calls, submit and frame interval, heap, describeView counts, a screenshot each). Views (live after the
merges): London https://danbri.github.io/londat/docklands/?ll=51.4950,-0.1276,20000&ht=0,45 , Manchester
https://danbri.github.io/londat/docklands/?ll=53.4794,-2.2453,20000&ht=0,45 , Berlin
https://danbri.github.io/londat/docklands/?ll=52.5100,13.4000,20000&ht=0,45 .

- **Measure first, three options** (numbers in issue #13 and the table below): (a) the leaves (one box a building) drawn
  out to about 25 km (only the geometric errors change: 0 bytes); (b) thinned real buildings at the coarse levels, one
  box each at its true position, kept by a seen-size rule; (c) street blocks: adjacent buildings merged into one oriented
  box, then the same rule. A trial build takes `--trial <json>` (top-level keys of place.lite / place.blocks, recorded in
  the activity parameters); option (a) is a copy of tileset.json (and the lite set's tilesets/) with other errors.
- **Rule (option c, built).** `streetBlocks`: per leaf cell, buildings whose oriented boxes come within `gap_m` 5 m (the
  largest gap between their projections on the four edge normals) and whose heights differ by at most max(3 m, 35 % of the
  taller) are one group (union-find over a 40 m grid); a group is one box at its grain (the tighter of two candidate
  angles: the area-weighted mean of 4 x the members' angles, and the largest member's angle), cut in two at the area
  median along its long side while the members fill less than `fill_min` 0.4 of it; the box keeps the summed footprint
  (sides x sqrt(fill) about its centre), the area-weighted mean height, the class and height source of its largest
  member, and n. A terrace of houses becomes one long block; a tower of another height stays alone. `farKeep`: a level
  draws the blocks whose seen size sqrt(area) x max(sqrt(area), height) is at least `min_m2` = (far end of the level's
  range / 1462 m)^2, about one device pixel squared on a phone held upright (K 731 CSS px, 2 device px a CSS px), so a
  thin tower stays where a house of its footprint goes. UK: 178 / 712 / 2,850 / 11,400 m2 at levels 10 / 9 / 8 / 7 (drawn
  to about 19.5 / 39 / 78 km and beyond); London: 307 / 1,220 / 4,870 m2 at levels 12 / 11 / 10 (25.6 / 51 / about 100 km).
  The blocks are made once per leaf cell and thinned by each coarser level (landmarks of the lite set join as their own
  boxes and are left out of a level that draws them as its own box; London's tall or big buildings stay single for the
  same reason).
- **Layout.** Compact kind `blocks` (cwplans-boxes-1, 8 bytes a box; class bit and height source of the largest member).
  Reader: `compactInto` treats it as buildings (class 2 + bit); card "Building or street block"; describeView `far_blocks`,
  `far_left_out` (glb `extras.blocks.far_left_out`: buildings too small for that level), `mass_buildings` (the buildings the
  blocks stand for); text "farther N buildings and street blocks at their true positions standing for M buildings".
- **City tiers (Berlin, Stuttgart, Dagstuhl, Dublin, León, Sarajevo).** Their first block level (13: buildings of 600 m2 or
  18 m as boxes) was drawn only within about 12 km (level-12 geometricError 404.9 m x 731 / 24); no blocks at 20 km.
  `farLod`: every node below the block level that meets the city box and has children gets geometricError >=
  25,000 x 24 / 731 = 820.8 m (Berlin 153 level-12 nodes, Dublin 70, Dagstuhl 30, Stuttgart 28, León 12, Sarajevo 10);
  the same term is in place-lod's `errOf` (`blocks_from_m`), so a rebuild gives the same tileset. Applied to the built
  tilesets as operation place-far-lod 1 (the raw inputs of those places are not on disk; Berlin's LoD2 parse takes an hour).
  It is the thinning already built (level 13 holds the big and tall buildings only), drawn farther.
- **Sizes.** London 47.87 MB of tiles (squares 47.2; thinned 47.03), 48.79 MB in all. UK lite 306.1 MB of tiles (squares
  275.8; thinned 290.4), 324.07 MB in all (324.57 MB with issue #14); docklandia 724 MB in all (under 950). The leaves are
  byte for byte the same.
- **Measured** (390 x 844 @2, software WebGL (SwiftShader), deep links ht=0,45 at noon; frame interval in software is
  slow, the ratios count): see the table in issue #13; summary: London 20 km frame triangles 0.84 M (squares) / 3.04 M
  (leaves to 25 km) / 0.98 M (thinned) / 1.19 M (street blocks); Manchester 20 km 0.54 / 5.40 / 1.33 / 2.13 M. Draw calls
  stay 107 to 343. Option (a) costs 3 to 10 times the triangles at 10 to 20 km and still shows squares beyond 25 km.
- **Screenshots, verdicts** (scratch folder of the session; before -> after): London 20 km lattice of turned squares ->
  scattered buildings and blocks on the imagery, no grid; 50 km dotted grid over all London -> no grid in London (UK lite
  squares outside it before its rebuild); Manchester 20 km squares -> blocks; Berlin 20 km no blocks -> city blocks.
- **Traps.** A tileset written by place-lod keeps its own errors: changing them needs the farLod rule in both the build
  (`errOf`) and the post-step, or a rebuild undoes it. `git apply --unidiff-zero` of one hunk of a file whose other hunks
  are not applied puts it at the old line number (the far block landed after `services:`; check the config with an import
  before a build). The test web server (`python3 -m http.server`) stops at the background limit (2 hours): runs after
  that fail with a navigation error; restart it and rerun. `r.body()` of a Playwright response misses some answers: count
  bytes by Content-Length. The far-check settle loop needs several settled frames: at 3 to 9 s a frame in software, keep
  it short (4 frames).
- **Fill rule (place-blocks 7, place-lite-tiles 7, place-lod 4, place-far-outlines 1; coordinator, 2026-10-23).** "The
  Tempelhof airport terminal ... is drawn as one huge solid dark oriented box that fills the whole inside of its arc
  (about 1 km x 400 m)". Cause: a coarse level drew a tall or big building as its ORIENTED BOUNDING BOX (blockTile
  `obbOf`, and place-lod's first city block level, where every building was a box): a curved, U- or L-shaped footprint
  becomes a slab much bigger than the building. Rule now: an own box only when the footprint fills at least 0.7 of its
  oriented box (`far.box_fill`, place-lod `far_box_fill`); else the outline simplified at 4 m (`far.simplify_m`; a lite
  landmark keeps its row and card). Street blocks: cut until their buildings fill 0.7 of the box (`far.fill_min`, was 0.4).
  Counts: London coarse outlines 1,672 / 291 / 82 at levels 12 / 11 / 10, street blocks 716,290 (were 459,303), tiles
  49.34 MB (+1.47); UK lite landmark outlines 1,130 / 364 / 62 / 6 at levels 10 / 9 / 8 / 7, tiles 304.3 MB (smaller
  blocks: fewer pass the seen-size rule), 322.38 MB in all. Built city tiers (raw inputs gone): `build-place-tiles.mjs
  far-outlines --region <id> [--out]` (module `place-far-outlines.mjs`) replaces each level-13 box whose building (the
  level-14 outline of the same height whose centroid lies in the box + 2 m; transforms Y2Z^-1 . child transform . Y2Z)
  fills less than 0.7 of it by that outline, as a new float-position node; the glb is repacked (unused views dropped).
  Replaced: Berlin 19,626 of 81,387 (+11.2 MB), Stuttgart 2,015 of 10,737 (+1.5), Dublin 2,860 of 11,694 (+2.2), Dagstuhl 90
  of 476, León 815 of 3,479, Sarajevo 422 of 2,295; counts in each set's provenance/far-outlines-counts.json and glb
  `extras.blocks.far_outlines`. docklandia about 744 MB in all.
  Screenshots: Tempelhof 10 km slab -> the curved terminal; 3 km the curved outline; 20 km no slab; Wembley 10 km the round
  stadium. Lesson: a box that stands for a building must not cover much more ground than the building; check the fill
  (footprint / oriented box) before using an oriented box at any level. Trap: `set-london.sh` (the measuring script)
  replaces the London folder with a saved variant, so rebuild (deterministic, 4 minutes) after using it.
- **Open.** The seen-size rule hides small houses between 5 and 20 km on purpose (they are under one device pixel); a
  denser far texture could come from the imagery, not geometry. Berlin and the other city tiers still have no blocks
  beyond 25 km (level 12 holds terrain only).

### The UK lite set: spires and towers drawn by their shape; structures (place-lite-landmark-heights 2, place-lite-structures 1, place-lite-tiles 6; 2026-10-23)

Owner, 2026-10-23: "Do 13 and 14" (issue https://github.com/danbri/londat/issues/14 : spires and towers were straight
columns from the ground). Module `cwplans/tools/roof-caps.mjs` (cap kinds and profiles, shared with
build-place-landmarks.mjs: Sarajevo's and Dublin's domes and onions use the same numbers), `place-lite-heights.mjs`
(`osmPartShapes`, `partCap`, `partBases`, `structureRows`), `place-blocks.mjs` blockTile `prism(..., cap)`. Views:
Salisbury https://danbri.github.io/londat/docklands/?ll=51.0651,-1.7973,700&ht=200,60 , Lincoln
https://danbri.github.io/londat/docklands/?ll=53.2343,-0.5361,700&ht=200,60 , York Minster
https://danbri.github.io/londat/docklands/?ll=53.9623,-1.0819,700&ht=200,60 , Durham
https://danbri.github.io/londat/docklands/?ll=54.7735,-1.5765,700&ht=200,60 , the Angel of the North
https://danbri.github.io/londat/docklands/?ll=54.9141,-1.5897,400&ht=200,70 .

- **Shape of a part.** Walls start at the part's `min_height` when something holds it up (`partBases`: the body reaches it,
  or a part already standing whose box meets its box reaches it, within 1 m; parts in order of min_height), else at the
  ground (a part mapped high with nothing mapped under it). A pointed roof (`roof:shape` pyramidal, cone, conical, spire;
  `building:part=spire`) is a pyramid over the simplified outline to one apex at the centroid (an octagonal outline gives
  an octagonal spire; a round one a cone); a dome or onion the shared profile (quarter circle in 5 steps; onion bulging
  to 1.12). Cap height: `roof:height`, the whole part for `building:part=spire`, else min(0.25 x height, 8 m) (the rule of
  the landmark sets). Wikidata spires (P2048 above the parts) are pyramids from the tallest part's top. Caps are lead
  grey (CAP_COLOURS), walls the set's colour. Coarse levels keep boxes (towers as own boxes when tall).
- **Inputs.** Overture building_part with `roof_height` (fetched again, 26,690 parts); the OSM `roof:shape` and
  `building:part` of the UK's parts by one QLever query (2,738 rows; Overture's schema has no cone and no part kind; 4
  `building:part=spire` and 99 cones in the UK); the OSM tag wins over Overture's roof_shape.
- **Counts.** 2,700 parts drawn for 490 landmarks: pointed caps 445, domes 118, onions 16, standing on their min_height
  599. Highest point against published heights (README table): Salisbury 123 m (spire 69 to 123 m: 0 %), Lincoln 80 m
  (-3.6 % of 83), Durham 66 m (0 %), Liverpool 100 m (-1 %), Blackpool Tower 158 m, Angel of the North 20 m; York Minster
  63 m (-12.5 % of 72: OSM maps the central tower part at 54 m with a flat roof, the 63 m are the west towers' pinnacles;
  no Wikidata P2048: an OSM fault, listed, not patched; lite-check reports it as KNOWN).
- **Structures that are not OSM buildings** (place-lite-structures 1, `structureRows`): one QLever query (kinds of
  place.lite.structures, not tagged building, with wikidata or wikipedia or a name and a height; geometry as WKT; 4,522
  rows) and one Wikidata query for their heights (201 statements for 4,028 items). Landmark rule: wikidata or wikipedia,
  or a name and 25 m. Height: OSM height, else Wikidata P2048; drawn from 10 m: its OSM outline, else a shape at its node
  by kind (STRUCTURE_SHAPES: sides and half width as a share of the height, clamped; an obelisk ends in a point). 329
  drawn (lighthouses 104, towers 100, masts 98, chimneys 20, artworks 13, monuments 12, memorials 9, obelisks 5), 3,581
  landmarks by the rule without any height (not drawn, counted). Castle areas (historic=castle with wikidata, not
  buildings): 315 site rows (search and card "a site: its buildings are drawn as themselves"), not drawn. Rows join the
  shards of their part (owner polygon rule; 12 in London left to London). 83,428 landmark rows (was 82,784).
- **Size.** +0.4 MB (306.5 MB of tiles).
- **Trap.** A python patch that writes `' + GH + '` inside a template literal prints it literally: use `${GH}` there.
- **Open.** York Minster's central tower (OSM data); domes of a whole outline (not a part) stay flat in the lite set;
  structures without a height (3,581) are not drawn; the Angel of the North is drawn as its OSM outline area (its wings
  are not modelled).

## Three.js port: German places (2026-10-22)

Owner, 2026-10-22: "I'll like to add some information (bulk data in docklandia repo pls.) for more cities and countries.
... Germany: Berlin and Stuttgart. Also ... Schloss Dagstuhl – Leibniz Center for Informatics in Wadern, Saarland, let's
add that too and surrounding locale." Three places of the usual kind (core, city blocks, 35 km surroundings), region
configs `docklands/geo/regions/berlin.js`, `stuttgart.js`, `dagstuhl.js` (Europe/Berlin, de-DE), tool
`build-place-tiles.mjs --region <id> --out <docklandia clone>/data/de/<id>`, new library `cwplans/tools/place-lod2.mjs`
(test `cwplans/tools/test/place-lod2.test.mjs`). Bulky sets in https://github.com/danbri/docklandia `data/de/<id>/`
(served at https://danbri.github.io/docklandia/data/de/<id>/); index entry, region config and greens stay in londat.
Views (after the merges): Mitte https://danbri.github.io/londat/docklands/?ll=52.5170,13.3940,1500&ht=80,55 , Berlin
https://danbri.github.io/londat/docklands/?ll=52.5100,13.4000,20000&ht=0,45 , Stuttgart valley
https://danbri.github.io/londat/docklands/?ll=48.7784,9.1797,3000&ht=200,50 , Schloss Dagstuhl
https://danbri.github.io/londat/docklands/?ll=49.5307,6.8986,600&ht=20,60 , Wadern area
https://danbri.github.io/londat/docklands/?ll=49.5500,6.9000,10000&ht=0,45 .

- **Any place to another repository.** `place.outRepo`, `outPath`, `tileBase` (as uk-lite) now work for a place of the
  usual kind (`EXTOUT` in the tool): log paths `docklandia:data/de/<id>/...`, the index entry with `tileBase` and absolute
  URLs, the README generated in the set's folder with GitHub links into docklandia. Always pass `--out` (the default
  path is the main checkout's sibling, wrong from a worktree). `writeReadmes` skips a set in another repository unless
  this run builds it.
- **Generic options added** (no locale constant in the tool): `place.core_bbox` (a core box instead of the square:
  Berlin Mitte 3.3 x 2.4 km, Stuttgart the valley 3.4 x 4.4 km with the Fernsehturm, Dagstuhl Wadern to Wadrill 4.8 x
  8.6 km); `place.surround.dem` (an adapter for the surroundings' terrain when the core's DEM covers the city only);
  `dem.open_px` (a morphological opening of the grid, min then max over (2r+1)^2 cells, in place-tiles and place-lod: it
  takes roofs and small groves out of the Copernicus GLO-30 SURFACE model and keeps slopes; Berlin and Stuttgart 3,
  Dagstuhl 2); `place.surround.ndjson: ['buildings']` (Overture answers of a city of 900,000 buildings as NDJSON: one
  JSON string cannot hold them); `place.greens.wood_m` (the rule-tree spacing in woods: 6.5 m gave 330,720 trees, 20 MB,
  in Dagstuhl's Hunsrück woods; now 25 m there, 12 m in Berlin and Stuttgart); `place.views` (README and index).
- **Official LoD2 in Berlin** (Geoportal Berlin, dl-de/zero-2.0, adapter `de-be-lod2`, kind `citygml-lod2-atom`): the
  ATOM feed https://gdi.berlin.de/data/a_lod2/atom/0.atom lists 1 x 1 km zips (one CityGML 1.0 file, AdV profile, about
  6 MB zipped, 50 MB XML, EPSG:25833, DHHN2016). `place-lod2.mjs parseLod2` splits by `core:cityObjectMember`, takes each
  building and each `bldg:BuildingPart` as a unit (function, roofType, measuredHeight, the largest GroundSurface as the
  footprint, and in the core every WallSurface and RoofSurface polygon), by regex (0.9 s a tile). 925 tiles meet Land
  Berlin's box: 1,028,063 parts in about 60 minutes, each zip deleted after its parse (9 core zips kept, 54 MB).
  - Core (place-tiles v6, input `lod2-core`): the LoD2 polygons are drawn as they are (triangulated in their own plane,
    `triangulatePolygon`), the bottom of the walls taken to the DEM minus 0.5 m. An OSM outline that holds a LoD2
    centroid, or whose centroid is in a LoD2 footprint, is not drawn and names the LoD2 buildings in it (name, address,
    Wikidata, OSM id on the first, `parent` on the others; search shows one result per parent). Mitte: 8,419 LoD2
    buildings (17,896 units), 7,028 OSM buildings covered, 244 OSM buildings still drawn (not in the model), 653 named.
    Rows: `height_source` "lod2" (grey in the Map look: `MEASURED` in place-look.js), roof from the ALKIS roof type
    (`ROOF_TYPE`), kind from the ALKIS function (`kindOfFunction`).
  - Heights (place-heights v5, place-city-heights v3): a national MEASURED height (parts with `h`) comes after OSM height
    and before OSM levels: the area-weighted median of the parts whose centroid is in the outline, else the part whose
    footprint holds the outline's centroid. City: lod2 441,635 of 814,713 buildings (Overture/Microsoft 135,163, GHSL
    79,322, OSM levels 46,148).
  - Seen: the Reichstag has no dome in LoD2 (generalised standard roofs: "other"); the Fernsehturm is 253.5 m there
    (OSM height 368 m includes the antenna); several LoD2 buildings per OSM building (the Reichstag: 4).
- **Berlin DGM1** (adapter `de-be-dgm1`, DEM kind `xyz-zip-tiles`): 2 x 2 km zips of XYZ text (1 m cells), resampled
  (nearest) to about 4 m over the core. Same datum family as the LoD2 z, so walls meet the ground.
- **Trap: sliced strings.** The parser's ids are `match()` slices of the 50 MB file string: kept in the parts array they
  kept every file alive (3.3 GB after 200 tiles). A JSON round trip per tile copies them (fetchLod2).
- **Not reached, left out (for the owner):** LGL Baden-Württemberg (opengeodata.lgl-bw.de, www.lgl-bw.de,
  owsproxy.lgl-bw.de: every connection reset by the egress proxy on 2026-10-22; LoD2 and DGM1 are dl-de/by-2.0 there);
  Saarland LVGL LoD2 (INSPIRE WFS bu-core3d with the full geometry, dl-de/by-2.0, "© GeoBasis DE/LVGL-SL (Jahr)"): any
  BBOX query answers a server fault (`failed to load summary ... postgis-3.index.bc`), the OGC API too; unfiltered paging
  works but is the whole Land. Both are open licences: retry later, adapters `de-bw-lgl`, `de-sl-lvgl` hold the status.
  So Stuttgart and Dagstuhl use OSM + Overture (heights there are Microsoft ML heights via Overture, ODbL) + GHSL and
  Copernicus GLO-30 (opened).
- **Named sites** (place-select-osm v4, all places): a named area that is not a building, water, green or paved
  (amenity, tourism, historic, office, leisure, craft) becomes a named point (search) and the `site` of the buildings
  whose centroid it holds (features field 16, card row "Site"). Dagstuhl: the OSM area way 95917683
  (research_institute "Leibniz-Zentrum für Informatik", Wikidata Q879857) gives the castle (way 81517428 parts, Wikidata
  Q876507), the new building and the guest houses their site; search "Dagstuhl" finds the place, the castle and the
  village.
- **World base round the new testbeds:** `build-world-base.mjs fetch|build --add --regions
  docklands,leon,sarajevo,berlin,stuttgart,dagstuhl` keeps the tiles already built and adds 517 imagery tiles (Sentinel-2
  2016) and 445 height tiles (GLO-90): 1,949 + 893 tiles, 42.7 MB (was 28.9 MB). Germany has no national skeleton:
  the world-detail set (Natural Earth 1:10m, GeoNames) gives roads and names; the places' surroundings give the rest.
- **Sizes** (docklandia, 301 MB): Berlin 192.4 MB (core 36 tiles 23.7, city 2,209 tiles 133.4 with 658,671 blocks,
  surroundings 886 tiles 27.7, tileset.json 1.4, features 1.7, README 1.36: 925 zip hashes); Stuttgart 66.3 (core 63
  tiles 18.9, city 519 tiles 31.1, surroundings 6.7, features 3.2: 21,124 core buildings); Dagstuhl 42.1 (core 168 tiles
  14.3, city 12.4, surroundings 11.6). Greens in londat: Berlin 0.6, Stuttgart 1.7, Dagstuhl 1.4 MB.
- **Tests.** `place-check.mjs --place berlin|stuttgart|dagstuhl --placedir docklands/test/out/de/<id>/` (a symlink in the
  ignored out folder to the docklandia clone's `data/de`): the page gets `?placebase=` for every local German set (the
  search reads every place's features, and the live sets do not exist before the docklandia merge: 404 otherwise). New
  checks: a named building's card (`C.card`: Reichstagsgebäude "lod2", Schloss Dagstuhl "Leibniz"); the close view now
  waits until the tile tree settles; the centre tap tries five columns. `globe-check.mjs --extra '&placebase=...'`.
- **Merge order:** docklandia (branch places-de) first, then londat; else the index entries give 404s on the live site.
- **Open.** LoD2 for Stuttgart (LGL) and Saarland (LVGL) when reachable; Stuttgart's features.json is 3.2 MB (loaded at
  150 km); the Berlin city tier (133 MB) is the largest set but under the 350 MB the coordinator set for the three.

## Three.js port: places look like the model (2026-10-22)

Owner, 2026-10-22: "why do Leon and Sarajevo look so different to London?" Cause: `globe/places.js` drew the places with
plain materials of its own (a vertex colour or one block colour, MeshBasic, lit only by the globe's sun); the London model
is drawn by `main.js` with the facade program (`materials.js` buildingMaterial: Realistic look, Map window grid, Night
windows by use and hour), the light rig and day sky of `sky3.js`, trees (`layers/trees.js`), water, shadows and the
styles. Now the places use the same parts, rendered live (Architecture rule 6: the tiles are unchanged; colours, windows,
light, water and trees are made in the page for the time and the style). Files: `docklands/globe/place-look.js` (new),
`places.js`, `materials.js` (placeBuildingMaterial, `nightClock(t, timeZone)`, `facadeCommon(S)`, `nightNew/nightOld(K, V)`),
`sky3.js` (horizonAt, moonPhase, lightRig, makeSkyMesh), `water.js` (waveNoiseTex), `layers/trees.js` (exports shapes and
`season(cal, bloom, day)`), `styles.js` (paintGraph, globeRender), `globe/globe.js` (one line: Painted), the region configs
(`place.look`, `place.greens`), the tool `cwplans/tools/build-place-greens.mjs` and its data `places/<id>/greens/`, the test
`docklands/test/place-look-check.mjs`. Views: León https://danbri.github.io/londat/docklands/?ll=42.59732,-5.56654,1500&ht=0,55 ,
Sarajevo https://danbri.github.io/londat/docklands/?ll=43.85966,18.43113,1500&ht=0,55 ; add `&t=2026-10-12T22:00` for Night.

- **One program, other inputs.** The model's buildings carry per-vertex `col`, `uw` (metres along the wall, < 0 on
  roofs) and `gk`. The place tiles share wall vertices between faces and have no `uw`, so `placeBuildingMaterial` takes
  the face normal in the tile frame (`cross(dFdx(positionLocal), dFdy(positionLocal))`): wall where |n.y| < 0.42, `uw` =
  the position along the wall's horizontal tangent, the height = the tile's local y + `PLACE_OFF` (400 m, so the top
  stays under 999 in `gk.w`). The rest is the model's code: `facadeCommon`, `lookWall`, the Map grid, `nightNew`.
- **Per vertex, at activation** (`place-look.js` buildingAttrs; core tiles): `col` = the Realistic colour and code (alpha
  132 + style x 8 + shopfront x 4 + storey class, as `materials.json`), `mcol` = the Map look colour (alpha 0), `gk`
  (centre, base, 1000 x night use + top, from the building's own vertices). The tile's default colours
  (build-place-tiles.mjs WALL 214,203,182; ROOF 168,120,96 and 150,146,140) mark vertices without an OSM colour: those
  get a material drawn by the region's weights; OSM `building:colour` / `roof:colour` stay. City blocks: the same per
  instance (InstancedBufferAttribute on the InstancedMesh, read by name with `attribute()`) or per vertex (outlines, by
  `extras.blocks.outlines.tri_end`), plus `rcol` (the flat top's colour).
- **Facts of a building** (features.json kind, height, levels, roof, height source; points within half the footprint's
  side): the style by the rules of `tools/build-materials.mjs` (house to 12 m, flats to 21 m, estate, office, curtain wall
  for offices from 35 m, shed, civic kinds), the storey class from the levels (`LOOK_BAY`), a shopfront where a shop or
  amenity point is inside (not hotels or offices), the night use (homes 1, offices 2, hotels 3, from the kind or a hotel /
  office point). City blocks have no kind: style by height and footprint.
- **Region weights, not constants.** `place.look` in `geo/regions/leon.js` and `sarajevo.js`: wall weights by style over
  generic materials (`WALLS` in place-look.js: renders, stone, bricks, concrete, glass, metal, timber) and roof weights
  (`ROOFS`); without a block, neutral weights (`DEF_LOOK`). Stated assumptions, not data. The Map look keeps the model's
  legend: grey (#b9bec4) for a measured height (OSM height, Overture, Microsoft), amber (#e0b25a) for a height from floors
  or a model, so León and Sarajevo are almost all amber (Catastro floors, OSM levels, GHSL).
- **Light and clock of the place.** A sun, a moon and a hemisphere fill in the globe scene, from `lightRig(S, M, phase,
  null)` (the numbers of Sky3.applyLight) with `S`, `M` by `horizonAt` at the place's centre for the page clock; the sun's
  direction is the globe's `U.sun`. Night: `V.night` = clamp((-sun altitude - 2) / 6) (main.js U.night's rule), windows by
  the place's local hour (`nightClock(t, timeZone)`), seasons by the day of the year in its zone. The lights stay in the
  scene with intensity 0 when no place is near: a light that comes and goes changes the key of every lit program, and all
  compile again (1 to 4 s each in software rendering).
- **Sky.** `makeSkyMesh()` (the model's calibrated SkyMesh) round the eye under 20 km by day, drawn after the opaque meshes
  with the depth test on (SkyMesh puts its vertices on the far plane), so its scattering runs only on empty pixels. The
  model draws its sky first over the whole frame (depth test off): a full-screen pass in software rendering. Not tried on
  the model.
- **Day and night materials.** An `If` on the night uniform round the window program still cost about a quarter of the
  frame by day in SwiftShader (both sides of a branch run on its SIMD lanes). So two materials, with and without
  `emissiveNode`; place-look's frame swaps them when the place's night begins or ends (both compiled at the warm-up). The
  model's buildingMaterial still multiplies its windows by U.night (the same split could speed London by day). Also
  measured and dropped: a "far wall" branch (the wall's mean colour when a window cell is under half a pixel): no gain in
  software (divergent quads run both sides).
- **Water** (`greens.json`, below): the polygons clipped to each core cell (Sutherland-Hodgman), triangulated in the tile
  frame (`THREE.ShapeUtils`), bisected on the longest edge until no edge is over 9 m, each vertex 0.35 m over the tile's
  own ground grid (bilinear on its (G + 1)^2 ground vertices: the surface of the ground mesh), drawn 1.5 m nearer in depth
  (log depth of viewZ + 1.5). Material: the model's wave bands (`band`, `BANDS`, `waveNoiseTex`), fresnel, the sun's glint by
  low roughness, the sky by fresnel; no mirror on the globe. First tries: a flat sheet at the lowest ground of the outline
  + 0.3 m showed as blue patches under the DEM; a 4-way split made 4^8 triangles of one long river triangle (seconds of
  main-thread work in a fly-in).
- **Trees**: per core tile, InstancedMeshes of the model's crown shapes, trunks and far forms (`layers/trees.js` shapes,
  `season` with the place's day, `tree-species.js` PROFILES); the level of each tile by the size on screen of its
  90th-percentile tree: at least `LOD.px` (32) near, at least `PX_HIDE` (2) far forms, else hidden. No twig crowns and no
  specks yet. Water and trees are built in a queue, a few a frame within 8 ms (as places.js activates its tiles).
- **Ground**: the ground tiles are MeshStandard (roughness 1, as the model's terrain) near the camera, the texture toned
  to the model's ground (x 0.3 linear: the beige 0.72 to about 0.40 sRGB; pale grey street pixels to asphalt), and the
  old globe light (emissive) from 4 to 12 km, so the surroundings still meet the world terrain. Measured on one page: the
  lit ground costs the same as the old one.
- **Styles**: Realistic follows Look > Realistic buildings (`#look`; `?look=0`); pixel art (styles.js): the nearest of the
  33 colours of `data/pixel-palette.json`, flat, no windows, no night; Painted: `styles.js` globeRender paints the globe's
  frame with the model's paint graph (`paintGraph` over a pass of the globe scene; logarithmic depth through
  `logarithmicDepthToViewZ`; no data-layer mask); globe.js asks for it when it draws to the screen. Line drawing and Vector
  CRT do not reach the globe.
- **Shadows** (when the model's are on: Look > Shadows, WebGPU by default): the place's sun casts a 2048 shadow map over a
  box of +-max(400, min(3000, 1.6 x eye height)) m round the orbit target, by day, eye under 6 km. Every place material's
  depthNode is `select(orthographic camera, depth, log depth)`: the shadow pass uses the material's depthNode.
- **Text and machine interface**: `G.placeLook()` (look, night, sun and moon altitude, the windows' shares, lights, sky,
  shadows, trees drawn near and far, water by name, the greens counts), `describeView` ("Drawn as the model: Realistic
  ..., N trees drawn, water: Miljacka ..."), `placesDescribe()[i].look`.
- **Water and trees data**: `node cwplans/tools/build-place-greens.mjs --region <id>`: OSM API map.json of the core area
  (and `relation/<id>/full` for water, wood and park multipolygons that leave it; Overpass was down), one dataflow
  operation `place-greens` (greens/log.json, README.md made from the log); `places/greens.json` lists the places that have
  one (no 404 for a place without). Trees: OSM natural=tree, tree rows every 8 m, and by rule in woods (6.5 m) and in
  leisure=park / garden without mapped trees (15 m); grass and meadow get none; species from the taxon, the leaf type,
  else the region's mix (`place.greens.mix`) by setting. León: 2,280 trees (936 mapped, 1,344 by rule), 38 water polygons
  (the Bernesga, fountains); Sarajevo: 8,274 (189 mapped, 8,085 by rule: the woods of Trebević inside the area), 3 (the
  Miljacka). Registered (`osm-api-place-greens-<id>`, pipeline activity `place-greens`).
- **Measured** (`place-perf.mjs --layers none`, 390 x 844 @2, software WebGL 2; main and the branch served side by side
  and run one after the other):
  | measure (León / Sarajevo) | main | this branch |
  |---|---|---|
  | cold fly-in, long tasks (max) | 1,055 / 1,169 ms (797 / 790) | 1,940 / 1,284 ms (1,585 / 938): more programs at the warm-up |
  | second fly-in, long tasks (max) | 1,795 / 1,778 ms (1,531 / 1,513) | 1,429 / 2,481 ms (779 / 1,608) |
  | still view 1.5 km: frame interval, calls, triangles | 937 / 820 ms; 191 / 155; 409,118 / 363,916 | 1,637 / 1,564 ms; 207 / 167; 420,789 / 408,698 |
  | still view 6 km: frame interval | 962 / 1,057 ms | 1,445 / 1,423 ms |
  | still view 30 km: frame interval | 887 / 865 ms | 939 / 919 ms |
  | JS heap (1.5 km) | 299 / 306 MB | 324 / 321 MB |

  Read: near views cost 1.5 to 1.9 x in software rendering: the facade program and the PBR light per pixel, the same cost
  as the model's buildings (London's cw view takes 7 to 14 s a frame in the same software renderer). On one page (A/B of
  materials through `G.placesDebug`, the buildings only; 1.5 km view of León): the day material (facade colour and PBR
  light, no window lights) 1.32 x the old material, the colour program without light 1.16 x, the light with a flat colour
  1.06 x, the night material by day 1.56 x (the reason for the split); the ground's lit material costs the same as the
  old one; water and trees about nothing; the sky after the opaque meshes about nothing. Before the fixes (instCap, day material, sky,
  water bisection): 2.3 to 4 x near and 10 s of long tasks in a second fly-in. A real phone was not measured.
- **Remaining differences**: no street lamps or aviation lights (the model's nightlights layer), no stars or moon disc on
  the globe, no weather (cloud, haze) of the place, no water mirror, no photo facades or crowns; the Map look almost all
  amber (heights from floors); the city tier's 256 px ground textures beside the core's 512 px; water as sheets 0.35 m over
  the DEM (a river in a walled channel shows at street level); trees placed by rule.
- **Traps.** A light made visible or invisible recompiles every lit program (keep it; set intensity 0).
  `THREE.Color.set('#hex')` converts to linear: parse the hex for an sRGB uniform. The `#look` box is unchecked in the
  HTML until main.js's deferred start sets it: follow it only once `__docklands3.ready` or after a change event. Other
  agents' headless runs on the same machine (load 13 on 4 cores) swung frame times 2x: compare variants on one page,
  alternated: swap the place meshes' materials (the old ones in `G.placesDebug`), draw with `G.frame(now, true)` and a
  1-pixel `gl.readPixels` after each frame (so the time includes the GPU work), median of rounds.

## Three.js port: level of detail and the hand-over (2026-10-18)

Owner, 2026-10-14: "pls make sure we make appropriate use of threejs lod support for everything"; "zooming out there is an
overly abrupt switch to planetary geography - can we make that smoother?"; Home from orbit on the iPhone "started to zoom
in then said it was starting 3D mode ... almost like the rendering crashed and rebooted". Steps 1 and 2 of the LOD plan
(activity log, 2026-10-14) are done; step 3 (trees by cell) since 2026-10-20 and step 4 (the model cells: buildings, terrain,
greens, roads and rail by 1 km cell and level) since 2026-10-21: sections "trees by cell" and "model cells" below.

- **One rule for every layer** (main.js `LOD`, `ctx.lod`): an object whose size (m) would cover fewer than `LOD.px` (32) CSS
  pixels shows its cheap stand-in. `ctx.lod.dist(size, px)` is that distance for the window height and lens now (so it
  follows a resize or a photo lens). `?lod=0` turns all of it off, for a before/after on the same code.
- **THREE.LOD for separate objects**, always with `autoUpdate = false` and `lod.update(camera)` from our own frame code:
  the renderer's automatic update also runs in the shadow pass with the light's camera and can leave the wrong level
  visible. In r186 `lod.levels` is read-only (assigning it throws "Cannot assign to read only property 'levels'"): splice
  it. After removing a level set `levels[0].object.visible = true` (an update with one level does nothing, and the near
  level may have been left hidden). `getCurrentLevel()` gives the level for stats.
  - Aircraft (layers/planes.js): the body, gear, propeller discs and rotors in level 0; `planes-models.js standIn(T)` (boxes:
    fuselage, wing, fin, tailplane; 36 to 60 triangles against 1,500 to 4,000 in up to 10 meshes) in level 1, size =
    max(length, span). The lamps stay outside the LOD: a beacon or strobe shows at any distance.
  - Detailed building models (main.js `loadModels`): each glTF is a LOD; level 1 (80 px) is the plain block of its model
    buildings, made by `buildBuildings({ only })` with the tiles' look (rebuilt in `rebuildBuildings`). Pass `skip: null`:
    `buildOpts.skip` (layers/model.js) holds exactly those buildings, so the block came out empty.
  - Berthed vessels (layers/piers.js): HMS Belfast and the others; level 1 = two grey blocks. Taps still test the full
    model mesh (`s.m`); position and rotation are on `s.lod`.
- **Instanced swap for the boats** (moored-boats.js, layers/ships.js): THREE.LOD does not work per instance. Each boat whose
  length covers fewer than 32 px goes into its model's stand-in InstancedMesh (`boats-models.js farMesh(model)`, made on
  first need) instead of the model's mesh, with the same instance matrix and paint: a hull block with a pointed bow, a cabin
  block, and the mast where the model has one. A first version shared one unit block for all models (fewer draw calls), but
  the marina yachts lost their masts at Limehouse (`?view=limehouse`): the mast is what shows from afar. Keep it per model.
- **The hand-over cross-fade** (globe.js `crossFade`): at each mode change the old mode draws its last frame once more
  (same camera: the hand-over converts it exactly; the model through `H.renderModel()` = `pipe.render()`), a 2D canvas over
  the 3D canvas copies it in the same task (a WebGL or WebGPU canvas keeps its picture until the task ends), and it fades
  out in 500 ms (`ease-in-out`). Size: CSS pixels (1.3 MB at 390 x 844), shrunk to 1 x 1 when the fade ends. None with
  prefers-reduced-motion, during the boot screen, or `?fade=0`. Zoom out keeps the eye: the model first zooms to its limit
  (zoomTarget clamps; zoomAbout now scales to exactly `NV.DMAX`), and the globe takes that orbit (the old `x 1.12` jump is
  gone; the range is raised only to 1.03 x 36 km so it does not hand back at once).
- **Memory at the return to the model**: `freeModel` (3 s on the globe) gives back 68 meshes, 4.4 M vertices. They used to
  come back all in the first model frame: +153 MB of GPU memory in one frame at 390 x 844 @2 (`renderer.info.memory`).
  Now `reupStart` hides them (`layers.mask = 0`, the old mask kept in `userData.reupMask`, so layer code that sets
  `visible` is not disturbed), and `stepReup` (called from `G.background`) brings back 600,000 vertices every second model
  frame; on an upload frame the globe background target is not redrawn (it keeps its last picture). Measured at 390 x 844
  @2 (software WebGL 2, `lod-memory.mjs`), model at cw, out to the world, 4.5 s on the globe, Home: largest rise of GPU
  memory in one frame 113 to 153 MB before, 33.9 MB after; peak during the return 303 to 342 MB before, 230 MB after
  (262 MB until all is back); settled 303 MB before (the globe stayed resident), 245 MB after the globe rested.
- **The globe rests** (`restGlobe`): after 8 s in the model with no globe behind it (eye under 3 km), patches not drawn in
  the last frame are dropped, every globe geometry is disposed (CPU copies stay), the terrain and geoid textures (about 45
  MB with mipmaps) and the background target are disposed, and the label elements are removed. The next globe draw uploads
  them again (tested: globe-check "after the rest, the globe draws again"). `?free=0` turns this and `freeModel` off.
- **Measuring**: `renderer.info.render` is reset once per animation frame of the loop, not per `render()` call, so a
  synchronous `frameNow()` outside the loop draws only the output quad (1 call, 1 triangle: the scene pass thinks it ran
  this frame). main.js writes `STATS.frame` (draw calls, triangles of the whole frame) after `pipe.render()`; read it after a
  real frame. r186 `renderer.info.memory` has byte sizes (`total`, `attributesSize`, `texturesSize`). Tool:
  `node docklands/test/lod-memory.mjs [--sizes 390x844@2,1280x800@1] [--query '&lod=0'] [--no-handover]`.
- **Measured LOD effect** (same code, `?lod=0` against the default, 390 x 844 @2, one frame, software): `?view=cw` ships
  27,258 -> 2,853 triangles, moored boats 108,190 -> 9,337, detailed model 2,080 -> 69, frame 5.41 M -> 5.15 M triangles,
  162 draw calls both; `?view=area` aircraft 56,586 triangles in 156 objects -> 4,516 in 103, frame 6.17 M -> 6.12 M, draw
  calls 257 -> 212 (1280 x 800: 340 -> 295). The frame is mostly the merged buildings, terrain and trees: steps 3 and 4.
- **Not done**: pixel ratio during flights (a change of pixel ratio reallocates the canvas and every screen-size target,
  itself a peak). The trees (step 3) and the JS heap: next section; the merged meshes (step 4): section "model cells".

## Hosting: range reads and one-file archives (2026-10-20)

Study for KR2.5 (owner, 2026-10-20: "we need to work on scaling ... consider our options, eg http range reqs?"):
https://github.com/danbri/londat/blob/main/docs/hosting-options.md . Files: reader `docklands/geo/range-archive.js`,
packer `cwplans/tools/pack-range-archive.mjs`, server `cwplans/tools/range-server.mjs`, host probe
`cwplans/tools/probe-range-host.sh`, site size `cwplans/tools/pages-size.mjs`, flag `?archive=1|<url>` in
`docklands/globe/skeleton-layers.js` (off by default), tests `cwplans/tools/test/range-archive.test.mjs` and
`docklands/test/archive-check.mjs [--live]`.

Lessons:
- **Pages honours Range** (206, suffix ranges too) but sends no `Access-Control-Expose-Headers` and answers the CORS
  preflight with 405. Same-origin range reads work; another origin cannot read `Content-Range` or send a suffix range.
  raw.githubusercontent.com: preflight 403, no exposed headers. jsDelivr: preflight without Allow-Headers (suffix range
  fails). Release assets: no CORS at all. Hugging Face `resolve/`, R2 (with a CORS rule), Source Cooperative and the
  Zenodo API answer the preflight for Range.
- **Host gzip and Range.** Pages compresses JSON, glb and `application/octet-stream` (every unknown extension: `.3tz`,
  `.pmtiles`, kgx `.ibk5`). Chromium sends `Accept-Encoding: identity` with a `Range`, so the browser gets file offsets;
  curl with gzip gets offsets into the gzip stream. jsDelivr's cache can even answer a no-compression client with brotli
  offsets. An archive carries its own compression (per-entry deflate) and uses a `.zip` name. Safari: not yet measured.
- **Chromium cache lock.** Parallel range reads of one URL with the HTTP cache on run one at a time (London step 0.8 to
  0.95 s against 0.24 to 0.4 s with 40 ms per answer). Use `fetch(..., { cache: 'no-store' })` for range reads (the
  reader's default) and cache in the page if needed.
- **python3 -m http.server has no Range.** Use `node cwplans/tools/range-server.mjs [--gzip] [--delay ms] [--tls c,k]`.
  Localhost has no round trip: measure with `--delay 40` (close to the live Pages run) and with HTTP/2 (`--tls`; the
  check makes a self-signed certificate in `docklands/test/out/archive/`, and Chromium needs `--ignore-certificate-errors`).
- **An archive is not a speed fix on HTTP/2.** UK skeleton scenario: requests 124 -> 43, bytes +9 to +19 %, time about
  equal (HTTP/2 files 1.1 s, archive 1.6 s; HTTP/1.1 files 1.6 s, archive 1.3 s; live Pages files 1.0 to 1.5 s). The
  gains are file count, size on the host (37.8 MB -> 9.3 MB) and billed requests. Sequential awaits in `skeleton.js`
  (`whereAmI`: 8 layers one after another) cost a round trip each in both layouts.
- **Order the entries.** Morton order of `x-y` cells inside a folder keeps a view's cells close, so one merged range
  covers them. Put the manifest last (`--last manifest.json`): the opening suffix read brings it with the central
  directory, so opening costs one request.
- **Do not commit archives of data that is in the repository already.** Build them in `docklands/test/out/archive/`
  (ignored) or in the upload step of a future host workflow, with a data-register entry for the hosted copy.

## Three.js port: trees by cell, JS heap (2026-10-20)

Owner, 2026-10-14: "make sure we make appropriate use of threejs lod support for everything"; "we need attention on perf"
(OKR O3: the iPhone; a tab restart after Home was probably memory). LOD step 3 (trees) and the JS heap.

- **Trees by cell** (`layers/trees.js`): the 81,852 trees are kept in cells of 500 m (192 cells), each cell a contiguous
  block of the store (trees within 900 m of the estate first, for `?trees=near`). Each frame every cell gets a level from
  the distance of the camera to its box (nearest point, 3D) and the frustum, by the `ctx.lod` rule (size on screen):
  hidden (out of the view, or its 90th-percentile tree under `PX_HIDE` 2 px), specks (under `PX_FAR` 8 px: a 2-triangle
  disc turned to the camera, coloured by the crown's season and lit as a sphere), far forms (the 10-triangle antiprism) or
  near (its tallest tree covers `LOD.px` 32 px). In a near cell each tree is full (crown with crownAO, round crown normals
  and holes in the rim; trunk; twigs; shadow) while its height covers 32 px (a 10 m tree: 312 m on a 390 x 844 phone,
  296 m at 1280 x 800; the old fixed radius was 380 m), at most the 9,000 nearest; the others are far forms.
  A near cell keeps a margin of 80 m (its shadows), stays near to 1.15 x its distance and while in the widened frustum
  (hysteresis: no copy at each small move or turn on its edge). `?lod=0`: no culling, every cell near (the old behaviour).
- **Not one InstancedMesh per cell.** 192 cells x 9 meshes (6 crown shapes, trunks, twigs, far) would be up to 1,700 draw
  calls plus shadow passes. The cells are the unit of choice; the drawing stays in shared instanced meshes: 10 draw calls
  (the old 9 and the specks). Far forms of whole cells and specks are copied cell by cell into their buffers only when a
  cell needs a better form than it has (into near, out of near, specks to far, hidden to shown) or when more than half of
  what is copied is no longer wanted; the copy takes the cells of a frustum widened 1.5 x (projection elements 0 and 5
  divided), so a turn rarely copies. The near cells' trees are re-selected after 25 m of movement (2 to 14 ms in
  headless Chromium); a full copy is 6 to 14 ms (92 ms the first time at `?view=area`, cold code). STATS.trees: `cells`
  (near, far, specks, hidden), `near`, `far`, `specks`, `refills`, `refillMs`, `reselectMs`, `drawn`.
- **Far forms and specks are Meshes over an InstancedBufferGeometry**, their per-instance data geometry attributes read
  by name (`attribute('fmid')` ...), and the vertex stage places the instance itself (no instance matrix: fmid = crown
  centre and height, fc = crown spread; 21 floats an instance, 8 vertex buffers with position and normal, the WebGPU
  limit). A buffer grows (x 1.25) by a new geometry with the same material: an `instancedBufferAttribute(attr)` node
  binds one attribute object, so an InstancedMesh's buffers cannot be replaced without new nodes. The near meshes keep
  fixed capacities (InstancedMesh, as before).
- **The store** is one compact record a tree (x, z, ground, height, spread, seed, tones, day offset, bark seed: 10
  Float32 + 6 bytes = 46 bytes); the matrices and attributes of each form are written from it on a copy, and the parsed
  trees.json is dropped after the build. The old store (4 matrices and 7 vec4 a tree, 30 MB), the far mesh's own copy
  (11.8 MB) and the row objects (3.2 MB) are gone: the trees' module context held 44.9 MB, now 5 MB. The leaf and bark
  tones use linear(c) x f^2.2 for sRGB-to-linear of (c x f) (f 0.9 to 1.1; under 1 % from THREE.Color's curve).
- **Measured** (`lod-memory.mjs`, 390 x 844 @2, software WebGL 2, old code against new at the same commit, one frame):

  | view | trees triangles | frame triangles | JS heap after GC | GPU total |
  |---|---|---|---|---|
  | `?view=cw` | 818,520 -> 56,372 | 5.14 M -> 3.64 M | 483 -> 277 MB | 230 -> 186 MB |
  | `?view=area` | 818,520 -> 51,014 | 6.12 M -> 4.58 M | 649 -> 280 MB | 254 -> 210 MB |
  | `?view=greenlanddock` | 880,499 -> 82,744 | 5.38 M -> 3.79 M | 490 -> 266 MB | 234 -> 190 MB |

  The trees' own draw calls go 9 -> 10; the frame's draw calls vary with the aircraft the page has loaded (planes:
  1 to 172 objects between runs), not with the trees. Owner's case (cw, out to the world, 4.5 s on the globe, Home):
  GPU peak 230 -> 181 MB, JS heap peak 565 -> 357 MB; settled after the globe rested 245 -> 199 MB GPU, 548 -> 341 MB heap.
- **What holds the JS heap** (`docklands/test/heap-holders.mjs --snapshot [--chains]`: CDP HeapProfiler, a heap
  snapshot summed by constructor, the closure contexts by variable, the typed-array backing stores by the name that
  holds them, the retainer chains of the largest). In Chromium `performance.memory.usedJSHeapSize` counts ArrayBuffer
  backing stores: at cw 384 of 488 MB were typed arrays, 232 MB of them the scene's CPU copies of geometry (buildings 114,
  roads 32, greens 13, rail 12, under 11, tide 10, terrain 9, trees 8, windfield 8). Measure after a full collection
  (`HeapProfiler.collectGarbage`): before it the same page read 481 to 946 MB (garbage of the builds).
- **CPU copies given up** (`docklands/cpu-copies.js`, `?cpufree=0` keeps them): three.js keeps every attribute's array
  to upload it again after a dispose. Arrays that no code reads on the CPU are given up at once and kept in a form they
  are made again from exactly: building `normal` (computeVertexNormals from position and index, as toGeometry did) and
  `gk` (runs: constant per building); greens, rail and roads `normal` and `color` (runs). An attribute keeps its object
  and its count (pipelines and draws read those); only `.array` becomes an empty array of the same type. The arrays come
  back when three.js makes their GPU buffer: `renderer.backend.createAttribute` and `updateAttribute` are wrapped (after
  globe.js `freeModel` the re-upload in `stepReup` needs nothing else; a new material that reads an attribute the first
  did not gets it too: the building normals are read only by the shadow pass's normal bias, so WebGPU with shadows
  uploads them, WebGL 2 without shadows never does). After each drawn frame `CPU.tick()` gives up again what came back.
  "Uploaded" is `renderer._attributes.get(attr).version !== undefined`. Both are three.js r186 internals: check them after
  an upgrade (`node docklands/test/cpu-copies-check.mjs`). Kept: position, index (picking, the occluder, the zoom stop),
  `userData.bi`, `uw`, `col` (they vary per vertex) and every layer's own geometry. STATS.cpu: geometries, released,
  restored, freedMB (given up now). At cw (390 x 844 @2) the scene's CPU copies went 232 -> 138 MB: buildings 114 -> 56,
  roads 32 -> 14, greens 13 -> 6, rail 12 -> 5, trees 8 -> 4 (plus the trees' store, 45 -> 5 MB).
- **One building build at boot, not six**: layers (registry, piers, river, model, overlays) and loadOptional / loadModels
  each asked for `rebuildBuildings()` while the page booted: 6 builds of about 2 s (headless) at cw, each leaving its
  JS arrays as garbage. `requestRebuild()` (also `ctx.rebuildBuildings`) now only marks the wish until `loadLayers()` is
  done, then builds once: 2 builds (the first plain one, then the full one). After the boot a rebuild is immediate again.
- **Checks**: `node docklands/test/cpu-copies-check.mjs` (copies given up, the same picture and the same tapped building
  with and without, after the globe the arrays made again and given up again, the same picture after the return; trees:
  near cells, full trees in a turn round, none from high up). Lessons: an empty geometry upload throws in the trees'
  upload before the first grow (a view with no near and no far cells: `?view=area`); per-attribute release, not "all
  uploaded" (the building normals are never uploaded in WebGL 2). globe-controls' fling check (time-based: 4 s of
  frames) failed once on a machine at load 12 and passed on the rerun: rerun before blaming a change.
- **Not done**: the positions and indexes of roads, rail and greens (no CPU reader, but no source to make them again
  without a rebuild); `userData.bi` (runs would do, but picking and styles.js index it per vertex); building `uw` and `col`;
  the layers' own copies (under 11 MB, tide 10, windfield 8); the occluder's two Int16 grids (10 MB); area.js kept twice
  (the parsed object, 7 MB, and the script source V8 keeps, 10.6 MB); a measurement on the iPhone (Safari Web
  Inspector, Timelines > Memory) and the WebGPU path with shadows (normals restored, then given up) on a real GPU.

## Three.js port: model cells, LOD step 4 (2026-10-21)

Owner, 2026-10-14: "make sure we make appropriate use of threejs lod support for everything"; KR3.1 (low-end devices) and
KR2.3 (tiles). Step 4 of the LOD plan (activity log, 2026-10-14): the model's merged meshes by cell and level. Files:
`docklands/cells.js` (new), `build.js` (`TILE` 1000, `buildBuildings({ level, tile })`, `LOD_*` triangle classes,
`terrainLod`), `main.js` (`CELLS`, `bOpts()`, `CELLS.update()` after `LOD.update()`), `cpu-copies.js` ('rebuild' kind,
`index`, `normalIndex`), `occlude.js` (`userData.full`), `styles.js` (`pixMeasured` colours every level). Tests:
`docklands/test/cells-check.mjs` (new), `lod-memory.mjs` (view `far`, the model meshes' share, submit time, waits for the
cells' builds). Plan for 3D Tiles: https://github.com/danbri/londat/blob/main/docs/planet-architecture.md section 3a.

- **Cells and levels.** Cells of 1 km in the page frame (54 hold buildings). Each frame (`CELLS.update()`) a cell gets a
  level from the distance of the eye to its box by the `ctx.lod` rule: full while 60 m covers `LOD.px` (32 CSS px: 1.9 km
  on a 390 x 844 phone), simplified while 240 m does (7.5 km), far beyond; a cell goes to a coarser level only 10 % past
  its distance. `?lod=0`: all full, no culling (before/after on the same code). `STATS.cells`: tiles by level, builds,
  pending, freed, dropped, `levelTriangles`, and per kind (terrain, greens, roads, rail) culled/full/simplified/far cells,
  triangles, composes.
- **Buildings: one mesh a cell, its geometry swapped.** Everything that reads `ctx.meshes.buildings.children` (picking,
  the occluder, styles.js, splats, music, the globe hand-over, the XR pick) still sees one mesh a cell. Levels (build.js
  `buildBuildings({ level, tile })`): 1 = flat roofs, no building under 8 m across and 12 m high; 2 = buildings 20 m
  across or 30 m high, the outer ring Douglas-Peucker 2.5 m, no holes, no bottom; towers (towers.json tiers) at every
  level. The simplified level keeps 51 % of the full level's triangles, the far level 24 % (`levelTriangles` at
  `?view=area`). Facades, Night windows, the Realistic look and the styles work unchanged (same vertex layout). Levels
  are built in the background when first wanted (nearest first, 8 ms slices, a cell in the frustum widened 1.4 x),
  never while the globe holds the view; until then the cell keeps the level it has.
- **Picking stays exact.** Each building mesh's `raycast` uses the full geometry through a proxy mesh a cell (parent =
  the buildings group, no `userData.model`), so `hit.object.geometry.userData.bi[hit.face.a]` (main.js `pickHit`, xr.js,
  api.js) names the same building as before at any level: cells-check, 63 of 63 grid taps from 8 km and at cw equal to
  `?lod=0`; One Canada Square's card the same. The occluder also reads `userData.full`.
- **Memory.** A simplified or far level is lean: once uploaded it gives up every CPU array but `userData.bi`
  (cpu-copies.js kind 'rebuild': if three.js uploads it again, after globe.js freeModel, the arrays come from building
  the level again). A level not drawn for 5 s: simplified and far are dropped; the full level gives back its GPU buffers
  (its CPU copies stay for taps and the occluder). The first version kept the levels' arrays: JS heap +46 MB at
  `?view=area` and +52 MB from 8 km; lean: +16 and +25 MB (the rest: the sorted index copies below, the levels' `bi`,
  the terrain's two index arrays).
- **Terrain, greens, roads, rail: one mesh each, the index by cell.** Their triangles are sorted once by cell and level
  class (build.js `LOD_*` codes lo x 3 + hi: road and rail sides full only, 4 m roads and greens under 600 m2 not far,
  the terrain's stand-ins simplified and far only); each frame the cells in the widened frustum, each at its level, are
  copied into the index drawn (one draw call as before; written again only when a cell changes level or view, 0.1 to
  5 ms; `addUpdateRange`, drawRange). The terrain stand-ins (build.js `terrainLod`): a 2 x 2 block of 20 m squares,
  present and not cut by a water outline, whose five inner grid points lie within 0.5 m of the 40 m triangles (same
  diagonal) is drawn as 2 triangles; T-junction gaps are at most 0.5 m. Greens, roads and rail are lean too (their index
  array is made again from the cells when needed); the terrain's is kept (the drone and the layers read it).
- **Traps.** (1) layers/tide.js makes a second terrain geometry that SHARES `userData` with the first: per-geometry
  state in `userData` is seen by both (the first try thought the tide's geometry was prepared and drew it whole). Keep
  such state in a WeakMap keyed by the geometry. (2) The terrain index is not in square order after preparing: tide's
  `terrainIndexWithout` is fine (it reads the grid), but `terrainLod` classes triangles by the square under their centre,
  not by position in the index. (3) A geometry that has left its mesh for 60 s gets back a plain index (`unprepare`). (4)
  `computeVertexNormals` with the composed index zeroes the normals of cells out of view: cpu-copies.js uses
  `userData.normalIndex` (every triangle). (5) A second `CPU.watch` of one geometry must merge the specs (the first
  version replaced them and lost the given-up normals). (6) Builds compete with frames: in software rendering (seconds a
  frame) 30 levels waited after 6 s; `lod-memory.mjs` now waits for `STATS.cells.pending` 0. (7) WebGL 2 binds the index
  buffer at each draw (`setVertexState`), so a new index attribute is seen; keep one index attribute and its capacity
  and write it in place. (8) The builds ask for frames (`draw()`), so frames come at moments they did not before: the
  pixel style drew a frame while `setStyle` still awaited its palette ("setResolutionScale" of null); `pixFrame` now
  waits for its pass. Look for such awaits when a page error appears only with the cells.
- **Measured** (`lod-memory.mjs`, 390 x 844 @2, software WebGL 2, main and this branch run at the same time, one frame;
  "far" = the whole model from 8 km to the east, share hash `c=-1400,800,0,8000,1.2,0.3`):

  | view | frame triangles | draw calls | buildings / terrain / greens / roads / rail drawn | GPU total | JS heap after GC |
  |---|---|---|---|---|---|
  | `?view=cw` | 3.64 M -> 2.16 M | 167 -> 157 | 166k / 214k / 152k / 397k / 152k -> 165k / 52k / 44k / 62k / 19k | 185.6 -> 186.3 MB | 274 -> 277 MB |
  | `?view=area` | 4.58 M -> 2.50 M | 210 -> 179 | 698k / 214k / 152k / 397k / 152k -> 278k / 109k / 106k / 44k / 33k | 210.4 -> 180.9 MB | 279 -> 295 MB |
  | `?view=greenlanddock` | 3.79 M -> 2.24 M | 258 -> 253 | 214k / ... -> 188k / 54k / 47k / 46k / 7k | 189.5 -> 189.4 MB | 277 -> 276 MB |
  | far, 8 km | 4.95 M -> 2.78 M | 232 -> 216 | 839k / 214k / 152k / 397k / 152k -> 336k / 118k / 134k / 50k / 33k | 234.1 -> 197.8 MB | 284 -> 309 MB |

  The time to submit a frame in software rendering under the other agents' load (3 to 12 s at cw and far, 9 to 22 ms
  at area) says nothing about a phone; not used. Hand-over (cw, out to the world, 4.5 s, Home; both pages at the same
  time): Home flight GPU peak 209.7 -> 211.1 MB, of it vertex and index buffers 100.8 -> 88.6 MB (the rest is the globe's
  imagery, which varies with the flight's frames), largest rise in one frame 33.9 -> 34.2 MB, JS heap peak 458.7 -> 403.9
  MB; settled (buffers back, globe rested, after GC) 198.0 -> 196.2 MB GPU, 352.3 -> 354.0 MB heap. Compare the
  attributes column: in software rendering the faster model frames of the branch let the globe draw more frames and load
  more imagery (one run: 155 MB of textures against 47 MB).
  cells-check (?lod=0 against the default, same code, layers trees, water, tide, walls, stations, ring): from 8 km the
  frame 6.78 M -> 2.30 M triangles, draw calls 188 -> 126.
- **Not done.** The cells as a 3D Tiles 1.1 tileset (plan and the blockers: docs/planet-architecture.md 3a: runtime
  rebuild options need a GPU feature table first); the layers' own big meshes (foreshore 199k triangles, ring 174k,
  under 142k at cw: not cut by cell); greens at a coarser level (cut on the terrain's 20 m triangles: 134k from 8 km); a
  coarser terrain level far away (80 m); trees and model cells share no cell grid yet (500 m and 1 km); the sorted index
  copies (about 11 MB); a measurement on a phone GPU.

## Load speed on Pages: the service worker, load hints, the area loader, the Pages size (2026-10-20)

Owner, 2026-10-20: "We aren't setting up non-GH hosting in the very immediate future so any GH based Range request
optimisation, or other perf work, would still be worthwhile as a stopgap"; earlier: the page "feels sluggish and janky" on
the iPhone; KR3.1. Files: worker `docklands/sw.js` (registered by an inline script in `docklands/index.html`), manifest
tool `cwplans/tools/build-sw-manifest.mjs`, hints tool `cwplans/tools/build-preload-hints.mjs` (both run by
`.github/workflows/pages.yml` on the staged site), measurement `docklands/test/perf-load.mjs`, check
`docklands/test/sw-check.mjs`, tests `cwplans/tools/test/sw-manifest.test.mjs` and `pages-site.test.mjs`.

- **Why a worker.** Pages sends `max-age=600`. After 10 minutes every file is revalidated (a 304 each), and the page reads
  about 160 files in chains (module imports one level per round trip; `loadLayers` imports and initialises 34 layers one
  after another). Measured locally (Pages-like server: gzip, ETag, 40 ms per answer, HTTP/1.1; 390 x 844 @2): repeat
  visit after 10 minutes, `?view=cw` 161 requests and 5.9 s of network-busy time; with the worker 162 responses from the
  worker, 8 server requests, 1.8 s (the rest is cache reads). `?view=globe` 98 -> 3 requests; León 130 -> 4.
- **Rules** (header of sw.js): the page network first (navigation preload; a deploy shows at once: the owner checks each
  push live); every deployed file by hash (manifest `docklands/sw-manifest.json` = path -> first 16 hex of SHA-256, made
  at deploy, fetched at each navigation, a 304 when unchanged); a cached copy is served only when its stored hash is the
  manifest's; a fetched copy is stored only when the SHA-256 of its bytes is the manifest's (never stale bytes under a new
  hash: the HTTP cache can hold an old copy for 600 s after a deploy, so the worker fetches with `cache: 'no-cache'`);
  asset requests wait for the navigation's manifest. A fetched file whose bytes do not have the manifest's hash is
  never passed on silently (2026-10-22, after the owner's "weird star patterns": rays of triangles to a few points from
  far out, not reproduced headless; suspected a version mix, an old `build.js` with a new `main.js`, which the CDN can
  give for a short time during a deploy): the worker asks once more under `?v=<hash>` (a new CDN cache key, ignored by
  Pages), stores that copy if its hash is right, and gives the page the second copy (`stats.mismatched`,
  `stats.refetched`). Not touched: other origins (raw.githubusercontent.com live-cache and
  cache branches, APIs), files not in the manifest (`cwplans/cache/`), Range requests, `no-store` / `reload` requests.
- **First visit.** The page is not controlled until the worker activates (`clients.claim()`); the page then posts the URLs
  it has read and the worker copies them with `cache: 'only-if-cached'` (from the HTTP cache, no network), checked by
  hash. sw-check: 135 entries, 27.6 MB after one globe visit.
- **Shared origin.** danbri.github.io holds other projects and the kg page's worker (`cwplans/kg/sw.js`). Cache names have
  a prefix (`londat-docklands-v1`); activation deletes only that prefix. The kg worker deleted EVERY other cache on its
  activation; fixed to its own prefix (`cwplans-kg-`). Never use `caches.keys()` without a prefix filter, and never use
  `navigator.storage.estimate()` for a cap (it is the whole origin): the worker stores `x-sw-size` per entry and drops the
  oldest beyond 300 MB.
- **Way off.** `?sw=0`: the worker sees the navigation, stops serving (`OFF`), deletes its caches and unregisters; the page
  script does the same. A page loaded with `?sw=0` is still controlled by the old worker until it unregisters, so the
  worker itself must stop, or its asset handler fills the cache again (sw-check found this).
- **Playwright routing turns the HTTP cache off** (`page.route` / `context.route`). A repeat-load measurement with a route
  handler shows every file fetched again. Make other hosts fail with `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE
  127.0.0.1` instead. Requests made by a worker are not seen by `page.route` either.
- **Load hints** (block between the "load hints" markers, written by the tool; the workflow writes it again at deploy so
  it follows main.js): `modulepreload` for the 28 modules of main.js's static import closure (through the import map),
  so the module graph downloads beside area.js instead of after it; at low priority the 68 modules of the layers, the
  globe and the API (`loadLayers` then finds them in the module map); for a start in the model only, the data read before
  the boot screen goes. A preload must match the later request: `as="fetch" crossorigin="anonymous"` for `fetch()` and
  three.js FileLoader, `as="image" crossorigin` for TextureLoader. modulepreload must come after the import map.
- **area.js by JSON.parse.** The 5.5 MB object literal took 280 to 470 ms to compile as a classic script in Chromium;
  `JSON.parse` of the same text 40 to 70 ms (the V8 advice for large literals). index.html now fetches area.js (preloaded
  at high priority), parses the part after `globalThis.DOCKLANDS_AREA = `, sets the global, then inserts main.js,
  about-extra.js and textview.js (`async = false`, in order). A different file form falls back to running the script.
  It also frees the script source V8 kept (10.6 MB, cpu-copies notes above).
- **Pages size.** The dataset folders of `cwplans/feeds/london-datastore/` and `cwplans/feeds/portals/` (392 files,
  180.2 MB) are no longer published: 535.6 MB -> 355.4 MB. `cwplans/data-base.js` sends their URLs to
  raw.githubusercontent.com (the atlas links and maps them from there); the four Datastore layers the 3D pages draw stay
  on Pages (one list in pages.yml and data-base.js, tested). The deploy itself was about 1 minute (upload 18 s) before.
- **Range archive: not the default.** On HTTP/2 an archive is not faster (hosting study), adds 9 to 19 % bytes, and with
  the worker every file of the folder layout is cached by hash on its own; an archive would need range slicing in the
  worker. Kept behind `?archive=`. The reader now refuses a 206 that is not the asked range (Content-Encoding on a range,
  a Content-Range that starts elsewhere or is longer than the body, or a body of the wrong length when Content-Range is
  not exposed) and `archiveFetchJson` then reads the files for the rest of the session (`ar.broken`).
- **Measuring here.** Wall times in SwiftShader on the shared 4-core container vary by 2 to 3 times between runs (load
  average 13 from other sessions): `?view=cw` ready 119 to 173 s before, 46 to 115 s after. Use the network-busy time
  (union of same-origin request intervals before ready, Resource Timing) and the request counts.

## Three.js port: world base tiles and detail sets (2026-10-20)

Owner, 2026-10-20: "pragmatic perf improvements, and improved worldwide coverage so that our detailed city testbeds are not
lost in the void". KR2.2. Before: the globe drew one 4096 x 2048 terrain texture (ETOPO 2022 box means, 9.8 km a pixel,
colours by height) and Natural Earth 1:50m lines; between orbit and a testbed the view was flat beige and green.

- **Base tiles** (`cwplans/docklands/data/world-base/`, tool `cwplans/tools/build-world-base.mjs`, client
  `docklands/globe/base-tiles.js`): the cells of the terrain quadtree itself (level L = 180 / 2^L degrees, y from the
  NORTH as `terrain.js` and WMTS; the vector skeletons count y from the south). Imagery: Sentinel-2 cloudless **2016**
  by EOX (CC BY 4.0; the later years are CC BY-NC-SA: never use them), from the EOX WMTS layer `s2cloudless` in its
  `WGS84` matrix set, which is exactly our quadtree (level 0 = 2 x 1 tiles). Our 512 px tile L/x/y = the 2 x 2 EOX tiles
  of level L + 1, WebP q70 (about 19 kB a tile). Worldwide to level 4 (2.4 km a pixel); round each testbed (region
  configs docklands, leon, sarajevo) levels 5 to 11 within 1,500 / 800 / 400 / 220 / 100 / 40 / 15 km (level 11: 19 m a
  pixel). 1,432 tiles, 26.5 MB. Heights: Copernicus GLO-90 box means, 35 x 35 Int16 per tile (the patch's 33 x 33
  vertices plus a border of one, so gradients need no neighbour), levels 7 to 12 within 300 / 170 / 80 / 35 / 15 / 7 km;
  448 tiles, 1.0 MB. GLO-90 COGs have 2 overviews in one 2048 px block: read overview 2 (360 m) by range for levels 7
  to 10 (215 cells cost seconds, not 1 GB), the full grid only for levels 11 and 12 (5 cells). A cell with no file is open
  sea (HEAD answers 403/404; geotiff.js `fromUrl` throws an AggregateError with no status, so ask HEAD first).
- **How a patch uses them** (`terrain.js`): `Terrain.maxL` lets a cell split past MAXL (8) only where the base has a tile
  one level down; `Terrain.mesh` calls `detail.patch(nd, mesh)` every frame the patch is drawn: the material of the
  deepest LOADED imagery tile at or above its cell (asking for the deepest that exists), the 'dem' vertex attribute
  (h, east and north gradient, flag) from the deepest loaded height tile (level >= 7), else the world texture as before.
  One material per imagery tile; its box is a `uniform`, so every tile compiles to the same program (a constant box
  would compile a pipeline per tile). Imagery is lit relative to flat ground (`diff / max(sd, 0.2)`, mixed 60 %): the
  image already holds the sun of its day; relief is 1.6 on base heights (true slopes) against 5 on the 10 km texture.
  The CPU sampler answers from the same tiles (`S.demH`), so lines, labels, the eye guard and the places' hand-over
  (`places.js` captures `S.h` as `S.h0`, which still asks `S.demH`) sit on one ground.
- **Memory** (`base-tiles.js`): a 512 px texture with mipmaps is 1.4 MB. CAP 56 textures; above 0.9 CAP the tiles not
  drawn in the last frame go, oldest first (levels 0 and 1 stay). With CAP all in use a patch draws its loaded ancestor.
  Requests: coarse levels first, 6 at once, dropped if no patch asked for 30 frames; an in-flight set stops a second load
  of the same tile (a dequeued tile is neither in the queue nor loaded: without the set it loaded twice and leaked a
  texture). Height tiles (2.4 kB) stay. `G.baseRest()` gives back all textures when the globe rests. `?base=0`: off.
- **Lines on the new ground**: world line chunks are built once on the 10 km heights; when height tiles arrive
  `base-tiles.js` calls `G.onBaseDem(area)` (debounced 1.2 s, only below 1,200 km eye height) and `vectors.js
  rebuildLines` moves only the vertices inside the area (each chunk keeps lon, lat a vertex in `geometry.userData.ll`).
  A whole-chunk rebuild took 713 ms at 1,000 km over León; per-vertex in the area: 2 to 100 ms.
- **Detail sets** (`cwplans/tools/build-detail-skeleton.mjs`, format skeleton-1, drawn by `skeleton-layers.js` with no
  change there): `data/world-detail/` (Natural Earth 1:10m roads, railways, rivers + European supplement, lakes, urban
  areas; GeoNames cities15000, 31,784 places, with a gazetteer), `data/es-nw/` and `data/ba/` (OSM from Geofabrik:
  motorway/trunk/primary, railway=rail, waterway=river, place=city/town/village). Listed in `globe.js SKELETONS`
  world-detail FIRST: the "where" answers merge with Object.assign, so a finer set must come later. Traps:
  - skeleton-layers' LEVELS are fixed (3 above 800 km, 6 to 120 km, 8 below) and a line piece is drawn by the view cell
    holding the middle of its bbox: a piece longer than the view cell is lost when its middle is off screen. So the world
    set has FILE levels 3 and 5 (few files) but cuts lines at level 6 and 8 cell edges (`clip`).
  - The reader unpacks LineString, Polygon, MultiPolygon only: write one LineString a piece (no MultiLineString).
  - Every set needs a gazetteer (`skeleton.js search` reads `M.gazetteer.kindRank` with no guard).
  - Gazetteer keys can be non-ASCII (ł, đ, ə survive `fold`): file names are written as `u<hex>`, the manifest maps.
  - Size: NE roads worldwide at level 5 were 12.7 MB; ids per piece, ref names and 1e4 quantisation cost most. Now:
    lines merged end to end by key (99,733 -> fewer pieces), no ids (a piece lives in one file), q 1000, and the dense
    layers (all roads, rail, urban areas) only within 3,000 km of a testbed (level-3 major roads worldwide). 16.9 MB.
  - Roads, rail and rivers of the world set are left out inside the finer sets' covers (GBR; the NE admin-1 provinces
    of Castilla y León, Galicia, Asturias, Cantabria; BIH), so no road is drawn twice.
  - `layers.json`: the 1:50m rivers now have minAlt 800 km and the lakes 600 km (the 1:10m ones take over below).
- **Floors**: `goTo` and `flyTo` kept the eye at 60 km away from the model and places; now `floorAt` by the base level
  there: 2 km at level 11, 8 km at 9 to 10, 25 km at 7 to 8, else 60 km.
- **Credit**: CC BY asks for it where the imagery is seen: a one-line `#globeCredit` at the bottom in globe mode (full
  text in its title, the card and the menu notes). The phone's bottom left also holds the wind note: keep it one line.
- **Tests**: `docklands/test/base-check.mjs` (flights to León and Sarajevo at 1,000, 200, 50 km: screenshots, labels,
  tiles loaded, sampler on base heights, textures bounded after a flight to Tokyo; `--compare` adds `?base=0`).
  `globe-check.mjs` costs now print `geometries`, `textures`, `heap_mb` and `base` (baseStats).

## Names: Latin script preferred (2026-10-22)

Owner, 2026-10-22: "for now we should system-wide have a checkbox expressing latin labels preferred over other scripts.
Given the politics and recent wars I don't want accidental use of Cyrillic labels in non-RS Sarajevo and I have no
confidence in data quality so far. Better no labels than that."

The rule: on by default. A name in another script (Cyrillic, Greek, Arabic, CJK ...) is replaced by a Latin form that the
data has (an alternative name, `name_alt`, `alt`, the default Natural Earth name, the English name), else NOTHING is shown.
No automatic transliteration, ever. Off: Menu > Look > "Names in Latin script only", `?scripts=all`,
`docklands.setScriptPreference('all')` or the tool `set_script_preference`; kept in the browser (localStorage
`docklands-latin-preferred`); `?scripts=latin|all` in the address wins and follows a change (replaceState).

One module holds it: `docklands/geo/script.js` (no DOM needed; in node it is on).
- `latinPreferred()`, `setLatinPreferred(on)` (fires `docklands-script-pref` { latin }), `getScriptPreference()` ->
  `'latin'|'all'`, `setScriptPreference(v)` (throws on anything but latin/all/true/false), `resetScriptPreference()`
  (tests).
- `isLatin(s)`: every letter (`\p{L}`) has `Script=Latin`; digits, punctuation, spaces and combining marks pass.
  Bosnian/Croatian č ć đ š ž, dž lj nj are Latin; one Cyrillic letter in a Latin word fails (a real data fault).
- `pickName(...cands)`: the first Latin candidate, or null (off: the first candidate). Readers call it with every name
  the data has, best first.
- `stripNonLatin(s)` / `scrubText(s)`: a sentence with its runs of other-script words left out, punctuation tidied
  ("Sarajevo (Сарајево), a city." -> "Sarajevo, a city."). Never used to make a name; only a safety net for text.
- `latinOut(x)`: a deep copy of an API answer: a name field (`name`, `local_name`, `name_alt`, `alt`, `title`,
  `builtUp`) in another script is removed, a list item whose `name` is in another script is dropped, a string in a list
  in another script is dropped, other strings go through `stripNonLatin`. Functions and class instances pass through.
- `scrubDom(root)`: text nodes, `title` and `aria-label` of a subtree.

Where it applies (the readers first, the nets last):
- Globe labels (`globe/labels.js`): each candidate keeps the data's `text0`/`title0` and `alts`; `names(c)` picks by
  the setting; a label with no Latin form stays in the list with `hiddenScript` (so it can come back);
  `labels.refresh()` on the event re-picks every label and drops the elements (made again at the next update).
- World names (`globe/world.js`): `nameCands(L, i, f)` = [the ?lang name, the names-{lang} table, the default name,
  `name`, English]; `nameOf` = `pickName(...nameCands)`; a ?lang= in another script (`NONLATIN_LANGS`: ar bn el fa he
  hi ja ko ru uk ur zh zht) therefore gives way to the Latin default while the box is on, and the menu note says so
  (`W.langOverridden()`, `G.langOverridden()`). `search`, `where`, `nearestPlaces`, `describe` skip a feature with no
  Latin name. globe.js `addLabels` passes all the names (`alts`), so turning the box off brings ?lang names back.
- Skeleton reader (`geo/skeleton.js`; the UK, es-nw, ba and world-detail sets): `search` shows the Latin one of name and
  alt and drops an entry with none (a Cyrillic query still finds a place by its other name); `describe` and `whereAmI`
  use `latinProps` (name from name_en, alt, name_alt, else no name: the template part with {name} drops out);
  `whereAmI`'s nearest place is the nearest with a Latin name. data/ba has Cyrillic in `name` fields (77 layer features,
  23 gazetteer names in 2026-10), e.g. the railway "Београд - Бар"; the skeleton's own point labels go through labels.js.
- Places (`globe/places.js`, name handling only): `nameText(n, alt)`, used in search, where, describe and the building
  card's title.
- globe.js: `showCard`, `searchAll`, `search`, `whereMore` (the readout and "more"), `describe` return `latinOut(...)`;
  the readout text is scrubbed.
- Page API (`api.js`, version 1.2.0): `goTo`, `getView` (+ `scripts`), `featuresAt` (+ `scripts`), `describeView`
  (+ `scripts`), `findPlaces`, `callTool` and every WebMCP `execute` go through `latinOut`; `speak()` through
  `scrubText`; new `getScriptPreference`, `setScriptPreference`, tools `get_script_preference`,
  `set_script_preference`. The no-3D page (`no3d.js`) the same, its own box "Names in Latin script only" in the map bar,
  and its 2D map skips a non-Latin name. The text view (`textview.js`) filters its own description and search and
  redraws on the event. The model's search list (`layers/search.js`) skips a non-Latin result.
- Nets (`docklands/script-ui.js`, loaded by main.js): the Look box; a MutationObserver on `#card` runs `scrubDom`; one
  on `#labels` and `#globeLabels` adds the class `scriptHidden` (display:none!important, index.html) to a label
  element whose text is in another script (layers that make their own labels: ships, aircraft, cams). The class, not
  `hidden`, because the layers set `hidden` themselves every frame.

Test: `node --test docklands/geo/test/script.test.mjs` (isLatin over diacritics, č ć đ š ž, Cyrillic, Greek, Arabic,
Hebrew, CJK, mixed; pickName, stripNonLatin, latinOut; the ba skeleton both ways) and the headless
`docklands/test/scripts-check.mjs` (Sarajevo 1.5 km, Banja Luka 50 km, Belgrade 50 km: labels, titles, search, the
find_places tool, describeView, featuresAt, cards, speech, the text view all Latin; with 'all' the Cyrillic comes back;
the menu box; ?lang=ru with and without ?scripts=all; the no-3D page). Lessons:
- A filter at the label only (the first step) is not enough: the name also reaches search, cards, the readout,
  descriptions, speech and tool answers. Pick at the reader, then put a net at every exit.
- Keep the data's names on the label (text0, alts) and pick at show time; a label dropped at add() cannot come back
  when the setting is turned off.
- `world.test.mjs` expected `ja` sea names in Japanese: with the default on they are now English ("North Sea"); the
  test checks both settings.
## Landmarks: minarets, domes and towers (2026-10-22)

Owner, 2026-10-22: "Currently you show it [Sarajevo] without its distinctive landscape of mosques (especially their
minarets). We need to fix that." Tool `cwplans/tools/build-place-landmarks.mjs --region sarajevo` (pipeline activity
`place-landmarks`); reader `docklands/globe/landmarks.js`, hooked by ONE line at the end of `attachPlaces` (places.js);
data `cwplans/docklands/data/places/sarajevo/landmarks/` (tileset.json, tiles/13-x-y.glb, landmarks.json, log.json,
README.md) and the index `places/landmarks.json`; region config `place.landmarks` (box, `estimate_minarets`,
`minaret_rule`); tests `cwplans/tools/test/place-landmarks.test.mjs`, place-check's Sarajevo case. Views: old town
https://danbri.github.io/londat/docklands/?ll=43.85915,18.42895,600&ht=200,72 , city
https://danbri.github.io/londat/docklands/?ll=43.85917,18.43335,8000&ht=0,50 (add `&landmarks=mapped` to hide the
estimated minarets, `&landmarks=off` for none).

- **Why nothing showed.** The place tiles draw OSM building parts as prisms in the core only (Gazi Husrev-beg's minaret
  was a 47 m polygon prism), and the city ring as flat blocks of buildings >= 40 m2 (Overture `building` records have no
  parts), so from the 8 km city view (level 12 to 14 tiles) no minaret, tower or dome was drawn at all.
- **OSM has few minarets in Sarajevo** (2026-10-21): 126 mosques with an outline in the city box, 4 minarets mapped
  (3 by tag `man_made=tower` + `tower:type=minaret` / `building=minaret`, 1 by building parts: Gazi Husrev-beg). The
  rest are the ESTIMATED class: a stated rule, its own glb primitive "estimated", rows `source: "estimated"` with the
  rule text, counted in the README and log, off by `estimate_minarets: false` (rebuild) or `?landmarks=mapped` /
  `G.landmarks.setEstimated(false)`. Rule: size class by footprint (S < 150 m2: 15 m, base 2.5 m, wooden: brown cone;
  M < 500 m2: 25 m, 3 m; L: 35 m, 3.5 m); position: the outline corner nearest a mapped entrance, else the hull corner
  farthest along qibla + 135 deg (qibla from the great circle to the Kaaba, 134.7 deg in Sarajevo), moved inside by the
  base radius. Checked against the 4 mapped minarets: 1.8, 2.2, 3.8, 7.4 m from where the rule would put them. Tekke,
  turbe, mekteb, medresa, hamam and musala outlines get none (2 excluded).
- **Fetch without Overpass.** Overpass refused again (overpass-api.de reset, kumi and private.coffee timed out,
  mail.ru 504) and Geofabrik reset the connection. So: three Overture queries (fetch-overture-theme.py, seconds each:
  religious buildings and buildings with parts, all `building_part`s, places of worship from the `places` theme, whose
  2026-09 schema has `basic_category`, not `categories`) give candidate POSITIONS only; then the OSM API `map.json` of a
  +-80 m box round each candidate (boxes merged up to 700 m): 114 requests, 1.1 s apart, about 3 minutes, 101,498
  elements. The full OSM tags come from those answers. Limit: a minaret mapped as a lone node far from any candidate is
  not found. Overture places (CDLA-Permissive-2.0) are registered as a source but nothing from them is drawn or kept.
- **Geometry** (local ENU at each landmark, each vertex taken exactly to ECEF and into the tile's ENU frame; one glb per
  level-13 cell, KHR_mesh_quantization int16 positions, COLOR_0, `_FEATURE_ID_0` = row of landmarks.json,
  EXT_mesh_features): minaret = lathe of 12 sides (plinth, shaft, the şerefe balcony on its corbel, upper shaft, lead
  cone; balcony and cone from the parts' `min_height` / `roof:height` when mapped, else 0.72 and 0.2 of the height);
  dome = drum from `min_height` (else the ground) to the springing, then a hemisphere or an onion (`roof:height`, else
  the radius; radius = the smaller half side of the part's oriented box); tower = the outline (its hull above 12
  points) to the eaves, then a pyramid, dome, onion or flat cap. Ground: a core feature's `ground_m` + `geoid_m` (the
  core walls' reference) for core objects, else the terrain triangles of the FINEST place tile at the point, read
  from the glb in geodetic coordinates (the landmark tool reads the place tiles as inputs by hash; it never edits
  build-place-tiles.mjs). A whole domed building outside the core stands its dome on the city block's flat top (the
  block top read the same way, from the instanced unit boxes).
- **No double drawing.** landmarks.json `hide_core` lists the core building parts a landmark replaces (Sarajevo: 33:
  Gazi Husrev-beg's minaret parts and domes, the Orthodox cathedral's domes, the cathedral towers, the clock tower);
  landmarks.js collapses their vertices to one point in each core tile mesh once, when the tile is activated (a
  WeakSet of done meshes: a freed and re-activated tile is a new mesh). Mosque bodies stay the place's buildings and
  blocks.
- **Minimum width, live (rule 6).** A minaret is about 3 m wide: at 8 km it is a third of a pixel. Each vertex carries
  `_RADIAL` (int16 cm: its horizontal offset from the object's axis, and in y the object's reference radius); the
  vertex shader widens the object about its axis by s = max(1, MIN_PX x distance / (K x 2R)), K = CSS height /
  (2 tan(fov/2)) from `G.cull.K()` each frame, MIN_PX 2 CSS px (`?minpx=`). Height unchanged; nothing baked. At the
  8 km view the minarets are 2 px specks (their height is only 2 to 3 px there): true to scale, not a skyline; the
  skyline reads from the old town and from low views over the valley.
- **Material.** Same light as the place buildings (U.sun, the place's up, a touch of sky on tops, vertex colour, flat
  normals, logarithmic depth), written in landmarks.js because places.js exposes no material factory; if
  `G.placeBuildingMaterial()` appears, landmarks.js uses it and only adds its `positionNode`. The program is compiled
  with `compileAsync` before the first draw (a warm-up mesh with the same attribute set).
- **Text and machine interface.** Tap: the landmark whose screen axis (base to top) passes within its drawn half width
  + 2 px wins, nearest the eye among those; else the nearest within 12 px (a first version took the nearest to the eye
  within 12 px and the Sahat-kula in front won over Gazi's minaret). Card: name via `pickName` (Latin only), kind,
  mapped (with how) or estimated (with the rule), height and its source, balcony, base, OSM links, credit.
  describeView adds `landmarks` (mosques, minarets mapped / estimated, domes, towers, churches, clock towers in view,
  the tallest) and a "Skyline:" sentence; search finds the named places of worship of the whole city (the core's
  search has only the core). `G.landmarks`: stats(), rows(place), screen(place, id), setEstimated(on), describe().

## Three.js port: Dublin, a place held in docklandia (2026-10-22)

Owner, 2026-10-22: "I'll like to add some information (bulk data in docklandia repo pls.) for more cities and countries.
Ireland: Dublin especially". Built: central Dublin as a place like León and Sarajevo (core, city ring, surroundings,
greens, landmarks), with every bulky file in https://github.com/danbri/docklandia `data/ie/dublin/` (served at
https://danbri.github.io/docklandia/data/ie/dublin/ ) and only the index entries in londat. Region config
`docklands/geo/regions/dublin.js`; tools `build-place-tiles.mjs`, `build-place-greens.mjs`, `build-place-landmarks.mjs`
with `--out <docklandia checkout>/data/ie/dublin`; test `docklands/test/place-check.mjs --place dublin`. Views: Liffey core
https://danbri.github.io/londat/docklands/?ll=53.34725,-6.25916,1500&ht=0,55 , the city
https://danbri.github.io/londat/docklands/?ll=53.34725,-6.25916,20000&ht=0,45 , Dublin Bay
https://danbri.github.io/londat/docklands/?ll=53.30,-6.10,40000&ht=300,50 , the Spire
https://danbri.github.io/londat/docklands/?ll=53.34980,-6.26031,600&ht=200,65 , Poolbeg
https://danbri.github.io/londat/docklands/?ll=53.3405,-6.1895,2000&ht=270,60 .

- **Any place in another repository.** `place.outRepo`, `outPath`, `tileBase` (as the UK lite set) now work for a place
  with a core: `build-place-tiles.mjs` (EXTOUT), `build-place-greens.mjs` and `build-place-landmarks.mjs` write to `--out`
  (default `../../<outRepo>/<outPath>` from cwplans/, wrong in a worktree: always pass `--out`); log paths are
  `docklandia:data/ie/dublin/...`; index.json, greens.json and landmarks.json hold ABSOLUTE URLs under the tileBase. The
  reader: `?placebase=dublin:<url>` rebases the index entry and keeps the old base as `p.tileBase0`, which place-look.js
  (greens) and landmarks.js use to rebase their own absolute URLs. `writeReadmes` writes an external place's README only
  in its own build (its folder is `--out`), with links into the other repository.
- **Core as a rectangle.** `place.core_bbox` [w, s, e, n] replaces the `size_m` square (cells whose centre is inside):
  Heuston to the Point and Grand Canal Dock, Parnell Square to St Stephen's Green, 13 x 4 = 52 level-15 cells. Widening
  the box needs the core inputs deleted first (osm.json.gz, dem.json.gz, the raw core Overture answer, sources/
  overture-buildings.json and ms-buildings.json): the fetch reuses any file that exists.
- **National LiDAR as tile zips (DEM kind `arcgis-tile-zips`).** Geological Survey Ireland's open LiDAR (CC BY 4.0):
  an ArcGIS coverage layer (FeatureServer query, envelope in EPSG:4326) gives the zip URL and the licence text of each
  2 x 2 km tile; each zip holds `<id>_DTM.tif` and `_DSM.tif` in ITM (EPSG:2157), heights above Malin Head. The tool
  resamples the DTM tiles (bilinear, nodata left out) to a 5 m lon/lat grid. OPW NASC 2011 (2 m) covers central Dublin
  with no gap (8 tiles, 48 MB of zips, raw only). Traps: the portal's ImageServers ("..._DTM_HS_...") are U8
  HILLSHADES (pictures, not heights); the NYU 2015 1 m set is a DSM of 3 x 3 km only. The core is bare earth (DTM),
  the city and surroundings Copernicus GLO-30 (a DSM): the adapter's `dem.surround` block (DEMS, DEM_CREDIT in the
  tool); the step at the core edge is hidden by the 300 m skirts.
- **Names: English and Irish.** `names: ['name', 'name:en'], alt_names: ['name:ga']`; Overture `names.common.ga` for
  roads, rivers, towns and peaks (selectOuter altKeys). Irish is Latin script, but `nameText` (places.js) and
  `shownName` (landmarks.js) used `pickName` alone, which drops every second name when Latin is preferred: now a
  second name in the Latin script stays beside the first ("O'Connell Street Lower (Sráid Uí Chonaill Íochtarach)", "Grafton Street (Sráid Grafton)"); one in
  another script still goes (Sarajevo unchanged). 974 of 1,235 core streets and 233 of 478 surround labels have both.
- **Heights (F55).** Core (23,277 buildings and parts): OSM height 939, OSM levels 7,348, Overture height 1,045,
  Microsoft 364, small kinds 830, GHSL 12,980 (56 %). City (516,640 buildings): OSM levels 176,828, Overture height
  70,406 (mostly Microsoft ML heights inside Overture), Microsoft 26,759, small kinds 54,859, GHSL 185,312, default
  1,804. Microsoft's Ireland quadkeys carry a height on almost every footprint (5,397 of 5,400 in the core box). No
  Irish national building heights are open (Tailte Éireann PRIME2 buildings are licensed).
- **Landmarks: tall thin objects.** `place.landmarks.tall_objects` (min_height_m 25; man_made chimney, obelisk, tower,
  monument, mast; historic monument, memorial; tower:type communication, cooling, lighting left out): candidates by ONE
  SPARQL POST to QLever (`osmrel:62273 ogc:sfContains ?e`, `geo:hasGeometry/geo:asWKT` for the position; the endpoint
  moved to https://qlever.dev/api/osm-planet, the old host answers 308), then the OSM API boxes for tags and geometry.
  Drawn by kind as bodies of revolution: chimney (cylinder to 0.72 r), obelisk (4 sides on a plinth, a point), monument
  (a needle: the Spire, 121.2 m), mast; a `man_made=tower` with an outline joins the towers. Dublin: 8 (chimney 4,
  obelisk 1, monument 1, mast 1, tower 1), plus 21 towers and spires and 21 domes from the worship buildings (41 towers
  have no OSM height and are not drawn). The Poolbeg chimneys are OSM buildings, so the city ring drew them as 207 m
  boxes: landmarks.js `hideBlocks` scales to nothing an instanced block within max(6 m, 2.5 r) of a tall object and at
  least 0.7 of its height (live, the tiles unchanged). describeView's "Skyline:" names only the kinds the set has.
- **World base.** `build-world-base.mjs fetch|build --regions dublin --add`: only the missing tiles of the new testbed
  (levels 5 to 11 imagery: +211 tiles, 3.45 MB; heights 7 to 12: +136 tiles), the existing tiles byte for byte the same,
  base.json the union, log activities `imagery-tiles-add-dublin`, `dem-tiles-add-dublin`. Two agents adding two places
  then touch disjoint tiles; only base.json and log.json need a union at merge.
- **Sizes** (105.7 MB in docklandia): core 52 tiles 17.7 MB; city 910 tiles 60.2 MB (417,698 blocks: OSM 410,179,
  Microsoft 7,519); surroundings 613 tiles 17.4 MB; tileset.json 0.71 MB; features.json 3.56 MB (the heaviest of the
  places, read at 150 km); surround.json 0.22 MB; sources 3.65 MB; provenance 0.62 MB; greens 0.60 MB (8,491 trees,
  5,349 mapped); landmarks 0.4 MB. 3d-tiles-validator 0.6.0: 0 errors, 0 warnings (961 infos).
- **Tests.** `place-check.mjs --place dublin` (case `ext`: features.json from `--placedir`, default
  `docklands/test/out/places/dublin` = a symlink to the docklandia checkout, served by the test's http.server, and
  `?placebase=`); case `landmarks.tall`: the Spire drawn, counted, tapped, found; the Poolbeg chimneys from 2 km with
  their city blocks hidden. `globe-check.mjs --placebase dublin:<url>`: without it the search step reads the live
  features.json and fails with a 404 until docklandia is merged. Merge docklandia (branch place-dublin) BEFORE londat.
- **Open.** Church spires without an OSM height (41); the core's features.json size; GHSL for 56 % of the core; DCC
  street trees (data.gov.ie "tree-dcc", CC BY 4.0) not used yet (greens use OSM trees); the Tailte Éireann gazetteer
  (Irish names) not used; the NYU 2015 Dublin LiDAR (CC BY 4.0, DSM 1 m) could give measured core heights.

## Three.js port: one implementation after the merge of Dublin and the German places (2026-10-22)

The Dublin work (main) and the German places (branch worktree-agent-a9e6e8f4d4d97d802) were built in parallel and added
the same options twice. Branch `merge-de` keeps ONE form of each; the two sections above still describe each place.
- **Other repository (`EXTOUT`).** `EXTOUT = place.kind === 'lite' || !!place.outRepo`; the files go to `--out` (always pass
  it from a worktree). The index entry has `tileBase` and absolute URLs, plus `view` (the first of `place.views` as
  `ll=..&ht=..`, read by the places README) and `views` (all of them). `writeReadmes` writes the README of a set in another
  repository only in the run that builds it, and never for the lite set (it has its own README writer).
- **`place.core_bbox`.** One line: `PL.core_bbox || the size_m square`.
- **The DEM of the surroundings.** One rule (`surDemAd`, `DEMS`, `DEM_CREDIT`): (1) `place.surround.dem` names another
  adapter (Berlin: DGM1 in the core, Copernicus GLO-30 round it); (2) else the core DEM adapter's `dem.surround` block,
  merged over its `dem` (Dublin: GSI LiDAR tiles in the core, GLO-30 round it); (3) else the core DEM. `DEM_CREDIT` names
  the core DEM and the surroundings DEM once each. Both DEM kinds are kept: `arcgis-tile-zips` (Ireland) and
  `xyz-zip-tiles` (Berlin).
- **World base `--add`.** Main's form only: `build-world-base.mjs fetch|build --regions <the NEW testbeds only> --add`
  writes the missing tiles above the worldwide levels, keeps every other file byte for byte, and merges base.json (union of
  the tile lists and regions); the activities are `imagery-tiles-add-<ids>` and `dem-tiles-add-<ids>`. The German branch's
  form (a full `build --add` over all regions that re-read the kept tiles) is gone. Its run of 2026-10-22 stays in
  world-base/log.json as a second `imagery-tiles` / `dem-tiles` activity (fetch summary under `<operation>#<activity id>`);
  the tile files of the two runs were disjoint, and base.json lists their union (2,160 imagery and 1,029 height tiles).
- **Tests.** `place-check.mjs`: a place is external when its case has `ext` or its index entry has `tileBase`; its
  folder is `--placedir` (default `docklands/test/out/places/<id>`); `--placebase <url>` overrides the URL of this place;
  every other external place with a local copy BESIDE that folder (`<parent>/<id>/features.json`) is served from it too
  (the search reads every place's features). So put all local copies in one folder: `docklands/test/out/places/<id>`
  symlinks to the docklandia folders (gb/uk-lite, ie/dublin, de/berlin, ...). `globe-check.mjs`: `--placebase
  <id>:<url>` (repeatable) and `--extra '<query string>'`, both added to every page address.
  The landmark checks find the set of the place under test (`stats().sets.find(id)`), never `sets[0]`: the landmark
  index holds several places (dublin first), and `sets[0]` made the Sarajevo case fail after the merge.
  `lite-check.mjs` serves, beside the lite set, every other external place whose local copy is in the same folder
  (else the search reads the live German sets, which answer 404 until docklandia is merged).
- **Operation versions.** The German branch bumped place-select-osm 4 (named sites), place-heights 5 (LoD2 measured
  heights), place-tiles 6 (LoD2 core, `dem.open_px`), place-city-heights 3, place-lod 3. The committed data of León,
  Sarajevo, London and Dublin was made with the older versions and stays valid; a rebuild of those places gives new
  activity ids (and, for a place with named areas, the new `site` column). Do not rebuild them only for the merge.
- **Greens.** Dublin's greens are in docklandia (absolute URL in greens.json); the German greens are in londat
  (`places/<id>/greens/`). place-look.js reads both forms.

## moglob: memory budget, governor and crash recovery (2026-10-23)

Owner, 2026-10-23: "Perf: loading even on a modern macbook or iphone can be very heavy and the webapp sometimes just reboots
(annoying, slow, amateurish feel). Can you address this? Also give the app a discrete name, 'moglob'." The app (the
Three.js port, https://danbri.github.io/londat/docklands/ ) is now called **moglob**: page title, boot screen, About,
drawer head, web app manifest (`docklands/manifest.webmanifest`, icons `icon-180/192/512.png`, made with @napi-rs/canvas),
`getView().app`, `describeView().app`, the WebMCP tool descriptions. URLs, folders and `window.docklands` keep their names.
Files: `docklands/governor.js` (new), `main.js`, `build.js`, `globe/places.js`, `globe/base-tiles.js`, `globe/globe.js`,
`globe/terrain.js`, `globe/landmarks.js`, `globe/place-look.js`, `geo/skeleton.js`, `api.js` (1.4.0); tests
`docklands/test/memory-check.mjs` (new), `heap-holders.mjs` (`--fly`, `--again`, `CHAIN_MIN_MB`, `CHAIN_N`).

- **Cause of the "reboots".** iOS ends the WebContent process when the tab passes its memory limit, and Safari reloads the
  page. Measured headless (SwiftShader, Linux PSS of all browser processes; the GPU process holds GPU memory as CPU memory
  there): before, a cold start at the Docklands peaked at 785 MB in the renderer process (426 MB settled), a cold start on
  the globe at 1,018 MB, the owner's fly (Docklands, Dublin, Berlin, Manchester 20 km, York 1 km, back) at 1,161 MB in the
  renderer and 2,235 MB for the browser, and the JS heap after the return was 381 MB above the first visit. Four causes:
  (1) the model's buildings were built in one pass: every tile's JS arrays alive at once (+300 MB of garbage, twice per
  boot); (2) a start away from the model (`?ll=`, `?view=globe`) built all 34 layers of the Docklands at the globe's first
  moment (the mode reads 'model' until the globe takes the view: the old idle rule saw "the model has the view"); (3) data
  kept for the session: a freed place kept its features, surroundings, names and greens (a search read every place's
  features.json: 14 MB of JSON, about 100 MB parsed), skeleton files and decoded cells, up to 300 globe cells a layer, up
  to 1,400 terrain patches with meshes, the UK lite set and London while the model held the view; (4) nothing counted
  bytes: tiles were freed by count (220), imagery by count (56), places by distance only (UK lite: 1,500 km).
- **Governor** (`governor.js`, one per page, `globalThis.moglob.memory`): budget by device class (`deviceClass()`:
  iOS by user agent or touch Mac, phone by screen < 600 px or mobile UA, `navigator.deviceMemory`, Safari on a Mac): iPhone
  640 MB, phone 640 (2 GB or less: 400), iPad 900, computer 1,400 (4 GB or less: 800), Mac Safari 1,100; of JS heap
  (`performance.memory`; where the browser has none, Safari: the pools' CPU bytes + the model scene's arrays + 120 MB) +
  GPU (`renderer.info.memory.total`) + canvas (drawing buffer x 40 bytes a pixel). Each second: above 0.85 x budget the
  idle items of all pools go, least recently used first, by bytes, to 0.7 x budget. Pools: `places` (tiles not reached by
  the last 4 walks of the tree and not drawn for 1.5 s; whole places out of reach; search copies of place data 30 s after
  the last search), `base` (imagery not drawn in the last 2 frames, levels 0 and 1 stay), `globe` (while the globe rests:
  the line layers' and terrain patches' arrays, made again at the next draw). At most `max_places` places loaded (phone 2,
  computer 4): a new place frees the one least needed (distance / reach, not drawn for 2 s). Fetches at once: phone 4.
- **Tiers only under pressure** (rule 6): when the smallest of the last 5 counts is over the budget (garbage is not
  pressure), tier 1 (places' screen-space error x 1.5, imagery cap 32 and one level coarser, pixel ratio 1.5), then tier 2
  (x 2, cap 20, two levels coarser, pixel ratio 1); back one step after 15 s under 0.78 x budget. Stated in one line on
  screen (`#memNote`, with a "Full detail" link that adds `?mem=full`), in `getView().quality`, `describeView().quality`
  and its text, `docklands.memory()`. `?mem=full` (no budget, no tiers), `?mem=<MB>`, `?mem=ios-phone|phone|desktop|...`.
  Everything still loads as the view comes closer.
- **Crash recovery.** sessionStorage `moglob.run` (per tab; it survives the reload after a crash) is set at start and on
  `visibilitychange` visible / `pageshow` persisted, removed on `pagehide` and when hidden (a tab iOS ends in the background
  is not counted). A start that finds it: budget x 0.7 (second time x 0.5), tier 1 floor, max places - 1, one line "moglob:
  restarted after the last visit ran short of memory, so lighter detail". The page never reloads itself: no loop; a clean
  reload clears it. Trap: in Chromium a sessionStorage write in a reload's `pagehide` handler is lost, and CDP `Page.crash`
  leaves a dead Playwright page: the test blocks `removeItem('moglob.run')` instead.
- **Load less at start.** Buildings tile by tile (`build.js buildingTileKeys`, a per-tile building index; the same
  geometries, in the same order). The boot screen shows the step (`#bootStep`, the HUD text) and ends with the first model
  frame; the layers then load behind it with "Loading the layers: n of 34 (id)". On a start away: the light layers
  (search, routes, drone, plotter, kml, locate, xr) when the globe is still for 1.5 s, the rest when the model takes the
  view or the menu's Layers pane opens (`STATS.heavyWhy`); `?eager=1` loads them at once (sw-check uses it).
- **Far from the model.** With the globe's centre more than 200 km from the model box, the model's buildings are given up
  (`STATS.modelDrop`), and built again one tile a task (`rebuildBuildingsSlowly`) within 60 km or when the model takes the
  view. When the globe rests (8 s in the model, eye low): places freed (`G.placesRest`), base imagery, skeleton cells,
  three.js render lists (`renderer._renderLists.dispose()`: r186 keeps a scene's list, and so the geometries of its last
  frame, until 10 frames pass without it; a page that draws on demand may not draw 10 frames for minutes).
- **Measured** (390 x 844 @2 and 1280 x 800, SwiftShader WebGL 2 unless stated; before = the branch point 3a97a16a served
  from a copy, after = this branch; "peak" = largest of JS heap + GPU + canvas sampled every 250 ms; renderer = the tab's
  renderer process PSS; browser = all processes):

  | size, backend | scenario | first useful frame (s) | peak heap + GPU + canvas (MB) | renderer process (MB) | all browser processes (MB) |
  |---|---|---|---|---|---|
  | 390 x 844 @2 | cold start, Docklands | 29.6 -> 7.8 | 587 -> 558 | 785 -> 552 | 1,343 -> 1,124 |
  | 390 x 844 @2 | cold start, globe | 19.2 -> 31.3 | 830 -> 411 | 1,018 -> 734 | 1,711 -> 1,251 |
  | 390 x 844 @2 | fly: Docklands, Dublin, Berlin, Manchester 20 km, York 1 km, back | 28.5 -> 9.5 | 1,132 -> 836 | 1,161 -> 1,088 | 2,235 -> 2,231 |
  | 390 x 844 @2 | London 11 km straight down | 26.6 -> 17.9 | 784 -> 598 | 1,099 -> 749 | 1,601 -> 1,459 |
  | 390 x 844 @2 | the UK from 500 km | 41.0 -> 15.1 | 910 -> 542 | 1,145 -> 652 | 1,750 -> 1,424 |
  | 390 x 844 @2 | León, then Sarajevo | 23.4 -> 22.2 | 939 -> 546 | 1,061 -> 624 | 1,854 -> 1,520 |
  | 1280 x 800 @1 | cold start, Docklands | 29.6 -> 7.1 | 724 -> 572 | 773 -> 543 | 1,298 -> 1,201 |
  | 1280 x 800 @1 | cold start, globe | 55.0 -> 19.9 | 743 -> 466 | 1,098 -> 682 | 1,584 -> 1,227 |
  | 1280 x 800 @1 | fly: Docklands, Dublin, Berlin, Manchester 20 km, York 1 km, back | 28.3 -> 7.0 | 1,124 -> 1,105 | 1,120 -> 1,154 | 2,175 -> 2,656 |
  | 1280 x 800 @1 | London 11 km straight down | 43.1 -> 22.3 | 895 -> 696 | 1,120 -> 770 | 1,782 -> 1,546 |
  | 1280 x 800 @1 | the UK from 500 km | 25.5 -> 22.3 | 929 -> 468 | 1,022 -> 637 | 1,763 -> 1,350 |
  | 1280 x 800 @1 | León, then Sarajevo | 26.1 -> 16.7 | 818 -> 646 | 997 -> 699 | 1,772 -> 1,653 |
  | 390 x 844 @2, WebGPU | cold start, Docklands | 21.5 -> 4.3 | 826 -> 774 | 843 -> 673 | 1,542 -> 1,551 |
  | 390 x 844 @2, WebGPU | cold start, globe | 16.5 -> 13.0 | 960 -> 552 | 1,435 -> 733 | 2,076 -> 1,437 |

  The fly after the change includes a second round trip (Dublin and back), which the run before did not make: its totals
  are not comparable, its peaks are. Heap + GPU after a full collection at the Docklands, first visit -> after the fly ->
  after the second trip: 390 x 844 before 457 -> 838 MB (+381); after 448 -> 537 (+90) -> 545 (+7); 1280 x 800 before 482
  -> 897 (+415); after 462 -> 613 (+151) -> 609 (-5). Steady JS heap after GC at a start on the globe 325 -> 208 MB, León
  375 -> 219, UK 500 km 369 -> 196. The fly at 390 x 844 still goes over the phone budget + 25 % (800 MB) at its peaks (836
  MB, on the returns to the model: the buildings made again while the places go; memory-check FAILS there: open); the governor holds it to tier 2 from
  Dublin on (pixel ratio 1). The globe start's first useful frame is the boot screen's 20 s cap after the model build in
  both runs (software rendering). The GPU process of SwiftShader grows on the long fly (868 -> 899 / 884 -> 1,253 MB) and
  does not give memory back: not a WebKit number. Before = commit 3a97a16a served from a copy; numbers vary by about 10 %
  between runs on the shared 4-core container.

- **Tests.** `node docklands/test/memory-check.mjs --check [--sizes] [--webgpu] [--scenarios ...] [--timeline]`: fails
  when the peak passes the governor's budget + 25 % (moments of garbage), when the heap + GPU at the Docklands after the fly
  is more than the larger of 150 MB and 12 % of the budget above the first visit (the globe's world data, read once and
  kept for search and labels, is about 80 to 100 MB of it: lines, terrain sampler, gazetteer, labels; a computer's budget
  keeps more idle tiles), when a second round trip (Dublin and back) adds more
  than 40 MB, on page errors; scenario `crash` checks the recovery and that a clean reload does not loop. place-check,
  lite-check and far-check now load with `&mem=full` (they test tile rules at full detail; a phone-class budget raised the
  tier at the London nadir view and drew level 12).
- **Lessons.** Measure the whole browser (PSS), not only `usedJSHeapSize`: the sampler in the page cannot run during a
  long task, and the boot peak was inside one. Heap snapshots of a 500 MB page need Node with `--max-old-space-size=12000`.
  A retainer chain through `renderItems < RenderList` or `_renderObjects` is three.js caching the last frame, not our
  code. In software rendering a frame takes seconds: an "idle for 1.5 s" rule freed tiles the tree still wanted (London
  never settled); count walks, not milliseconds. `pkill -f` and `pgrep -f` match their own shell (a pkill in a compound
  command ended it). A background `http.server` stops at 2 hours: later runs measure nothing (start a new one on another
  port).
- **Open.** A measurement on the owner's iPhone (Safari Web Inspector, Timelines > Memory; the budget numbers are
  estimates for WebKit); the fly's peak on the phone budget (see the table); the globe's world data (about 100 MB) stays
  once read; the model's other arrays (roads, terrain, layers: about 150 MB) stay while far away; ImageBitmaps of place
  ground textures are kept after upload.

## Cinematic courses 2026-11-01
API 1.5.0 adds plan_sweep/start_sweep/get_sweep/stop_sweep (18 tools total). camera-sweep.js builds a pure eased course; api.js owns preview, playback, cancellation and the accessible Views menu. One start call returns immediately; rAF playback needs no further host calls, avoiding WebMCP registration churn from per-step calls. Model only, no collision routing. Preserve photo lens/tilt and the page clock. Tests: docklands/test/camera-sweep.test.mjs and sweep-check.mjs.


## 2026-11-01T04:24:27+00:00 — Cinematic requirements and active work

Owner: smooth curved eye paths and separate camera attention/fixations; low city routes follow streets and gaps around buildings, look upward, favour dramatic reveals and sun/moon only where the actual selected-time geometry permits. Building crossing is allowed only for explicit interior, underground or reveal intent, not low city routing. Current increment adds independent eye/gaze motion and inspectable geometric composition scores; it must not claim automatic road routing/clearance or vision-model aesthetic judgement until implemented and tested. Preserve continuous live rendering: temporary screenshots for evaluation are not a replacement for model/data.

Parallel work: a conservative Factoidal FILTER-locality source fix is under focused Lean tests; unknown functions/global backendLocal theorem must remain guarded. A separate agent is testing feasibility of road graph routing and building-prism clearance. No extra clones; disk free measured2.6GB, so avoid full package release builds while space is tight.


## 2026-11-01T04:32:53+00:00 — moglob visual identity first cut (local)

Original horizon identity integrated in loading screen, menu, SVG and mobile icons. Guided damped 3D centres and perspective align into circular seeds, then designed letter contours; 2D projection, no additional WebGL context, no boot delay, stops on boot completion and hidden tabs. Aurora UI palette. Upward 100 km cue samples API eye height once per second; starts in space stay quiet, rearm below 98 km, reduced motion keeps text only. Public inspect hook moglob.identity.state; event moglob:space-entry. Delivery package: /Users/danbri/working/moglob-pm/.

Validation: dynamics 3/3; npm run check passed; npm test 170 passed, one skipped; real Chrome 390x844 DPR3 and 1280x800 DPR1 passed app readiness, menu SVG, no overflow, reduced motion, boundary notice, zero page or console errors. Lettering is first-cut vector interpretation; similarity review remains preliminary, no trademark clearance. A full crossing and return inside a sampling interval can be missed. Local only: automatic approval review rejected remote publication as outside the current local integration authorization.


## 2026-11-01T04:32:55+00:00 — Curved camera and independent gaze increment

Page API1.6 adds arc-length-reparameterized curved eye paths, quintic start/stop easing, independent timed gaze targets and holds, WGS84 via points, optional composition-subject metadata and explicit unconstrained/interior/underground intent. Via points preserve coordinates by requiring lift/bend0; curves between them may overshoot, so no collision guarantee. City policy remains unavailable until exact checked-segment playback is ready. Default destination attention is explicit; no sun/moon shot search or image aesthetic model is claimed.

Validation: npm run check passes; full npm test170pass/1skip,171total. Composition projection agrees with THREE matrices across roll/lens/VZ. Browser smoke passes planning/playback/endpoints/clock, stop/Escape/reduced motion, stale camera/lens/VZ, failure cleanup and menu. Actual mid/endpoint frames inspected at docklands/test/out/sweep/. Model scene is physical Y; camera scaling handles VZ, so preview physical heights must not be multiplied again. Roll is degrees, lens angles radians. State polling avoids timing assumptions under CPU load.

Maintenance: moved fixed benchmark windows into a shared test fixture; exact query strings match recorded Node/Chrome evidence. Locale scanner only sees tracked paths, so run required checks after staging new files as well. Unrelated identity/index/manifest edits in the shared checkout were preserved and excluded from this change.


## 2026-11-01T07:01:44+00:00 — Checked city road flights, API1.7

Implemented a bounded grade-aware road graph/A* over the existing detailed-model roads, lazy continuous inflated building-prism checks, courtyard holes/elevated parts, checked3D endpoint connectors, rechecked simplification and exact polyline playback with per-segment quintic easing. No cubic corner cutting. Model cache retains ONE option variant. Current real-model graph48024nodes/49560segments/41803prisms; documented demo979m/43points. Actual road height default8m; gaze looks80m ahead/up30deg unless explicit fixations supplied. City duration defaults~8m/s, max600s, requires average≤12 and eased peak≤20m/s.

Named-view destinations resolve near the CAMERA EYE, not look target; place/point destinations resolve near their coordinates. Requested/resolved coordinates and horizontal/vertical/3D offsets are explicit. Source credits are included without a blanket licence grant. City clearance is ONLY static base-model building prisms and bounds: not terrain/decks/trees/cranes/moving/unmapped objects. Interior/underground/unconstrained remain separate unchecked intents. Failure never uses a direct-flight fallback or relocates the camera.

Independent review fixed unsafe huge-coordinate loops, vertical overflow and controls clamping. Checked mode rejects alternate pixel/globe/XR/drone/follow cameras, autoRotate and damping. Camera setting changes interrupt; real owner controls are preserved, incompatible rotation/damping cancellation restores ordinary navigation. Full suite185pass/1skip (186total); npm run check passes. Actual Chrome city playback passed at VZ1 andVZ3 with source/speed/connector/gaze/named-view assertions and zero pageerrors. Later owner gates covered by3pure tests, not another browser run. Screenshot is illustrative only: HUD/render may be stale after fixture restoration; exact physical played eye was separately asserted clear (about7.6m above terrain in captured test record).

Usage/documentation: https://github.com/danbri/londat/blob/main/docs/city-flight-routing.md ; Menu→Views→Access→Cinematic flight→City roads. Default named-view may have no nearby road; use the documented low-road starting share link and explicit city destination. No automatic image-aesthetic or sun/moon shot choice is claimed; concrete sky research/limitations are appended to that document.

## SDF characters (2026-12-14)

Owner, 2026-12-14, with `Ring-world.sexpr` from Lucid Goose: "Example sdf character. I want these to roam our opendata
opensource google earth replacement, with ai apis infusing them with unpredictability".

Files: `docklands/layers/characters.js` (the layer, id `characters`, on by default, Menu > Layers, group `layers/sim`),
`docklands/sdf/lucid-sexpr.js` (vendored unchanged from glitchcan-minigam `lucidleangoose/src/engine/lucid-sexpr.js`),
`docklands/sdf/lucid-mesh.js` (CPU evaluator and surface-nets mesher, no imports), `docklands/sdf/mesh-worker.js`,
`docklands/sdf/characters/*.sexpr` (six figures; five copied from `lucidleangoose/lucid-sexpr/`), the page tools
`list_characters` and `steer_character` (api.js, API 1.13.0), `cwplans/tools/character-brain.mjs` (optional AI endpoint),
`docklands/test/lucid-mesh.test.mjs` (in `npm test`).

How it works:
- Shape: each .sexpr is parsed in a worker, evaluated with Lucid's own distance and colour rules (lucid-shape.js,
  lucid-compiler.js: lcRotate order z, y, x with the sine sign reversed; a box `:size` is the half size; smooth union mixes
  colour as well as distance) and meshed by naive surface nets at 40 cells on the longest side. Scaled to `?charsize=` m
  (default 5) on the longest side of the first pose's own vertices (since 2026-12-14 evening; before, the padded meshing
  box, which made figures a little small and lifted the feet up to two coarse cells off the path), feet at y 0, +z forward. Unsupported nodes throw with the node name:
  plane, repeat, displace, customExpr, select, mat4, quaternion and axis rotations. Of 32 files tried from
  `lucidleangoose/lucid-sexpr/` 26 meshed; the failures were displace, repeat, plane and one undeclared variable.
  Cost: 0.3 s (Ring world) to 15 s (csg/chunky-parametric) on the VM's CPU, hence the worker.
- Motion: on the model's OSM footpaths and roads (`A.lines` k `foot` or `road`, not tunnels), as the pixel-style walkers
  (styles.js). At a polyline end the character takes another polyline that starts within 8 m, else turns back. With a
  goal, it takes the joining polyline whose far end is nearest the goal (greedy, not a route search; it can stall in a
  cul-de-sac). Height from the path's own y (bridges right). Why paths and not straight lines: `groundAt` is the terrain
  without buildings, so the first version (straight to random goals) walked through buildings.
- Behaviour sources, newest wins until `until`: local (seeded random walk, moods calm/curious/excited/sleepy/grumpy/
  playful, every 3-12 s), agent (steer_character, default 60 s, at most 600 s), ai (the endpoint, 30 s).
- AI: no key in the page. `?charbrain=URL` adds a menu tick; only after the tick does the page POST, one character every
  15 s, with its name, kind, mood, doing, said, lon/lat and features_at near it (public OSM/Wikidata names). The visitor's
  own location is never sent. `character-brain.mjs` calls the Claude Messages API (Sonnet by default; no Haiku without the
  owner's agreement) with the key from the environment; it has not been run against the API yet (no key in the session).
- Drawing: one Mesh per character, MeshStandardNodeMaterial with vertex colours, `layers.enable(7)` so the Line drawing and
  Vector CRT styles draw its edges (checked in Line drawing). Speech bubbles are DOM, hidden in the pixel style. The page
  draws on demand, so the layer calls `ctx.draw()` each frame while a character is within 2.5 km of the eye: continuous
  drawing while the layer is on and characters are near. They respawn round the view when it moves more than 1.5 km.

Not done: the globe (other cities: Sarajevo, León, Berlin, Stuttgart) has its own loop (`G.onFrame`, log depth); the
characters are in the model box only. No memory-governor pool yet (13 geometries, about 0.97 MB). No raymarched close-up:
the mesh is the only form. Lucid rigs (`rig` blocks) are not played (see "Shape animation").

Checked 2026-12-14 in headless Chromium (WebGL 2 fallback, SwiftShader): 6 kinds load, 8 characters walk on streets near
West India Docks, a steered character moved 111 m in 25 s, a mock endpoint got 4 requests and the answers showed as
bubbles, the Line drawing style shows the dragon's outline. Not checked on a phone or a real GPU.

### Shape animation (2026-12-14, evening)

Owner asked whether the characters animate. Before this, each kind was one mesh at time 0: limbs never moved.
- `lucidField(doc, { time })` evaluates the scene at that time (`$time` was fixed at 0). `usesTime(doc)` says whether any
  expression reads `$time`. `fieldBounds(f, search, n)` is the coarse box search, now separate.
- `mesh-worker.js`: for a file that reads `$time`, with `frames` and `period` from the layer's `ANIM` table, it meshes
  `frames` poses at time = i * period / frames, all in ONE box (the union of coarse boxes, n 24, at four times), so all poses
  get the same scale and foot offset and swap without a jump. The layer scales and places every pose with the transform of
  the first pose.
- Layer: while a character walks (moving, on a path, not spinning) its `mesh.geometry` is the pose for its walk phase,
  `P[floor(frac(c.ph / 2pi) * frames)]` (one stride per turn of `c.ph`, which also drives the hop); when it stands, pose 0.
  A geometry swap is a pointer change; no per-frame meshing.
- Which kinds animate: only `walk-test.sexpr` (its four legs turn by `legSwing * sin(time * walkSpeed)`, walkSpeed 2, so
  `ANIM['walk-test'] = { frames: 8, period: pi, res: 40 }`). The other five read no `$time` and have no limb parameter:
  `puppy.sexpr` has `tailWag`, but it turns a y-axis capsule about its own y axis (and by at most 0.5 degrees, Lucid angles
  are degrees), so it changes nothing visible; hippo, pink elephant, ring world have only size, smoothness and colour
  parameters; draggo2 has `eyeGlow` (colour only). No walk wobble was added: it would need new character art. None of the
  six has a `rig` block, so Lucid Goose's `lucid-rig.js` (`createLucidState(doc).step(dt)`) was not vendored; note it
  imports `lucid-dynamics.js`, so it is not a single file. To add an animated kind: a file whose limbs read `$time`, and a
  line in `ANIM`. Checked candidates in `lucidleangoose/lucid-sexpr/`: wolf (displace), snowman (repeat) and chunky-walk
  (physics variables) do not mesh here.
- Costs, measured 2026-12-14: Node on the VM, 8 poses at 40 cells: 555 ms box search + 375 ms per pose, 417 KB (1,075
  vertices, 2,148 triangles per pose). Headless Chromium worker: 4.3 s for walk-test (475 ms per pose), against 0.2-0.9 s
  for each static kind; total geometry for the six kinds 0.97 MB (walk-test 417 KB, ring world 242 KB, the rest 51-106 KB).
  `ctx.stats.characters.meshes` gives poses, ms, frameMs and bytes per kind. At 32 cells: 247 ms per pose, 263 KB.
- Test: `docklands/test/lucid-mesh.test.mjs` "time": only walk-test reads `$time`; at time pi/4 the body distance is the
  same and the distance near the front left foot differs; the two meshes differ; puppy does not change with time.
- Checked in headless Chromium (WebGL 2 fallback, SwiftShader), `?layers=characters,trees`, set_time 12:00Z: the walk-test
  character's mesh took all 8 pose geometries within 6 s of walking; two of them, cloned 4 m above the street and rendered
  by the page, show the legs straight (pose 0) and in diagonal pairs swung fore and aft (pose 2). In the follow camera at
  4 fps the figure is small and the legs were hard to see; in one side view its legs were hidden behind a raised kerb or
  podium face (the path's y is lower than the deck it is on there; not looked into). Not checked on a phone or a real GPU.
