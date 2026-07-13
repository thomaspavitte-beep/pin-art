# Pin Art

Digital version of the classic pin-art desk toy. Load an image and ~13,400
metallic pins extend in relief so the picture reads through light and shadow.
Board is 4:5 portrait.

## Status (2026-07-13)

V2 complete: everything below verified working.
- V1: image upload + drag-drop, four procedural demos (hand, orb, type, waves),
  invert, depth slider, flatten, orbit camera, press-in radial wave.
- V2: webcam + video-file live input (springs make motion ripple), cursor
  hover presses pins in, click fires a ripple ring, text mode (live as you
  type), PNG export from the current camera angle.

## Run

`npm run dev` → http://localhost:4637 (strict port, launch config "pin-art").

## Architecture

- [src/board.js](src/board.js) — pin grid (96×140 hex-packed, 4:5), one
  `InstancedMesh` for all pins. Pin extension is a per-instance `aOffset`
  float attribute displaced in the vertex shader via `onBeforeCompile`
  (NOT instance matrices — matrices are set once as pure translations).
  The shadow pass needs the same displacement, hence the patched
  `customDepthMaterial`. Retracted pins are darkened in the fragment shader
  (fake occlusion, `uTravel` uniform). Springs are critically damped.
  Targets are layered per frame in `update()`: **base** (the sampled image;
  stills arrive via the ~0.9s radial `pending` wave, live sources via
  `setBase(..., { wave: false })` every frame) + additive **ripples** +
  a gaussian cursor **press** composed with `max()`.
- [src/sampler.js](src/sampler.js) — draws any drawable source to a
  cols×rows offscreen canvas (cover-fit), returns Float32Array of luminance
  depths. `sample()` re-reads the source each call; the live loop in
  main.js samples the `<video>` source (file or webcam) every frame, with
  the webcam mirrored via the `mirror` option.
- [src/demos.js](src/demos.js) — demo images are drawn procedurally
  (canvas + blur), no image assets in the repo.
- [src/main.js](src/main.js) — scene, raking key light (this is what makes
  the relief read; don't flatten the light angle), RoomEnvironment for metal
  reflections, dark frame + face plate, constrained OrbitControls.

## Gotchas

- `mesh.frustumCulled = false` — shader displacement isn't in the bounding
  sphere, pins at full travel would get culled otherwise.
- Board row 0 is the bottom; sampler flips canvas Y to match.
- **Headless preview tabs pause rAF**, so animations freeze between tool
  screenshots. For verification, use the `window.__pin` debug handle:
  `for (let i=0;i<180;i++) __pin.board.update(1/60); __pin.renderer.render(__pin.scene, __pin.camera)`.
- Cursor press is hover-only (`e.buttons` guard) so it coexists with
  OrbitControls drag; click-vs-drag for ripples is <5px + <300ms.

## Parked / next

- Colour pins (per-instance tints sampled from the image) — Thomas declined
  for V2, could revisit.
- Ghost trails (slower spring release for webcam/video afterimages).
