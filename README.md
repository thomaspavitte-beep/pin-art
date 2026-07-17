# Pin Art

A digital version of the classic pin-art desk toy. Drop in an image, a video,
or your webcam, and roughly 13,400 metallic pins extend in relief so the
picture reads through light and shadow — just like pressing your hand into
the real thing.

**[Live demo →](https://thomaspavitte-beep.github.io/pin-art/)**

## Features

- **Image upload / drag-drop** — any photo gets sampled onto the pin grid
- **Webcam** — live mirror mode, pins ripple as you move
- **Video files** — play a clip and watch the pins animate the motion
- **Text mode** — type a message and watch it appear in the pins live
- **Pointer press** — hover the board to push pins in under the cursor
- **Click ripple** — tap to send a ring rolling across the board
- **Invert / depth / flatten** controls, plus PNG export from any camera angle

## How it works

An offscreen canvas samples the source image (or video frame) down to the
pin grid resolution and converts it to per-pin luminance. Each pin is driven
by a critically-damped spring toward that target depth, so images "press in"
with a radial wave rather than snapping, and motion in video/webcam input
naturally ripples across the board as targets keep changing.

All ~13,400 pins render as a single `InstancedMesh`, with depth displacement
done per-instance in the vertex shader (not by updating instance matrices),
which is what keeps thousands of animated pins fast.

## Run locally

```bash
npm install
npm run dev
```

Built with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/).
