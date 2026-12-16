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
| Space | Jump |
| C | Crouch |
| Esc | Pause and release the mouse |
| F | Toggle free camera |
| Space / C | Rise / descend in free camera |
| P | Download a PNG at the current internal resolution |
| M | Mute / unmute |

**Settings** changes sun elevation, wind intensity, sound, look speed, head motion and rendering resolution. Footsteps have their own gain control, initially 50% of the original level.

Settings shows the internal render dimensions directly under the resolution label. Auto starts at the window’s backing resolution and adapts to performance. Native tracks the window without frame-based scaling. At 16:9 the 4K, 5K, 6K and 8K presets render 3840 × 2160, 5120 × 2880, 6144 × 3456 and 7680 × 4320. All modes preserve the view and respect the device texture limit and a total pixel budget equivalent to 8K. A larger render than the window is downsampled for display. Open `/?res=4320` to preview 8K without changing the saved resolution.

Enable the performance overlay to read the actual internal size and frame timing. The idle menu limits frames to save power when the overlay is off. Use **Return to start** to get back to the original ridge.

## Visit the new terrain

These links start on foot in the same streamed world. They use the default seed 7109. **Return to start** goes back to the opening ridge. Add `&stream` for a readout of the ground under the camera. A spice percentage is a relative concentration from the terrain generator.

| Visit | What to try |
| --- | --- |
| [Mineral basin](http://localhost:5173/?region=spice) | Watch the low copper haze rise in gusts. At zero wind only a faint mineral tint remains between the ripples. |
| [Bare flats](http://localhost:5173/?region=flats) | Cross a shallow, gently rolling pan. Compare its low relief to the surrounding slip faces. |
| [Deep desert](http://localhost:5173/?region=worm) | Start on a compact patch high on a ridge. Jump, listen to the impact, then walk onto loose sand and compare the sound. |

The starting ridge overlooks the rich pan to the left of the sun-facing route. Two basins near the original cliffs have fixed locations to make comparisons repeatable. Farther out, the world seed determines basin locations, orientation, size and mineral deposits. Each pan reserves a gently undulating central apron. The harvester and worm encounters are still future work.

### Open sand and rock

The design draws on [Herbert’s glossary](https://andrejjh.github.io/duneToI.html) for the scale of a crawler and the impact sound of compacted drum sand. The [crossing in Book II](https://www.sparknotes.com/lit/dune/section6/) informs the contrast between rock refuges and exposed sand. [Mining in worm habitat](https://en.wikipedia.org/wiki/Sandworm_%28Dune%29) motivates the overlap between mineral deposits and deep sand.

`Terrain.conditions(x, z)` samples the loaded terrain for rock, flatness, spice, worm habitat strength, a territory flag and drum-sand intensity. A continuous field approximates sand depth across kilometres. Large massifs reduce that depth around their buried shoulders, while exposed rock excludes habitat. Rich basins have deep sand under their floors. Locally compacted patches can ring underfoot. The 135 m shelf reach, habitat threshold, compaction profile and colour treatment are game design choices. No danger or damage is active.

## Test terrain streaming

Open `/?stream&res=2160` for the 4K test view, or `/?stream` to keep the selected resolution. The overlay shows player X and Z in metres, the steady tile count, completed shifts and the latest background load time, including GPU staging. This last number spans multiple frames. Use the frame timing next to FPS to spot stalls.

1. Enter the desert, press F and hold Shift + W. Use Space to gain altitude. The old wall at Z = 660 m should pass after about 13 seconds at full speed. Fly past Z = 1400 m to evict the starting tile. Watch for holes at the horizon, shifting shadows and seams across crests.
2. Press F to land, walk on sand and jump. Set wind to zero and revisit your trail in the same run after flying away. Prints should return in place. **Return to start** deliberately clears the trail and reloads the original ridge.
3. Repeat with `/?stream&webgl` to exercise WebGL 2. Test diagonal motion, reversals and changing sun elevation during a load.

## World and renderer

- `src/terrain.ts` generates deterministic dunes, rock groups and rubble in world coordinates. The starting massifs retain their authored layout. Try `/?seed=42` for a different world. The default seed is 7109.
- `src/terrain.worker.ts` and `src/stream.ts` move a 2.32 km square height field around the player, including a 40 m border for sampling. Each shift copies the overlap, fills the exposed strips, recomputes lighting and builds meshes and wind wisps for incoming 160 m tiles. The renderer keeps 184 active ground tiles. A one-axis shift replaces 14. Nearby sand keeps its original refinement.
- `src/landscape.ts` stages GPU uploads across frames. Once ready, the new meshes, collision and lighting switch together and outgoing meshes are disposed. The old and new shadow maps blend for one second on local moves. If generation falls too far behind, travel pauses until the ground is ready. The former fixed wall is gone. Precision of fine details will eventually degrade very far from the origin because rendering uses 32-bit coordinates.
- `src/world.ts` sets up Babylon.js and loads its shader compilers locally. WebGPU uses 4× multisample antialiasing by default. Use `/?noaa` to save GPU memory. Use `/?webgl` to test WebGL 2. Serve from localhost or HTTPS for WebGPU.
- `src/mesh.ts` refines curved crests from 1.25 m spacing to 31.25 cm and stitches the surrounding terrain to those finer edges.
- `src/ripples.ts` refines nearby sand on a grid of about 2 cm using instanced triangles. The wind field in `src/shaders/ripples.glsl` drives both surface height and lighting. Displacement is strongest within 6 m of the eye and fades to filtered shading at 11 m. Boot impressions share the same edges and compress the ridges. This fine relief leaves the collision surface and camera motion unchanged.
- `src/shaders` handles sand, rock, atmospheric light and airborne dust. `src/shaders/moons.glsl` shades two fixed moons with cratered terrain, sunlight and reflected light. Changing the sun elevation changes the direction of both crescents. Terrain shadows follow half-cell rays in light space. The penumbra widens with caster distance, and cubic filtering smooths the receivers. The sun has a fixed azimuth. Heat distortion and blowing sand are visual approximations.
- `src/player.ts` uses the terrain height field for traversal. The free camera is a development tool. It can bypass steep slopes. Look down to see your clothes and boots. Free camera hides the body and its shadow.
- `src/outfit.ts` builds the layered sleeves, leggings, gloves and boots. `src/robe.ts` drapes an ankle-length linen robe and open mantle over both legs. The folds follow the knees and respond to wind. The hem uses a simple collision check against each shin. `src/pose.ts` poses the limbs against the ground and supplies the same joints to the shadow shaders. `src/gait.ts` supplies foot positions for the boots and sand impressions.
- `src/shaders/shared.glsl` grades the landscape, sky, drifting dust and clothing together. The sun elevation still drives direct and ambient light.
- `src/tracks.ts` sends local triangles to a worker for subdivision beneath each foot. `src/sole.ts` models a loose sand bed. The heel and ball press into the surface, then the worker shifts loose grains between neighbouring samples according to slope before estimating self-shadowing. The shader gradually fills the deformation. Prints last 32 seconds at 100% wind. At zero wind, erosion stops. Distant tracks are reconstructed when you return during the same run. The original mesh is restored when the last contact expires. This is a visual effect and does not alter player collision.
- `src/sound.ts` synthesizes the wind, distant tones, breathing, footsteps and underground sounds using Web Audio. No recorded samples or remote services are needed.
- The emblem, wordmark, terrain and materials are original. Fonts are Jost and IBM Plex Mono via Fontsource.

## Check the build

```sh
npm test
npm run build
npm run preview
```

Tests cover basin clearances, mineral drift, drum sand, terrain streaming, bounded tile coverage, repeat visits, ripple geometry and transitions, shadow response and alignment, boot deformation and seams, track expiration, movement, footfalls, camera limits and resolution. The build type-checks the TypeScript and emits the static application in `dist/`. Open the preview URL and verify entry, mouse capture, movement, pause, free camera and screenshot capture on the target GPU.
