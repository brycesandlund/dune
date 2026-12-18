# Sirocco • The Great Erg

A first-person desert survival prototype for desktop browsers. Water is the sole survival resource. A day is one hour of active play with the sun above the horizon for 30 minutes. New runs start six minutes before sunset. Esc, losing focus and closing the game stop the clock.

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
| E | Recover supplies or an instrument at a flagged post |
| Q | Raise or lower a recovered field scope |
| T | Set or cancel a recovered thumper. Face the incoming bearing, then press Enter to plant |
| Scroll wheel or trackpad | Step between 2×, 4× and 8× or adjust thumper diameter. Otherwise zoom the paracompass |
| G | Bring in a sandstorm in a test world |
| B | Call a worm while standing in worm territory in a test world |
| F | Toggle free camera in test worlds |
| Space / C | Rise / descend in free camera |
| P | Download a PNG at the current internal resolution |
| M | Mute / unmute |

**Settings** changes wind intensity, sound, look speed, head motion and rendering resolution. Footsteps have their own gain control, initially 50% of the original level.

Settings shows the internal render dimensions directly under the resolution label. Auto starts at the window’s backing resolution and adapts to performance. Native tracks the window without frame-based scaling. At 16:9 the 4K, 5K, 6K and 8K presets render 3840 × 2160, 5120 × 2880, 6144 × 3456 and 7680 × 4320. All modes preserve the view and respect the device texture limit and a total pixel budget equivalent to 8K. A larger render than the window is downsampled for display. Open `/?res=4320` to preview 8K without changing the saved resolution.

Enable the performance overlay to read the actual internal size and frame timing. The idle menu limits frames to save power when the overlay is off. Latitude and longitude are shown only in the pause menu.

## Crossing worm territory

Movement builds vibration in deep sand. The hollow sound of compacted drum sand is a warning to stop or turn back. At maximum sensitivity, ordinary walking takes about 44 seconds to attract a worm, sprinting about 23 seconds and crouch-walking about four minutes. A walk on fully compacted drum sand takes just three seconds. A hard landing there can spend almost the entire margin in one impact. Break your rhythm with pauses or head for shallow ground to let vibration subside.

Watch for a plume of sand rising above distant ridges. Smaller worms start about 550–900 m away. The largest can throw up a visible plume 2.6 km out in open desert. Dunes can still block your view and a narrow valley can shorten the approach. Listen for the direction of the rumble. Stopping leaves the worm aimed at your last position. Loud movement can still turn it toward you until it commits. Reach bedrock if you can. In open sand, watch what the plume does.

- **Forward charge** — Get to rock early or crouch and slip quietly across the path on loose sand. After the first boom, listen for the rolling grind of the head cutting across the dunes. Small worms can be dodged with a sideways sprint after the head rises. Some giants charge at nearly 64 m/s. If you’re still on their line when they surface, even a full sprint may be too late.
- **Strike from below** — When the plume disappears, watch for the ground to ripple and listen for a dry rattle underfoot. Sprint out of the ring before the floor opens. The centre stays fixed, even if you keep making noise.

Camera shake starts only within 42 m of the rim, so use the sand and sound as your warning. Jumping cannot clear a mouth. A hit ends the run even with full water. A miss buys a short respite.

Worms range from 18 to 450 m across. Before terrain checks, 41% of natural rolls exceed 92 m and 3% exceed 150 m. The largest need a long stretch of open sand to spawn. A new approach in open desert takes roughly 25–104 seconds of active play. The biggest worms take about 65–104 seconds. They cover the same long sightlines at a faster cruise. Movement and terrain change the actual time to contact.

There is no cooldown. Every time you build up enough vibration you risk another pursuit, even if worms are already closing in. Each tracks a separate path and can catch you. Several can approach from different directions or funnel through the same pass. The game simulates up to six at once. If you keep moving at that limit, vibration continues to build and the next footfall can attract a replacement as soon as a slot opens.

Timing, sizes and the committed charge are gameplay choices. [The desert crossing in Book II](https://www.litcharts.com/lit/dune/book-2-part-7) informed the importance of quiet movement, drum sand and rock. [WIRED’s interview with the effects and sound teams](https://www.wired.com/story/dune-sandworm-vfx/) informed the visible wake and the way the approach sounds before the creature surfaces. The game builds the mesh, displacement, particles and sounds procedurally.

## Sandstorms

A rolling wall of dust roughly 720 m tall and 1.32 km deep sweeps across the world at 22 m/s. Its position follows the run seed and the game clock, including across saves. A fixed point sees one front about every 40 minutes of active play, with irregular gaps. The crossing lasts about a minute. A low rolling roar carries 2.5 km ahead of the front. A high dust layer dims the sunlight, then low sheets of grit race ahead of the wall. Inside, sand streams past in crosswinds. The wind rises over the last 260 m and the thickest dust obscures objects more than a few metres away, even through a scope. The storm itself deals no damage. Water loss and worm encounters continue.

## Survival and saving

The silhouette at the bottom left drains from the head down. Travel in shade or at night and avoid unnecessary sprinting and jumping. Air temperature peaks after noon and cools until just before sunrise. Direct exposure is sampled from the moving terrain shadow field. Dehydration changes breathing, adds a heartbeat and darkens peripheral vision. The last 15% also reduces sprint speed. Emptying the reserve ends the run.

The open desert cools to −5°C (23°F) at 05:00. Afternoon highs vary from 56°C to 60°C (133–140°F) at 14:00. Each day's high is determined by the saved calendar and elapsed days, so resuming a run keeps the same weather. For a peak heat test, open [14:00 on calendar day zero](http://localhost:5173/?stream&hour=14&calendar=0).

The 140°F cap follows the film reference. Herbert’s *Dune*, Appendix I, gives long-term limits of 254–332 K between 70° N and 70° S, discussed in [The Science of Dune, p. 219](https://www.researchgate.net/publication/261064087_The_Shade_of_Uliet_Musings_on_the_Ecology_of_Dune). The daily curve is a gameplay choice.

Starting at sunrise, a full reservoir lasts about 25–26 minutes of steady walking in direct sun without jumping or collecting supplies. Walking through the full 30-minute night costs about 29–30% of a reservoir.

Orange flags mark survey posts. Each post gives up to 35 percentage points of water once per run. The first also grants a thermometer. Once acquired, it shows air temperature above the water gauge. Fahrenheit is the default. Use **Settings → Temperature** for Celsius. Depleted posts stay in place with the beacon off and flag removed.

Look for double-striped flags roughly 55–86 m around the first orange post. Turn back toward the starting slopes for the two active tools. Locations vary by run, and you can collect them in any order. Other districts offer a second chance to find missing gear. Walk up and press **E** or tap the prompt. Only orange posts replenish water.

| Flag | Instrument | Function |
| --- | --- | --- |
| Gold | Chronometer | Local 24-hour time above the temperature, plus a horizon icon and the next sunset (↓ 18:00) or sunrise (↑ 06:00). |
| Teal | Paracompass | A north-up terrain map spanning 90–540 m (180 m by default), with your position and heading at the center. Black areas are unexplored. Colored diamonds mark unclaimed flags on revealed ground. |
| Blue | Hydration monitor | Water percentage, estimated play time left at the current loss rate, and percentage points lost per real minute. Changes in exertion, shade and temperature affect the estimate. |
| White | Field scope | Press **Q** to look through the wide field lens. Scroll or use **Page Up / Page Down** to switch between 2×, 4× and 8×. The scope remembers its last setting until you reload. |
| Red | Thumper | On deep sand press **T**, face where you want the worm to come from and scroll to set the target diameter. Press **Enter** and get clear. |

[Herbert’s glossary](https://andrejjh.github.io/duneToI.html) describes a rhythmic stake planted in sand to call a worm. In this game any worm territory works, including ordinary deep sand. A clear sandy approach must exist within 15° of the chosen bearing. Actual diameter varies by up to 16% within the species limits. The worm targets the planted stake even if you run, but crossing its path is still lethal. Both types of strike are possible. Plant again immediately to draw a worm from a different bearing. You can have up to five thumper calls active within the six-worm limit. That leaves room for movement to attract a worm even with all five stakes planted.

Scroll up to zoom in or down to zoom out. A distance scale appears briefly while zooming. On foot, you reveal roughly 50 m around your route, including travel before you find the paracompass. Free flight does not reveal terrain. Starting a new run clears all instruments and exploration.

The normal URL uses a same-origin anonymous session. Both Vite dev and preview mount `/api/run` and store the latest run in SQLite at `~/.sirocco-runs.sqlite` by default. Set `ERG_DB` to override the path. The HttpOnly cookie identifies the session. Restoring a copy of the cookie retrieves the latest state, including death. Losing the cookie loses access. The client checkpoints every five active seconds, on pickup, on pause, when a pursuit starts, locks onto a target or ends, and immediately on a fatal strike. A crash or lost connection can lose unsaved progress. Use one tab per run. Position, view, water, world seed, local time, lunar date, used posts, instruments, explored terrain, accumulated vibration and the position and course of every pursuing worm persist. Older single-worm saves resume without the old cooldown. Motion and footprints reset on reload.

The server rejects stale checkpoints, unauthorized water increases and writes to retired runs. Movement and survival are still simulated by the client. This is a local prototype, not a cheat-proof multiplayer service. Hosting the static files alone only supports unsaved test worlds. A deployment needs the same-origin API and persistent storage.

Use **Settings → Customize HUD** to compare sizes and outline weights for the water silhouette. W07 (Large fine) is the default. W01 retains the original outline. The default T03 temperature display switches from a sun to a crescent at sunset and back at sunrise. Drag the preview slider to compare water levels, then select **Apply**. The choices persist in this browser. The [HUD preview](http://localhost:5173/?hud&hour=17.5&water=57) opens the same picker in an unsaved world with a working thermometer. The picker uses sample values and never changes your water reserve.

## Test worlds

Choose **Enable diagnostics** on the start screen or press **Esc** and choose it while playing. You can inspect the current spot, fly with **F**, and change the time in **Settings**. Test progress stays separate from your saved run. Choose **Disable diagnostics** to reload your last checkpoint. In a test world opened with a region, seed or HUD link, the button toggles the overlay in place.

In an unsaved world, choose **Settings → Preview instruments** or [try the full HUD](http://localhost:5173/?instruments&hour=16.8&water=57). Previewing does not claim any items or alter your saved run.

In diagnostics or an unsaved preview, **Settings → Game speed** changes the simulation from 0.25× to 8×. While playing, press `-` or `[` to slow down, `+` or `]` to speed up, or `\` for 1×. Reloading restores normal speed.

Adding `?stream`, `?seed=7109` or a region opens an isolated, unsaved world. These worlds enable free flight, **Return to start** and a time slider in Settings. Add `&hour=0&calendar=4` for a two-moon midnight or `&water=4` for dehydration. Hours use a 24-hour dial and calendar is the starting orbital day. The stream overlay includes air temperature, direct exposure, water use per minute and the illuminated percentage of each moon. Free flight suspends water loss. Active worms continue toward their last target. For multiple worms the diagnostics show the remaining metres on each approach. T marks a thumper target and ↓ marks a retreat. You can safely watch from above, but landing in the path of the strike is lethal.


## Visit the new terrain

These links start on foot in the same streamed world. They use test seed 7109. **Return to start** goes back to the opening ridge. Add `&stream` for a readout of the ground under the camera. A spice percentage is a relative concentration from the terrain generator.

| Visit | What to try |
| --- | --- |
| [Mineral basin](http://localhost:5173/?region=spice) | Watch the low copper haze rise in gusts. At zero wind only a faint mineral tint remains between the ripples. |
| [Thumper and scope](http://localhost:5173/?region=worm&instruments&hour=9) | Both tools are ready on deep sand. Try planting, moving across the path early, then turning to watch with the scope. |
| [Five simultaneous calls](http://localhost:5173/?region=swarm&hour=9) | Start in free flight above five planted stakes. Two giants arrive side by side around 74 seconds. Press + to speed up and − to slow down. |
| [Sandstorm](http://localhost:5173/?storm&hour=15) | Face forward and watch a storm arrive in about a minute. Press G to repeat. |
| [Bare flats](http://localhost:5173/?region=flats) | Cross a shallow, gently rolling pan. Compare its low relief to the surrounding slip faces. |
| [Sandworm encounter](http://localhost:5173/?region=breach) | A 38 m worm approaches across the mineral pan. Stand still to see the full strike or sprint sideways when the head emerges. This test never writes to your run. |
| [Aerial overlook](http://localhost:5173/?region=overlook&hour=7.25&aerial) | Watch the 450 m worm from 200 m above and 305 m behind the ridge. Stay on foot to keep the pursuit running. |
| [Ridge overlook](http://localhost:5173/?region=overlook&hour=7.25) | Stand still on a high dune facing a 450 m worm at maximum range (2,621 m). Watch the plume above the ridge straight ahead. The charge reaches you after about 80 seconds. |
| [Giant charge](http://localhost:5173/?region=colossus&hour=16.7) | A 148 m worm starts 2.35 km away, reaches 56 m/s and strikes after about 69 seconds. Stand still to watch the entire approach. To see it pass, hold C and D together for the first minute, then turn left to follow it. |
| [Strike from below](http://localhost:5173/?region=sinkhole&hour=15.7) | A 104 m worm dives under the pan. Leave the ring when the plume disappears or stay put to watch the floor open after about 36 seconds. |
| [Deep desert](http://localhost:5173/?region=worm) | Start on a compact patch high on a ridge. Jump and take a few steps to attract a worm. Enable diagnostics to inspect vibration, distance and diameter. |

The starting ridge overlooks the rich pan to the left of the sun-facing route. Two basins near the original cliffs have fixed locations to make comparisons repeatable. Farther out, the world seed determines basin locations, orientation, size and mineral deposits. Each pan reserves a gently undulating central apron. Harvesters are still future work.

### Open sand and rock

The design draws on [Herbert’s glossary](https://andrejjh.github.io/duneToI.html) for the scale of a crawler and the impact sound of compacted drum sand. The [crossing in Book II](https://www.sparknotes.com/lit/dune/section6/) informs the contrast between rock refuges and exposed sand. [Mining in worm habitat](https://en.wikipedia.org/wiki/Sandworm_%28Dune%29) motivates the overlap between mineral deposits and deep sand.

`Terrain.conditions(x, z)` samples the loaded terrain for rock, flatness, spice, worm habitat strength, a territory flag and drum-sand intensity. A continuous field approximates sand depth across kilometres. Large massifs reduce that depth around their buried shoulders, while exposed rock excludes habitat. Rich basins have deep sand under their floors. Locally compacted patches can ring underfoot. The 135 m shelf reach, habitat threshold, compaction profile and colour treatment are game design choices.

## Test terrain streaming

Open `/?stream&res=2160` for the 4K test view, or `/?stream` to keep the selected resolution. The overlay shows player X and Z in metres, the steady tile count, completed shifts and the latest background load time, including GPU staging. This last number spans multiple frames. Use the frame timing next to FPS to spot stalls.

1. Enter the desert, press F and hold Shift + W. Use Space to gain altitude. The old wall at Z = 660 m should pass after about 13 seconds at full speed. Fly past Z = 1400 m to evict the starting tile. Watch for holes at the horizon, shifting shadows and seams across crests.
2. Press F to land, walk on sand and jump. Set wind to zero and revisit your trail in the same run after flying away. Prints should return in place. **Return to start** deliberately clears the trail and reloads the original ridge.
3. Repeat with `/?stream&webgl` to exercise WebGL 2. Test diagonal motion, reversals and changing the time of day during a load.

## World and renderer

- `src/terrain.ts` generates deterministic dunes, rock groups and rubble in world coordinates. The starting massifs retain their authored layout. Try `/?seed=42` for a different world. The default test seed is 7109.
- `src/terrain.worker.ts` and `src/stream.ts` move a 2.32 km square height field around the player, including a 40 m border for sampling. Each shift copies the overlap, fills the exposed strips, recomputes lighting and builds meshes and wind wisps for incoming 160 m tiles. The renderer keeps 184 active ground tiles. The view fades to the sky gradient and drifting clouds at 940 m along the grid axes and up to 1 km on diagonals. A one-axis shift replaces 14. Nearby sand keeps its original refinement.
- `src/landscape.ts` stages GPU uploads across frames. Once ready, the new meshes, collision and lighting switch together and outgoing meshes are disposed. The old and new shadow maps blend for one second on local moves. If generation falls too far behind, travel pauses until the ground is ready. The former fixed wall is gone. Precision of fine details will eventually degrade very far from the origin because rendering uses 32-bit coordinates.
- `src/worm.ts` tracks vibration independently of up to six active pursuits. Inside the streamed terrain, the approach samples the full height field for sightlines and rock. Farther out, it queries dunes, basins and buried rock shelves directly from the seed. The sky leaves depth available for distant plumes, while nearby dunes still occlude them. `src/wormRenderer.ts` and `src/leviathan.ts` share immutable geometry and pool per-worm particle buffers and light volumes. Each worm keeps its own wake and audio sources even if a different one becomes the closest threat. `src/wake.ts` keeps 24 seconds of launch positions for the suspended dust, curved sheets of displaced sand and ballistic grains. The moving wave displaces dunes, ripples and boot prints together. Hits use a swept mouth for a forward charge and a fixed circle for a rising mouth.
- `src/plume.ts` starts with a narrow seam of dust. As the head rises, the shoulders throw wider fans of heavy sand and expose the moving ridge at the front. A sun-aligned 64³ grid accumulates optical depth for the cloud, spray, worm and dunes. Near the camera the renderer thins overlapping layers while retaining the full lighting grid. When a worm dives under the player, the airborne spray stops and the sand ripples inward.
- `src/wormSound.ts` layers intermittent calls over a continuous ground rumble. The camera tracks the bearing of the raised jaw or the sand above a buried head, including the tails of impacts. Turning away softens the mix. The rush of air builds with the apparent size of the mouth, and the airborne sound drops in pitch on a pass. The grind rises and falls with distance travelled across the sand. Short bursts of grain impacts play at a lower pitch during a charge and become a dry rattle above a rising worm. Underground strikes attenuate with depth. After a catch the sound surrounds the listener until blackout.
- `src/world.ts` sets up Babylon.js and loads its shader compilers locally. WebGPU uses 4× multisample antialiasing by default. Use `/?noaa` to save GPU memory. Use `/?webgl` to test WebGL 2. Serve from localhost or HTTPS for WebGPU.
- `src/mesh.ts` refines curved crests from 1.25 m spacing to 31.25 cm and stitches the surrounding terrain to those finer edges.
- `src/ripples.ts` refines nearby sand on a grid of about 2 cm using instanced triangles. The wind field in `src/shaders/ripples.glsl` drives both surface height and lighting. Displacement is strongest within 6 m of the eye and fades to filtered shading at 11 m. Boot impressions share the same edges and compress the ridges. This fine relief leaves the collision surface and camera motion unchanged.
- `src/shaders` handles sand, rock, atmospheric light and airborne dust. `src/shaders/moons.glsl` shades two orbiting moons with cratered terrain, sunlight and reflected light. The procedural star field rotates around the celestial pole. Terrain shadows follow half-cell rays in light space. The penumbra widens with caster distance, and cubic filtering smooths the receivers. The worker sweeps along the dominant light axis and blends between successive projections. Heat distortion and blowing sand are visual approximations.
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

Tests cover basin clearances, mineral drift, drum sand, terrain streaming, bounded tile coverage, repeat visits, ripple geometry and transitions, shadow response and alignment, boot deformation and seams, track expiration, movement, footfalls, camera limits and resolution. They check worm triggers, pursuit, escape, collision and checkpoint recovery. Tests also integrate a full day, check temperature and hydration, and exercise anonymous saves, pickups and permadeath. The build type-checks the TypeScript and emits the browser application in `dist/`. Open the preview URL and verify entry, mouse capture, movement, pause, free camera and screenshot capture on the target GPU.
