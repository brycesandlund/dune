# Sirocco • The Great Erg

A first-person audiovisual desert prototype for desktop browsers. Walk a wind-swept ridge at sunset, descend into the lee of a dune, and explore the sandstone towers. This first milestone has no objectives, death or save system. The browser stores only preferences.

## Play locally

Use Node 22.21 or newer. From the repository root run

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Choose **Enter desert** to start the soundscape and capture the mouse. If mouse capture is unavailable, drag or use the arrow keys.

| Input | Action |
| --- | --- |
| W A S D | Walk |
| Mouse or arrow keys | Look |
| Shift | Sprint |
| C | Crouch |
| Esc | Pause and release the mouse |
| F | Toggle free camera |
| Space / C | Rise / descend in free camera |
| P | Download a PNG at the current internal resolution |
| M | Mute / unmute |

**Settings** changes sun elevation, wind intensity, sound, look speed, head motion and rendering resolution. Auto adapts to measured performance and the display size. At 16:9, 4K renders 3840 × 2160. Other aspect ratios preserve the view. Enable the performance overlay to read the actual internal size and frame timing. The idle menu limits frames to save power when the overlay is off. Use **Return to start** to get back to the original ridge.

## World and renderer

- `src/terrain.ts` generates the 1.92 km square landscape using a deterministic noise table. The playable interior measures 1.32 km on each side. Use `/?seed=42` to try a different dune field. The default seed is 7109.
- `src/world.ts` sets up Babylon.js and loads its shader compilers locally. WebGPU is preferred. Use `/?webgl` to test WebGL 2. Serve from localhost or HTTPS for WebGPU.
- `src/shaders` handles sand, rock, the moon, atmospheric light and airborne dust. Lighting uses a terrain skyline sweep at a fixed solar azimuth. Heat distortion and blowing sand are visual approximations.
- `src/player.ts` uses the terrain height field for traversal. The free camera is a development tool. It can bypass steep slopes. Footprints and the walker shadow are projected effects.
- `src/sound.ts` synthesizes the wind, distant tones, breathing, footsteps and underground sounds using Web Audio. No recorded samples or remote services are needed.
- The emblem, wordmark, terrain and materials are original. Fonts are Jost and IBM Plex Mono via Fontsource.

## Check the build

```sh
npm test
npm run build
npm run preview
```

Tests cover terrain generation, shadow response, movement, footfalls and camera limits. The build type-checks the TypeScript and emits the static application in `dist/`. Open the preview URL and verify entry, mouse capture, movement, pause, free camera and screenshot capture on the target GPU.
