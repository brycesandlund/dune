# Dune World • Arrakis

A first-person desert survival game for 1–16 players per world. Play alone or meet friends on the same server. Each new world starts at a random time between 06:00 and 09:00 on Day 1, giving the party at least nine in-game hours of daylight. Joining an existing world keeps its clock. At normal speed, daylight and night each take 15 minutes of active play. The current day appears briefly when you enter the world and at each 06:00 sunrise. Water is the sole survival resource.

## Play locally

Use Node 24 with npm. In the repository root run

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Choose **Man** or **Woman** and open **Customize** to dress your traveller and enter a name of up to 20 characters. Names must be distinct within the world, ignoring case. For a suggestion, describe an idea and press **Generate**. Your prompt stays in the browser. You can edit the suggested name. Drag the preview to see the outfit from different angles. Select **Join world** or **New world**. You can customize your traveller while waiting, and change your look on rejoining without losing progress. Choose **Enter desert** for sound and mouse capture. You can also drag or use the arrow keys.

### Meet in a world

- Everyone on the LAN joins one world at the server root. Old seed links also go there. The first arrival selects **Start world** when the group is ready. If they leave, the button passes to the next traveller. If the party sets out while you’re editing, your place is held. **Save & enter** applies your changes, and closing the editor joins with your last saved look. Restarting the server preserves the current world. In-game music follows one shared timeline with individual volume controls.
- Choose **Copy invite**. On one Mac, open the invite in a separate browser profile or private window to play a second character. Tabs sharing cookies control the same traveller. A deliberate new join takes over from the old tab.
- New lives start scattered 84–138 m from a common survey flag among the dunes. The server favours desert away from mines, so expect to travel to find a harvester. Try a [fresh arrival](http://localhost:5173/?campaign=arrival) without changing a save. Look for the double-striped flag, use **Y** within 45 m or compare **X** and **Z** in the Esc menu. Only fellow players and the six story characters have overhead names. A pale blue diamond marks a fellow player.
- When a second traveller joins, salvage yards put out **signal beacons**. You can also buy one at a city market for 20 solari. Cycle to it with **Q**, then click or tap **Signal**. Everyone hears a double chirp. Friends see a turquoise bearing and your name, even without a paracompass. The marked spot stays fixed for 90 seconds of world time as you move. Click again to cancel. Dropping the beacon, disconnecting or going down clears your signal.
- **Esc pauses the world when you’re the only connected traveller.** Resume or another player joining restarts the clock. In a group, opening the menu leaves the world running. The inventory and field notes also leave time running. The traveller who starts the world can choose **Pause world** from the Esc menu to freeze play for everyone, including rescue timers. Choose **Resume world** to restart the clock. Disconnecting the host also releases a pause. Choose **Leave world** to disconnect. Your body stays vulnerable and reserves its slot for 30 seconds. When the last body leaves, the server saves and freezes that world.
- Going down pulls the camera back and leaves a pack by your body. Anyone can collect the equipment inside, including the remaining ammunition, fuel and water flasks. Aim at a pack and press **E** to loot what you can carry. Duplicate items and excess flasks stay behind. Armed NPCs also drop their weapons. A rescue preserves your training and money, and you can pick your gear back up if it is still there.
- If downed, share the server URL. Other travellers see a rescue cross on their paracompass, even in unexplored territory. The HUD points to the nearest casualty even without a paracompass. Travellers with field notes can also check all rescue bearings. A friend can stand within 3 m with a clear line of sight and press **E**. You have **30 minutes of your own connected real time**. The countdown pauses on disconnect, including during the 30-second grace period. After grace you need to return for a friend to reach you. Expiry ends that life and clears personal progress. The same world remains.
- **Respawn at starting point** gives a downed player a choice. Confirm to start a new life at their original landing spot on the current day, with their name, clothes and starting purse. Equipment and learned skills are lost. Older saves without a recorded starting point get a fresh landing in the starting area. Leave the button alone to wait for rescue.
- On the server Mac, **New world** next to **Continue** or **Join world** lets you archive a live world at any time. Confirm to open a fresh waiting room at the same URL. Everyone connected gets an invitation. The clock stays stopped until **Start world**.
- When every connected player is down, any party member can use **New world** to move the group to a fresh waiting room. Previous worlds remain archived on the server.
- The browser remembers each life on that host. Use **Recovery key** in the lobby to save a private code before clearing cookies, changing hosts or moving devices. A new key replaces the previous key. Recovery switches that browser to the recovered set of travellers on the same server. Keep the code separate from invitations.

### Controls

Open **Controls** for the actions your traveller can use. The guide follows your gear, training and current seat or mount. The table below includes actions you’ll discover later.

**Field notes** are a rare find. Recover a journal from a remote salvage yard or Sietch Rih to unlock **N** and the **Field notes** button in your pack. There’s one copy per stocked case. Picking one up leaves your active item in hand. The Atreides handbook is a separate find that teaches sandwalking.

On a phone or tablet, drag on the left to move and push past the ring to sprint. Swipe on the right to look and tap a prompt to interact. The pack opens your inventory and any field notes you have found. **Next** changes items. Hold **Fire** for repeated shots and use **Aim** with scoped weapons. Tap **Crouch** or **Sandwalk** to toggle. Hold **Up** or **Down** to fly. While riding, steer with the stick, tap **Leap** to breach or hold **Dive** to brace against a crosswind. Auto graphics adjusts the resolution to the device and frame rate.

| Input | Action |
| --- | --- |
| W A S D | Walk |
| W / S at a ladder | Face the rungs to climb up or back down. Release to hold, Shift to climb faster, Space to let go. On touch, push the movement stick forward or back. |
| Mouse or arrow keys | Look |
| Shift | Sprint at up to 7.7 m/s on foot. When all connected, standing players sprint for two seconds, world time ramps to 2× over three seconds. Stopping ends the boost. Water, threats and daylight advance together. Revival stays on real time. |
| Space | Jump or get up after a fall. Let the impact finish, then press once |
| C | Crouch or brace against a passing worm |
| X after training | Toggle sandwalking. On sand you take irregular strides and can sprint quietly with Shift. Hard ground restores your normal stride. C takes priority |
| Esc | Release the mouse and open the menu. Play and Resume request browser fullscreen by default. Turn off **Fullscreen on play** in Settings to stay windowed. Esc pauses solo play. The host can pause a group from the menu. |
| Y | Speak to nearby travellers. Enter sends and Esc cancels. Clicking back into the desert dismisses chat without firing |
| E | Revive a nearby traveller, talk, recover supplies, get into the parked ornithopter or use a nearby device |
| I | Inspect your inventory in cycle order and share water. Use the arrow keys and Enter to give water or buy supplies. Worn gear and instruments keep working |
| Q | Advance one item, wrapping from the last to the first |
| G | Drop the active item on the ground. Anyone nearby can pick it up with E |
| Hold Tab | Show your current controls without opening a menu. Scroll for more and release to hide them |
| N | Once found, open field notes for rescue crosses, player signals, water stock and directions to supplies |
| Enter | Speak to someone in front of you. Once trained, type `V: Drop your weapon` to compel a guard. With ancestral memory you can also ask a question when alone |
| Shift + Enter | Consult ancestral memory even near a speaker, after the ritual |
| Left click with a Hunter-Seeker | Launch, then click again to strike. Steer with WASD and the mouse, climb with Space, descend with C and boost with Shift. Recall with E or right click |
| Left click with a stone burner | Arm a stone burner on solid ground. Twelve seconds to get out of sight |
| V | Toggle a recovered suspensor harness. Steer with WASD, climb with Space, descend with C and boost with Shift |
| H | Switch a recovered personal shield on or off |
| R | Reload the active gun or aircraft weapon early. An empty magazine reloads automatically if you have ammunition left |
| F, or left click empty-handed | Throw a weak, short punch. Hold left click or the touch Punch button to keep swinging |
| Left / right mouse | Fire / hold to aim the lasgun or siege laser. With a blade, left slices and right thrusts |
| Space, then E or left mouse | Jump beside a passing worm and cast the equipped hooks. Keep balancing and turning with A and D, even once the hooks hold. Press E to release |
| W / S on a worm | Once secure, pull up to breach or pull down to dive and brace against gusts. Space / C also work. Release before the next jump |
| Space / C in an ornithopter | Climb / descend. Use WASD to fly, Shift to boost, Q to change weapons, the right mouse button for 2.5× targeting and E to exit on the ground |
| Left click with a field scope | Raise or lower it |
| Left click with a thumper | Tune the thumper, then click again or press Enter to plant. Right click cancels |
| Scroll wheel or trackpad | With a sight or field scope raised, switch between 2×, 4× and 8×. Otherwise adjust the thumper or zoom the paracompass |
| Page Up / Page Down | Change magnification or thumper diameter. The rifle and field scope remember separate magnifications until you reload |
| Shift + G | Bring in a sandstorm in a test world |
| B in a terrain test | Call a worm on deep sand |
| F | Toggle free camera in test worlds |
| Space / C | Rise / descend in free camera |
| P | Download a PNG at the current internal resolution |
| M | Mute / unmute |

Choose **Graphics** in the lobby before loading the desert, or **Settings → Graphics quality** during play. **Low**, **Medium** and **High** change the dust density, shadow refresh rate and automatic render size on this device. Changing quality switches resolution back to **Auto**. You can then choose a fixed resolution, including **540p** or **720p**.

**Settings** also lets you adjust sound, look speed and head motion. Wind follows the shared weather. Footsteps have their own gain control, initially 50% of the original level.

Settings shows the internal render dimensions directly under the resolution label. On desktop, Auto starts at up to 540p on Low, 900p on Medium and 1440p on High. It reduces resolution under sustained load and recovers gradually. Phones use a pixel budget that stays steady when rotated. Native tracks the window without frame-based scaling. At 16:9 the 4K, 5K, 6K and 8K presets render 3840 × 2160, 5120 × 2880, 6144 × 3456 and 7680 × 4320. All modes preserve the view and respect the device texture limit and a total pixel budget equivalent to 8K. A larger render than the window is downsampled for display. Open `/?res=4320` to preview 8K without changing the saved resolution.

Enable the performance overlay to read the actual internal size and frame timing. The idle menu limits frames to save power when the overlay is off. The menu shows your coordinates. Gameplay keeps them off the HUD.

### Shared soundtrack

The join screen and the party waiting room share one music loop. Late arrivals hear the same passage as the rest of the group. Select **Play music** if the browser blocks automatic playback. Mute it here without affecting anyone else. Unmuting or returning to the tab catches you up. When play starts, the lobby music fades out and the game follows the shared world score.

**Settings → Music** starts at 60%. The line under the slider shows the current recording. Use **M** to mute everything or set Music to zero to keep only game sounds. Esc pauses the score while the shared world keeps running. The score can keep playing while you wait for a rescue.

On the machine running the server, keep the three MP3 albums in `~/Downloads/Hans Zimmer`, `~/Downloads/Hans Zimmer 2` and `~/Downloads/Hans Zimmer 3`. Use the original track numbers and filenames such as `01 - Title.mp3`, directly inside each folder or one album subfolder down. Set `ERG_MUSIC_ROOT` to their parent folder if you move them, or to `off` to disable discovery. Reload after changing the library. Players stream the host’s tracks through the game server. Each browser keeps its own volume settings. Localhost can also play music in solo test scenes. Keep this server on a trusted network. Anyone who joins can receive the recordings.

Day and night have different desert rotations with quiet stretches between passages. Short changes of scenery no longer cut off a quiet track. When you fall, the score continues through the revival wait. Muting or leaving still silences it. Combat, flight, worm rides and local campaign events interrupt them. The recordings supply a pulse below 15% water, with a second warning at 5.5%. The mix keeps the existing heartbeat when the recordings are absent or another event takes priority. The [cue sheet](src/music/cues.ts) uses seconds in the original MP3s. A cue with an accent starts partway through the passage to meet a predicted impact. This follows the simulation speed without changing the game clock.

Try [low water](http://localhost:5173/?stream&water=10), [a breach](http://localhost:5173/?region=breach), [a harvester strike](http://localhost:5173/?region=extraction) or [the patrol](http://localhost:5173/?campaign=patrol) in unsaved visits.

## Spice visions

Stand on a spice field when a sandstorm rolls in, a low ornithopter passes overhead, a harvester cuts the sand or a nearby blast throws it up. Breathing the dust reveals one of seven short scenes filmed in the game. Worm wakes alone never trigger a vision. Only you see it. The world keeps moving and your controls still work. **B** brings you back early. Reduced motion uses a still from the same scene.

A vision gives you a bearing and distance in your world. Check **Inventory → Spice visions** to follow it again. With a paracompass you can pin a remembered destination, including one beyond the chart edge. Directions lead to the entrance first for underground sites and through the storm crossing for the southern council. The maker vision points to deep sand where worms can hunt.

Each life sees all seven scenes before any repeat. To trigger another vision from dust, spend six seconds in clear air and let at least 75 seconds pass since the last vision. In a sietch, linger near a friendly water keeper. They sometimes offer spice bread, dates or lentils. Press **B** while the offer is visible to eat and see a vision. You can also walk away. After a meal it takes four minutes before someone offers you another.

Try the unsaved [spice field](http://localhost:5173/?campaign=visions&scene=jaws) or [sietch meal](http://localhost:5173/?campaign=meal&scene=pool) previews.

## The campaign

Everyone in a seed shares one calendar. A full day lasts 18 minutes at 1×, with nine minutes each of daylight and darkness. If you have field notes, press **N** for your current objective and bearing. Incoming fleets are announced four minutes before arrival. The clock stops when the world goes to sleep. A run created before the campaign starts a fresh calendar from its saved time.

* **Atreides rule.** Walk the markets, visit the sietches or approach a friendly harvester. The streets fill during daylight and most pedestrians go home at night. Guard posts stay active. The people you can speak to and fight have individual server records.
* **The fall of Arrakeen.** A dark orbital vessel appears between 19:30 and about 00:55 on the first night. The bombardment, anti-aircraft fire, landings and fighting on the avenue last 224 seconds. You can bring down individual ships and kill soldiers. The city still falls. Formations share a deterministic battle plan, with 312 aircraft and up to 2,048 infantry. Nearby soldiers become combat targets. Distant formations use the same clock and casualty list.
* **Occupation.** Look for the new flags, hostile guards and patrol ships. Fremen parties sometimes strike the heavy harvesters. The occupiers can fly a replacement crew into an intact spice field lost before the invasion. Losing a crew during the occupation stops that field for at least six harvesting runs (28 active minutes). Destroying equipment postpones the attacks on the sietches. The first fleet is due one to three days after the city falls. An early invasion usually leaves a longer reprieve. If you shoot down the lead ship twice, later attacks have long-range escorts. You can still buy evacuation time. Once the entrance collapses, the settlement and its inhabitants are permanently lost. Players caught inside are downed by the rubble and can be revived there.
* **Liberation without an army.** During the occupation, before calling the southern army, eliminate every Harkonnen and Sardaukar in the northern garrison to free the world. Field notes list the forces left and a bearing to each group, including the prefect, search parties, guards and harvester crews. The roster covers Arrakeen, its surrounding 3 km and northern outposts players discover during the occupation. Leaving an area does not clear it. Weapons, worms and atomic strikes all count. The last ten enemies also appear in the HUD tally.
* **Reinforcements.** The first occupation shift brings 12 extra troops. Each dawn replaces the shift with a larger force of 26, 44, 66 and eventually up to 240 troops. Destroyed positions stay empty. Search parties arrive more often and can grow to 16 soldiers. Killing the last occupier ends reinforcements and recalls the enemy fleet for everyone in the seed.
* **The crossing.** Ask Stilgar in Sietch Tabr to teach you to ride. Follow the bearing to South pass and use **E** at the cache for water, hooks and a thumper. If Tabr has fallen or Stilgar has been killed, the cache also provides the lost riding lesson. Face the storm belt, press **Q** for the thumper, click to tune, choose a smaller worm (try 60 m) and plant with **Enter**. At the pass the hooks return to hand. Move sideways to the marked flank, stand still, jump and cast. Balance with short **A** and **D** corrections. Follow the south bearing through the storm. Gusts grow stronger inside the belt. Hold **S** to brace and keep correcting even after both hooks catch. Only a mounted crossing reaches the southern camp. Landing brings you to a separate region of the same multiplayer world.
* **The return.** After the occupation begins, follow the bearing to Sura beside the southern cistern and persuade her to pledge the tribes. If Sura has fallen, the surviving elders will hear you at the cistern. Press **E** at the council to call the army while its members still live. This brings the army and its active supporters on foot in the south to the eastern gate. Move with the columns. At the gate, the avenue and the old court, wait for your troops to get into position and press **E** by the standard to give orders. Sieges continue during the advance. The last order frees the north for the whole seed and recalls the enemy fleet.

### The Trial on Giedi Prime

During the occupation, before the southern army marches, field notes show a bearing to Prefect Ordan outside the eastern gate. Use **Q** to cycle to a field scope, thumper or siphon, or drop your last weapon with **G**. Switch off any active shield with **H**. Approach, speak with **E**, and give him a reason to sponsor your wager. Threatening him can start a fight. After he offers his seal, **Esc** closes the conversation. **E** at his post spends the seal. Going to the arena is voluntary. Once there, defeat **permanently ends that life**, with no rescue window.

The Trial opens in the high gallery, over half a kilometre from the duellists. Press **Q** to raise or lower the field glasses and scroll to change magnification. The glasses frame the fighters from the gallery and follow your gaze on the floor. On touchscreens, tap **Field glasses** or the binoculars icon and use **−** and **+** to zoom. Combat continues while you look. Attacking, parrying or taking a hit lowers the glasses.

Each entrant fights in a private arena. The rest of the seed keeps running. The herald supplies a blade and a shield. Press **E** to start. Move with **WASD**, cut with the left mouse button, thrust with the right and parry with **Space**. The first two captives are drugged. The last can deflect a frontal attack. Catch the incoming strike, then counter before he recovers. Blade training helps. Health carries over between rounds. If you lose, your equipment drops where you entered the Trial on Arrakis. Disconnecting saves the bout at its current point.

- Win shielded to return to Arrakeen with your existing allegiance.
- Throw the shield away once with **H** during a fight and win to join House Harkonnen. The arena shield cannot be recovered. You return with a long blade. The occupiers accept you and the remaining Atreides and Fremen fight you.
- Field notes list the surviving groups. Follow their bearings to the landing pad, the courier camp, four northern sietches and the southern council. Ride a worm from South Pass to reach the last group. The pass cache provides training, hooks, a thumper and water to a House recruit. **E** at the southern cistern returns recruits north.
- Defeat the last resistance before the north is liberated. The tally covers 6 Atreides and 90 Fremen before casualties, including named residents. Abandoned survey patrols and background crowds are not extra objectives. Fallen residents, worm losses, strikes and destroyed sietches count across saves. Allegiance is personal. The first side to finish its campaign decides the outcome for the entire seed.

The suspensor harness gives about four minutes of level flight on a full tank. Hovering uses fuel, climbing burns 60% more and boost uses 2.6 times the base rate. Land before you run dry. Field notes show the way to a stocked harness case in a salvage yard. Press **E** there to refuel.

An unpowered fall of up to 4 m onto level ground is safe. Longer drops cause increasing injury. A 16 m fall downs a healthy traveller, even with a shield. Re-engage a fueled harness with **V** before impact to arrest a fall.

| Weapon | Magazine | Reserve | Reload |
| --- | ---: | ---: | ---: |
| Maula pistol | 12 | 48 | 1.25 s |
| Scoped lasgun | 18 | 54 | 1.8 s |
| Siege laser | 5 | 15 | 2.7 s |
| Rocket tube | 1 | 5 | 2 s |
| Aircraft laser | 36 | 108 | 2.2 s |
| Aircraft rockets | 6 | 12 | 3.4 s |

A red chevron marks a hostile NPC, a mint diamond a friendly one. Travellers have their own markers. A guard with a clear shot can fire as soon as they turn toward you. Allegiance and retaliation are personal, so two travellers can see different markers on the same guard.

Press **R** to top off a magazine without losing rounds. A dropped gun keeps its ammunition. Press **E** at a matching weapon case to refill the reserve from a separate supply bin. Check field notes for bearings if you have them. Each aircraft carries its own ammunition between pilots. Land within 45 m of an intact pad and have everyone disembark to rearm and refuel.

### Flying with a crew

One ornithopter starts at the original pad and four start in Arrakeen. Field notes give you a bearing to the nearest one. Walk alongside and press **E** when the aircraft is stopped on the ground. The prompt shows the next available seat. Land and stop before pressing **E** to get out.

| Seat in boarding order | Controls |
| --- | --- |
| Pilot | Fly with **WASD**, climb with **Space** and descend with **C**. **Shift** boosts, **Q** switches between laser and rockets. Click to fire and hold right for 2.5× zoom. |
| Gunner | Aim independently and click to fire the wing laser. Hold right for 4× zoom. |
| Bombardier | Click to launch a rocket. Hold right for 4× zoom. |
| Navigator | Hold right for 8× zoom. Click to mark a point for the crew for 18 seconds. |
| Engineer | Watch both magazines. Click to transfer spare rounds to both mounts, once every eight seconds. |
| Port and starboard gunners | Start facing the flanks. Fire the wing laser independently with 4× zoom. |

The crew shares both magazines and one fuel tank per aircraft. A full tank lasts six minutes at cruise, about three minutes at continuous boost and longer in a hover. Parked engines use no fuel. At 20% the crew gets a warning. Land within 45 m of any intact pad and have the last crew member exit to refill. Switching pilots or reconnecting preserves fuel.

Keep height in a sandstorm. Gusts push you off course and downdrafts can overpower a climb. **C** alone eases the descent close to the ground. **Shift + C** forces a dive. Hard collisions with terrain, buildings or other aircraft can down everyone aboard. Survivors can revive downed crew at the wreck.

### Hunter-Seeker

Buy one for 80 solari at an Arrakeen market or find one inside the hidden reserve. Use **Q** to equip it, then launch from cover. Your body stays behind and is vulnerable. The link lasts up to 40 seconds within 160 m. Strike sends the dart straight ahead for up to 16 m. Shields and solid cover can stop it. An early recall takes four seconds to recharge. A spent dart takes 25 seconds. On touch screens use **Launch**, **Strike** and **Recall**.

Look for the single stone burner in the hidden reserve. A burner is consumed when planted. Everyone nearby, including the person who planted it, can lose sight. Distance, facing and cover matter at the instant the countdown ends. A glancing exposure fades, a direct hit at close range can leave your view white for the rest of this life. **Settings → Darken stone burner flash** changes the flash and veil to a dark effect with the same loss of vision. Use this before testing if you want to avoid a bright white screen.

### Rehearse without changing a save

[The Trial](http://localhost:5173/?campaign=trial) starts at the arena briefing. [The last defender](http://localhost:5173/?campaign=conquest) puts the long blade in your hand with one Atreides guard left. Strike before he does to test the alternate ending. [Ordan](http://localhost:5173/?campaign=ordan) starts with the wager outside the eastern gate. Ordan and the other conversation visits below use a private, unsaved room on the local game server. They can make billable calls.

The remaining campaign links run an isolated game server inside the browser. They use the shared game rules and pause in the menu. Start with **Enter desert**. Use `+` and `-` to change speed. Reload to reset. On timed scenes, `&at=60` visits the action 60 seconds in.

| Scene | Try it |
| --- | --- |
| [Valley](http://localhost:5173/?campaign=valley) · [market](http://localhost:5173/?campaign=market) · [desert mouse](http://localhost:5173/?campaign=wildlife) | Inspect the stepped skyline, walk among the crowds or click to raise the scope and zoom in on the sand. |
| [Invasion](http://localhost:5173/?campaign=invasion) · [guns](http://localhost:5173/?campaign=defence) · [infantry](http://localhost:5173/?campaign=duel) | Three views of the same night. Watch the missiles brake against shields and strike the parked aircraft from the defence position. |
| [Reinforcements](http://localhost:5173/?campaign=reinforcements) · [last occupier](http://localhost:5173/?campaign=laststand) | Check **N** across dawn or strike the final guard to liberate the north without the southern army. |
| [Occupation](http://localhost:5173/?campaign=occupation) · [patrol](http://localhost:5173/?campaign=patrol) · [spice raid](http://localhost:5173/?campaign=raid) | Approach a guard or watch for the twin cutting beams on the armoured harvester. |
| [Siege](http://localhost:5173/?campaign=siege) · [fleet](http://localhost:5173/?campaign=siege&fleet) | Try to save the hall. Add `&hall=0` for Tabr, `1` for Rih, `3` for Hajar or `4` for Mizan. |
| [Gear](http://localhost:5173/?campaign=burner) | Try the harness with V. **Bright flash warning** before clicking to arm a burner. |
| [Pass](http://localhost:5173/?campaign=pass) · [riding](http://localhost:5173/?campaign=riding) · [storm belt](http://localhost:5173/?campaign=crossing&lead=900) | Cast the hooks at the pass. Riding and storm visits start already attached, with balance still up to you. |
| [South at night](http://localhost:5173/?campaign=south&night) · [council](http://localhost:5173/?campaign=oath) · [return](http://localhost:5173/?campaign=retake) · [victory](http://localhost:5173/?campaign=victory) | Walk the camp, call the army or join the counterattack. |

## Crossing worm territory

Movement in deep sand rolls a chance of attracting a worm based on current noise. Louder groups tend to attract larger worms. At full sensitivity on ordinary deep sand, solo walking averages about 244 seconds of world time until a pursuit and sprinting about 127 seconds. A worm can arrive on the first step. Compacted drum sand and hard landings raise the risk. Sandwalking cuts footfall attraction to a tenth, including at a sprint. It cannot quiet a shield or a landing. Moving NPCs also draw worms. Groups on the same patch of sand contribute to one roll, even if several players are watching.

Watch for a plume of sand rising above distant ridges. Smaller worms start about 550–900 m away. The largest can throw up a visible plume 2.6 km out in open desert. Dunes can still block your view and a narrow valley can shorten the approach. Listen for the direction of the rumble. Stopping leaves the worm aimed at your last position. Loud movement can still turn it toward you until it commits. Reach bedrock if you can. In open sand, watch what the plume does.

- **Forward charge** — Get to rock early or crouch and slip quietly across the path on loose sand. After the first boom, listen for the rolling grind of the head cutting across the dunes. Small worms can be dodged with a sideways sprint after the head rises. Some giants charge at nearly 64 m/s. If you’re still on their line when they surface, even a full sprint may be too late.
- **Strike from below** — When the plume disappears, watch for the ground to ripple and listen for a dry rattle underfoot. Sprint out of the ring before the floor opens. The centre stays fixed, even if you keep making noise.

The sand carries everyone on it as a worm passes. A steep, fast-moving crest or a collapsing rim can knock you and nearby people onto your hands and knees. Crouching **before** the wave hits can keep you upright near its edge. You can still look around while you’re down. When the prompt appears, press **Space** or **E**, or tap **Get up**. Nearby people stand up on their own. The knockdown itself costs no health. Bedrock stays firm.

Camera shake starts only within 42 m of the rim, so use the sand and sound as your warning. Jumping cannot clear a mouth. A direct hit downs you even with full water. A near miss can still leave another worm on your trail.

Worms range from 18 to 450 m across. Before terrain checks, 41% of natural rolls exceed 92 m and 3% exceed 150 m. The largest need a long stretch of open sand to spawn. A new approach in open desert takes roughly 25–104 seconds of active play. The biggest worms take about 65–104 seconds. They cover the same long sightlines at a faster cruise. Movement and terrain change the actual time to contact.

Worms lose track of footsteps 2.5 seconds before committing to a strike. Move sideways across their path to escape. There is no cooldown. Continued movement can draw additional worms from different directions. The game simulates up to six at once.

Timing, sizes and the committed charge are gameplay choices. [The desert crossing in Book II](https://www.litcharts.com/lit/dune/book-2-part-7) informed the importance of quiet movement, drum sand and rock. [WIRED’s interview with the effects and sound teams](https://www.wired.com/story/dune-sandworm-vfx/) informed the visible wake and the way the approach sounds before the creature surfaces. The game builds the mesh, displacement and particles procedurally. Web Audio mixes synthesized sounds with processed field recordings.

## Sandstorms

A light haze softens the horizon. Thicker dust banks come and go over a few minutes, following the shared world clock. The densest ones turn the daytime sky orange and the dunes rust red. Wind picks up as each bank arrives, whipping up sand and erasing tracks faster. The strongest gusts come during a full storm.

Roaming dust walls range from 555 to 885 m tall. A lower, paler wall means longer sight lines and gentler gusts. A tall dark front carries a louder roar, thicker dust and stronger turbulence. Each roaming front sweeps across the world at 22 m/s, with a depth that varies independently of its intensity. Its position follows the run seed and the game clock, including across saves. A fixed point sees one front about every 40 minutes of active play, with irregular gaps. A stationary traveller spends 35–94 seconds inside. The southern crossing stays fixed. A low rolling roar carries 2.5 km ahead of the front. A high dust layer dims the sunlight, then low sheets of grit race ahead of the wall. Inside, sand streams past in crosswinds. The wind rises over the last 260 m and the thickest dust obscures objects more than a few metres away, even through a scope. The storm itself deals no damage. Its shadow reduces the sunlight component of water loss, even ahead of the wind when the sun is low. Heat, exertion and worm encounters still matter.

## Survival and saving

New travellers start with a full reservoir. Existing saves keep their water level. If you have field notes, press **N** for a bearing to the nearest known stocked water post and the number of flasks left. The silhouette at the bottom left drains from the head down. Travel in shade or at night and avoid unnecessary sprinting and jumping. Air temperature peaks after noon and cools until just before sunrise. The host checks exposure against terrain and structural shade. Dehydration changes breathing, adds a heartbeat and darkens peripheral vision. The last 15% also reduces sprint speed. Emptying the reserve leaves you downed.

The open desert cools to −5°C (23°F) at 05:00. Afternoon highs vary from 56°C to 60°C (133–140°F) at 14:00. Each day's high is determined by the saved calendar and elapsed days, so resuming a run keeps the same weather. For a peak heat test, open [14:00 on calendar day zero](http://localhost:5173/?stream&hour=14&calendar=0).

The 140°F cap follows the film reference. Herbert’s *Dune*, Appendix I, gives long-term limits of 254–332 K between 70° N and 70° S, discussed in [The Science of Dune, p. 219](https://www.researchgate.net/publication/261064087_The_Shade_of_Uliet_Musings_on_the_Ecology_of_Dune). The daily curve is a gameplay choice.

With a full reservoir at steady walking speed on open ground from sunrise on Day 1, expect roughly 12 real minutes in travel clothes and 41 in a stillsuit. Crossing a whole night on foot costs about 41% of a reservoir in travel clothes and 13% in a suit. At sustained 60°C and full exposure the unsuited rates work out to about nine minutes of walking or three and a half minutes sprinting. Actual travel varies with changing light, terrain, heat and fatigue.

Orange flags mark water. Look for them at the central survey ridge, inside sietches, the landing pad, markets, the southern camp, salvage yards and spice fields. Press **E** for one flask at a time, up to three in your pack. The three bottles below the silhouette show what you have left. At 72% water you automatically drink a flask for the full 28 percentage points. If you're already at or below 72% when you find one, you drink it immediately. Your first visit also gives you a thermometer. Once acquired, it shows air temperature above the water gauge. Fahrenheit is the default. Use **Settings → Temperature** for Celsius. Depleted posts stay in place with the beacon off and flag removed.

Stand within 3 m of another traveller with a clear line of sight and open **Inventory** to offer a spare flask or pour up to 20% water. Pouring leaves at least 10% in your own reserve and stops when the recipient is full.

Each traveller starts with **100 solaris**. The first time you salvage each equipment case in a life you earn **12 solaris**. Look for stalls along the main avenue or, if you have a journal, use **Field notes → Arrakeen market**. Approach a merchant and press **E** or tap the trade prompt. A flask costs 10 solaris, a stillsuit 65. Check your balance in your inventory or at a stall.

A new world starts with four flasks per water post and one copy of each item per case. Each extra traveller at peak occupancy adds a flask to each post and another slot to each equipment and refill bin. A weapon case holds one weapon. Each extra traveller opens a separate mixed weapon case at every salvage yard and spice operation. The four field weapon types rotate before repeats. Harvesters carry pistols and scoped rifles. Sietches keep siege lasers, crysknives, stillsuits and siphons. Look for House equipment on the city avenue and by industry. The garrison and the cases change hands during the campaign. Reconnecting leaves stock unchanged. Each collected flask comes back after three minutes of active world time. An item takes five minutes. Supplies are shared, and you can only take one copy of gear you keep.

At each intact northern sietch, look left under the blue lamp just inside the hall. Press **E** beside the [drinking fountain](http://localhost:5173/?campaign=fountain) to fill your reservoir and all three flask slots at once. Everyone can return as often as needed. The basin at the far end of the hall is for the Water of Life ritual.

Double-striped flags mark instruments. Spent posts retract their flags, and duplicates disappear from your view while you carry that instrument. A lit rack offers equipment or a refill you can use. Outlying survey districts are 515 m across. Each has one instrument cache and no random water. The original survey ridge near the centre of the map has all five instruments scattered around its post. Locations vary by seed, and you can collect them in any order. Walk up and press **E** or tap the prompt. Look for a deathstill siphon by the crashed courier or in a sietch. Press **E** beside a body, or cycle to the siphon with **Q** and click. Wait for a falling bird to land. Recover up to 30 percentage points from a person, 12 from a fox, 8 from a hawk or 4.5 from a mouse. A full reservoir leaves the body untouched. Only one traveller can drain each body.

Harming a friendly NPC can turn up to six nearby defenders against the attacker for 75 seconds of active world time. Further hits renew the alarm. Attacking an enemy during open combat raises no personal alarm. Guards who see a shot stopped by a shield draw blades and rush you. Other travellers keep their own standing with the locals. Be careful around teachers and quest givers. Their deaths can close off training and story paths for everyone in the seed. Downed players remain available for revival.

| Flag | Instrument | Function |
| --- | --- | --- |
| Gold | Chronometer | Local 24-hour time above the temperature, plus a horizon icon and the next sunset (↓ 18:00) or sunrise (↑ 06:00). |
| Teal | Paracompass | A north-up terrain map spanning 90 m to 1.8 km across (180 m by default), with your position and heading at the center. Black areas are unexplored. Rescue crosses point to downed travellers, including those beyond the map edge. Colored diamonds mark unclaimed flags on revealed ground. |
| Blue | Hydration monitor | Water percentage, estimated play time including packed flasks at the current loss rate, and percentage points lost per real minute. Changes in exertion, shade and temperature affect the estimate. |
| White | Field scope | Cycle to the scope with **Q** and click to look through the wide field lens. Scroll or use **Page Up / Page Down** to switch between 2×, 4× and 8×. The scope remembers its last setting until you reload. |
| Red | Thumper | On deep sand cycle to the thumper with **Q**, click to tune, face where you want the worm to go and scroll to set its diameter. Press **Enter** and move sideways. |

[Herbert’s glossary](https://andrejjh.github.io/duneToI.html) describes a rhythmic stake planted in sand to call a worm. In this game any worm territory works, including ordinary deep sand. The worm approaches from behind you and travels along the displayed heading, with up to 15° of variation. It needs a clear path through sand. Actual diameter varies by up to 16% within the species limits. The stake stays where you planted it, even if you move. Both types of strike are possible. Plant again immediately to send another worm on a different heading. Up to five thumpers can be active at once, leaving room for movement to attract a sixth worm.

To hit a harvester, face a grounded crawler within 450 m and choose **Ø 60 m or larger**. Aim where the tracks will be when the worm gets there. The worm aims beyond the stake, allowing for the crawler’s movement along its cut. It commits at planting. A late call can miss the tracks or arrive after the carry-all has lifted the load. Get well clear of the line between the stake and the machine. The heading stays visible as you aim. You have to judge the lead yourself.

A working harvester can call a worm on its own. About seven cuts in ten schedule an approach, subject to the route and the number of active worms. Movement still attracts worms while the harvester works. During a full cut, the machine drowns out footsteps up to 640 m away. An approaching worm can switch to that signal until it commits to a strike. Worms called by a thumper keep their course. When cutting stops, your footsteps can draw attention again.

Scroll up to zoom in or down to zoom out. Tap the compass to cycle through four ranges. A distance scale appears briefly while zooming. Red hatching shows worm territory on explored sand. A label above the compass warns when you enter worm territory or drum sand. On foot, you reveal roughly 50 m around your route, including travel before you find the paracompass. Free flight does not reveal terrain. Each life has its own instruments and explored terrain.

## Hosting and persistence

Vite dev, Vite preview and the standalone server use the same multiplayer host. For a built server, stop the development server and run

```sh
npm run build
npm start
```

The default standalone address is `127.0.0.1:5173`. For play on a trusted LAN, start the build with `HOST=0.0.0.0 PORT=5173 npm start` and open the Mac's LAN address on **both** computers. An invite copied at `localhost` points back to the receiving computer. Devices on a new hostname have separate cookies. Use your recovery key to move your character. For a public deployment, use a single Node process behind HTTPS, pass the original Host and WebSocket upgrade through the proxy, set `ERG_ORIGIN` to the public origin including the scheme, and put `ERG_DB` on persistent local storage. Serving `dist/` alone cannot host shared worlds.

- `server/hub.mjs` serves browser identity and recovery under `/api/traveller` and accepts same-origin WebSockets at `/api/world`. Only an authenticated browser can resume its own life. A short lease on each seed prevents two servers using the same database from simulating that seed simultaneously.
- `server/room.ts` advances the authoritative simulation at 25 Hz. Inputs are movement controls, look changes and requested actions. The server owns hits, collisions, resource use, lessons, loot, revivals, NPCs, shared time and weather, ornithopter crews and worm riders. Nearby players' movement combines to attract worms. A single press cannot give two players the same piece of gear.
- World state includes structure and vehicle damage, the aircraft, spent supplies, pursuing worms and the single reserve strike. Personal state includes position, water, spare flasks, fuel, ammunition, local alarms, equipment, skills, exploration and revival time. The host saves supply counts and individual restock timers, damage and the state of harvested bodies.
- `server/snapshot.ts` sends each player their own view at 12.5 Hz. Actor rows outside 930 m are omitted. The browser predicts its own movement, reconciles with acknowledged controls and interpolates nearby actors. A reconnect begins with a complete snapshot. A saved world resumes at its last simulation time.
- SQLite at `~/.sirocco-worlds.sqlite` stores the world and character changes in one transaction at regular two-second checkpoints and on critical changes. A crash can lose work since the last checkpoint. The previous single-player test saves are retired and never imported. Set `ERG_DB=:memory:` for disposable testing.

Use **Settings → Customize HUD** to compare sizes and outline weights for the water silhouette. W07 (Large fine) is the default. W01 retains the original outline. The default T03 temperature display switches from a sun to a crescent at sunset and back at sunrise. Drag the preview slider to compare water levels, then select **Apply**. The choices persist in this browser. The [HUD preview](http://localhost:5173/?hud&hour=17.5&water=57) opens the same picker in an unsaved world with a working thermometer. The picker uses sample values and never changes your water reserve.

## Test worlds

Diagnostics are restricted to the computer running the server. On that computer, open the game directly at `localhost` or its numeric LAN address. Practice links on other devices open the ordinary multiplayer lobby. The server checks the incoming connection before allowing a practice session.

Choose **Diagnostics** in the lobby, or **Esc → Enable diagnostics** in a shared world. The latter disconnects your traveller and opens an unsaved test for the same terrain seed. Use **F** to fly and **Settings** to change time. **Disable diagnostics** returns to the lobby from a stream link. In a region or HUD test, it only hides the overlay.

In an unsaved world, choose **Settings → Preview instruments** or [try the full HUD](http://localhost:5173/?instruments&hour=16.8&water=57). Previewing does not claim any items or alter your saved run.

In diagnostics or an unsaved preview, **Settings → Game speed** changes the simulation from 0.25× to 8×. While playing, press `-` or `[` to slow down, `+` or `]` to speed up, or `\` for 1×. Reloading restores normal speed.

Use `?stream`, `?stream&seed=7109`, or a region for an isolated, unsaved test. `?seed=7109` alone opens the shared lobby. These worlds enable free flight, **Return to start** and a time slider in Settings. Add `&hour=0&calendar=4` for a two-moon midnight or `&water=4` for dehydration. Hours use a 24-hour dial and calendar is the starting orbital day. The stream overlay includes air temperature, direct exposure, water use per minute and the illuminated percentage of each moon. Free flight suspends water loss. Active worms continue toward their last target. For multiple worms the diagnostics show the remaining metres on each approach. T marks a thumper target and ↓ marks a retreat. You can safely watch from above, but landing in the path of the strike is lethal.


## Field visits

In diagnostics or an unsaved world, press Esc and choose **Field visits**. Set the loadout before travelling. Each visit starts a fresh test world. Choose **Return to worlds** to resume normal play. The links below use the default Vite port and never checkpoint to a normal run. `&kit=gear` includes items and `&kit=1` also grants every lesson. These options are for testing.

| Visit | Things to try |
| --- | --- |
| [High ranges](http://localhost:5173/?region=mountains&hour=9) | Climb in free camera with F and Space. Look for the entrance in the near mountain. |
| [Broken tower](http://localhost:5173/?region=ruins) and [courier](http://localhost:5173/?region=wreck) | Inspect open cases at the wreck and around the yard. The handbook teaches sandwalking. The yard also holds a maula, siphon, long blade and launcher. |
| [Refinery ladder](http://localhost:5173/?region=ladder) · [Tank passage](http://localhost:5173/?region=passage) · [Copper sky](http://localhost:5173/?region=wreck&hour=7.47) | Climb to the upper tanks, walk between the drums, or see the same yard in a heavy dust bank. |
| [Freight wreck](http://localhost:5173/?region=derelict&hour=15) and [wind traps](http://localhost:5173/?region=traps&hour=12) | Walk under the torn fan or watch the last working condenser spin. Listen for the metal straining in the wind. These visits use two distant sites on the test seed. |
| [Harvester](http://localhost:5173/?region=harvester) and [carry-all](http://localhost:5173/?region=carryall) | Look for six moving tracks, the tread marks and cleared spice left behind the cutter, and a four-point lift. The crawler covers 106 m in 98 seconds. The full cut, pickup, carry and return take 280 seconds. A worm can interrupt the cycle. |
| [Thumper at the spice field](http://localhost:5173/?region=harvester&instruments) | Click to tune the thumper and press Enter with the default 100 m setting. Sprint right with Shift + D for about 14 seconds, then look left toward the crawler. The first call takes about 50 seconds at 1×. |
| [Late pickup](http://localhost:5173/?region=extraction) and [rescue](http://localhost:5173/?region=rescue) | Watch the same attack at two different times in the lift. At 1× the worm reaches the harvester after 15 seconds. Its jaws take about 4.3 seconds to close. The machine's ground clearance determines the outcome. |
| [On the rim](http://localhost:5173/?region=footing) | Watch the failed pickup on foot beside two scouts. Stand still for about 14 seconds. Wait for the get-up prompt, then press Space. Try it again holding C to brace before the wave arrives. |
| [Fremen](http://localhost:5173/?region=fremen) and [Harkonnen](http://localhost:5173/?region=harkonnen&kit=gear) | Press E next to Chani and ask how to cross without being heard. At the spice field, watch for sentries. Look for a shield, a scoped lasgun and a rocket tube. |
| [Gunship shields](http://localhost:5173/?region=shields) | Press H to charge your shield. Hold the right mouse button and scroll to zoom the lasgun. Fire at the fuselage or wings. A blue wave follows the impact. Press Q to switch to rockets and watch the field flare orange as they break through. |
| [Parked scout](http://localhost:5173/?region=ornithopter) and [pilot](http://localhost:5173/?region=pilot) | Press E to board. Take off with Space. Hold C to land clear of buildings. Come to a stop before leaving. The left dial reads km/h and the right dial shows metres above terrain. The central compass matches the paracompass. Watch for a shielded gunship over the spice field. |
| [Arrakeen from above](http://localhost:5173/?region=arrakeen&hour=8.7) | Fly west along the avenue to see the outer wards and the high palace. The walls span 3.2 km by 2.13 km. |
| [Night approach](http://localhost:5173/?region=citylights) | Look west across the valley from 820 m up. The avenue, palace and outlying wards are lit after dark. |
| [East gate](http://localhost:5173/?region=city), [palace](http://localhost:5173/?region=palace), [Captain Gurney](http://localhost:5173/?region=marshal) | You can enter from all four sides. From the east, follow the avenue to the palace, then turn left before its doors. Ask Gurney about blade work or the family secret. Check N for the reserve entrance. |
| [Canyon](http://localhost:5173/?region=entrance), [Tabr](http://localhost:5173/?region=sietch), [Rih](http://localhost:5173/?region=rih) | Walk through the passage under the mountain. On the left, look for a [stillsuit](http://localhost:5173/?region=suit) under a turquoise water drop. Press E to put it on. A crysknife is on the right. Tabr houses the teachers. Rih has a condensation workshop. |
| [Sister Jessica](http://localhost:5173/?region=adept) and [Stilgar](http://localhost:5173/?region=rider) | Ask Jessica how to compel obedience. Ask Stilgar to teach you to ride a maker. He gives you a pair of hooks and puts them in your hands. You can draw them again with Q. |
| [Water of Life](http://localhost:5173/?region=ritual) | Press E by the basin. Wait for the keeper to present the flask, then press E to drink or R to withdraw. The visit grants the Voice. Add `&untrained` to see the lethal outcome without it. |
| [Riding practice](http://localhost:5173/?region=hooks) | Wait for the jaws to pass. Jump with Space and throw with E or left click. Lean with A or D to steer and counterbalance before you tip. Look around freely. Release with E. A missed throw near the jaws or a fall can kill you on any worm. The larger the worm, the higher the risk. |
| [Shock wave on the avenue](http://localhost:5173/?region=aftershock) | The strike starts three seconds after entering. Watch toward the eastern horizon. The shock arrives about twelve seconds after the flash. The far row of towers falls, then you can walk into the ruins. Use [night](http://localhost:5173/?region=aftershock&hour=21) to see the fire light up the streets. |
| [Breach the wall](http://localhost:5173/?region=demolition&hour=10.3) | Fire two rockets at the initial aiming point. Watch the two wall sections fall. Switch to the siege laser with 5 and open a path through the next row. |
| [Worm at the refinery](http://localhost:5173/?region=foundations&hour=15.4) | Watch from above as the mouth opens beneath the broken tower. Look for surviving tanks at the rim. |
| [Hidden reserve](http://localhost:5173/?region=vault) and [console](http://localhost:5173/?region=reserve) | Use E at the console. Drag and zoom the relief map, then click a point, pick a landmark or enter X and Z in whole metres. Confirm to spend the single charge. The remote view follows the blast. Buildings and equipment in the marked area stay damaged for the run. |
| [Defend the gate](http://localhost:5173/?region=gate) and [defend the pass](http://localhost:5173/?region=pass) | These encounters exist only in test worlds. Talk to the watch with E and ask them to join you. Esc closes the conversation. R begins the fight alone. Defeat both columns before they hold the lights for seven seconds. Use R to replay a completed battle. |

The lesson teachers and their dialogue are original. Press X to toggle learned sandwalking. Your steps vary in length and rhythm and you hear a softer scrape. Nearby patrols and allies have directional footfalls that follow their gait. Charging squads and advancing army columns give a battle cry from their direction. An active shield broadcasts a vibration on worm territory even while standing still. Landing from a jump still makes noise. Shields stop distant fire but leave you vulnerable to up-close strikes. An injury begins to heal after four seconds without damage. Use the siege laser or rockets against machines, and rockets against shielded aircraft.

### Structural damage

Aim at a solid object. A rocket can take out a light in one shot or damage two neighbouring lots if it hits the seam. Hold the siege beam on a target or sweep it across several, then fire again for another cut. Lasguns wear down heavier structures over several hits. Maula rounds only damage small fixtures. Damage persists across saves. The last few burn marks show where the latest shots landed during this session. Heavy impacts and a passing mouth can clear the last solid chunks of rubble.

The walls break into bays and the city into individual buildings. A gate span or pipe bridge can drop when it loses a support. Worms take what overlaps their open jaws. A nearby rumble alone leaves the structure intact. Small rubble is walkable and larger remnants give cover. The natural mountain and cavern walls remain terrain.

The family reserve holds **one charge per world**. The chart outlines a **4.03 km radius** and warns if the parked scout is inside. The shock front reaches the edge in 11.6 seconds. Each structure starts falling as the front reaches its centre, even if it was outside the loaded terrain window. You watch from shelter through the relay, then resume in the vault. The mushroom cloud remains visible above ground for up to 168 seconds of play. Other players see the front from their own positions. Damage persists in that world.

### Character conversations

Press **E** near a named speaker, type freely and use **Enter** to send. If **E** offers a different action, face the speaker and press **Enter** to keep talking. **Esc** leaves the conversation and cancels a pending turn. Three dots appear while you wait for a reply. Dialogue and actions happen on the live server. Ordinary guards, villagers, local orders prefixed with `V:` and nearby player chat stay in the game.

| Unsaved conversation visit | What to ask about |
| --- | --- |
| [Chani](http://localhost:5173/?campaign=nima) | Crossing open sand without a regular rhythm |
| [Sister Jessica](http://localhost:5173/?campaign=elya) | Learning the Voice and surviving the Water of Life |
| [Stilgar](http://localhost:5173/?campaign=hadir) | Approaching a worm, riding and receiving maker hooks |
| [Captain Gurney](http://localhost:5173/?campaign=varro) | Close combat and the family reserve, as separate conversations |
| [Sura](http://localhost:5173/?campaign=sura) | Why the southern families should help retake Arrakeen |
| [Prefect Ordan](http://localhost:5173/?campaign=ordan) | Sponsorship in the Trial |

Ask a teacher directly for a specific practical skill. They can teach it in one exchange. Bigger commitments such as the reserve location, the Trial or a pledge from the south still take a conversation.

Each speaker gets a private thread per traveller per world. The server saves the ten most recent exchanges, a brief summary and any pending offer. The host sends the matching thread, the current line, a character prompt, selected campaign facts and the legal decisions for that turn to the configured model. Keep personal information out of dialogue. The server checks that both parties are still present, in range and eligible before applying a result. Model text cannot itself grant a skill or start a fight.

#### Host settings

Use server environment variables with either `npm run dev` or `npm start`. Restart the server to change providers. Keep keys out of client assets, browser settings and any variable beginning with `VITE_`.

| Variable | Behavior |
| --- | --- |
| `ANTHROPIC_API_KEY` | Uses Claude Haiku 4.5 by default when available |
| `OPENAI_API_KEY` | Uses GPT-4.1 mini by default when only this key is present |
| `ERG_DIALOGUE_MODEL` | Select a Claude model ID beginning with `claude-` or a GPT model such as `gpt-4.1-mini` that supports structured replies. Use `off` for authored replies only. |
| `ERG_DIALOGUE_DAILY` | Maximum attempts per server process per UTC day, default 1200. A restart resets the counter. |

The host permits eight simultaneous requests, one per traveller at a time and up to sixteen calls per account per minute. Each provider call has an eleven-second timeout. With no configured provider the game uses authored replies. If a hosted speaker loses connection, retry the answer. Pending challenges remain open.

After surviving the [Water of Life ritual](http://localhost:5173/?region=ritual), press **Shift + Enter** or select **Ask ancestral memory** in your inventory to ask about the game. This private conversation uses the same hosted provider. It can consult [selected gameplay files](server/ancestry.mjs) using bounded, read-only searches. The model receives relevant source excerpts and your game status. It has no filesystem access outside the list, commands, credentials or ability to grant items. Replies show which files were consulted. Each question may use up to three provider calls, including two rounds of up to three searches each. The whole turn has a 29.5-second deadline. Include the listed source files when running the server.

On the host, unsaved campaign practices such as [the southern council](http://localhost:5173/?campaign=oath) use the same provider through a loopback-only route. In standalone `?region=` tests, only Ancestral Memory uses hosted dialogue. Without a hosted provider those tests can also use [Ollama](https://docs.ollama.com/api/chat) to select an approved topic. Run `ollama pull qwen3:4b`, then `ERG_VOICE_MODEL=qwen3:4b npm run dev`.

### Design references

The [series glossary](https://en.wikipedia.org/wiki/Glossary_of_Dune_%28franchise%29) informed the crawler's 120 by 40 metre footprint and the maula pistol's short range. The city uses the ramparts, low massive dwellings and occasional spires described in the [first screenplay](https://www.duneinfo.com/Content/files/dune_final_shooting_script_6_19_20.pdf#page=38). The [second screenplay](https://duneinfo.com/Content/files/dune-part-two-denis-villeneuve-jon-spaihts.pdf#page=53) informed the military ornithopter. The street plan, settlements, factions' outfits, timing, shield rules, lessons and loadouts are game designs.

The southern campaign draws on [the film's division between north and south](https://www.denofgeek.com/movies/dune-2-book-change-paul-atreides-journey/). The mouse, kit fox and desert hawk come from [the desert ecology of the novels](https://www.dunenavigator.com/articles/the-working-animals-of-dune). The [stone burner episode in Dune Messiah](https://www.litcharts.com/lit/dune-messiah/chapter-18) inspired sight loss, and [suspensor technology](https://www.slashfilm.com/1774980/why-baron-vladimir-harkonnen-fly-dune/) inspired the harness. The countdown, recovery curve, controls and campaign timings are game rules.

## Visit the new terrain

These links start on foot in the same streamed world. They use test seed 7109. **Return to start** goes back to the opening ridge. Add `&stream` for a readout of the ground under the camera. A spice percentage is a relative concentration from the terrain generator.

| Visit | What to try |
| --- | --- |
| [Mineral basin](http://localhost:5173/?region=spice) | Watch the low copper haze rise in gusts. Look for a mineral tint between the ripples during a lull. |
| [Thumper and scope](http://localhost:5173/?region=worm&instruments&hour=9) | Both tools are ready on deep sand. Try planting, moving across the path early, then turning to watch with the scope. |
| [Five simultaneous calls](http://localhost:5173/?region=swarm&hour=9) | Start in free flight above five planted stakes. Two giants arrive side by side around 74 seconds. Press + to speed up and − to slow down. |
| [Sandstorm](http://localhost:5173/?storm&hour=15) | Face forward and watch a storm arrive in about a minute. Press Shift + G to repeat. |
| [Bare flats](http://localhost:5173/?region=flats) | Cross a shallow, gently rolling pan. Compare its low relief to the surrounding slip faces. |
| [Sandworm encounter](http://localhost:5173/?region=breach) | A 38 m worm approaches across the mineral pan. Stand still to see the full strike or sprint sideways when the head emerges. This test never writes to your run. |
| [Aerial overlook](http://localhost:5173/?region=overlook&hour=7.25&aerial) | Watch the 450 m worm from 200 m above and 305 m behind the ridge. Stay on foot to keep the pursuit running. |
| [Ridge overlook](http://localhost:5173/?region=overlook&hour=7.25) | Stand still on a high dune facing a 450 m worm at maximum range (2,621 m). Watch the plume above the ridge straight ahead. The charge reaches you after about 80 seconds. |
| [Giant charge](http://localhost:5173/?region=colossus&hour=16.7) | A 148 m worm starts 2.35 km away, reaches 56 m/s and strikes after about 69 seconds. Stand still to watch the entire approach. To see it pass, hold C and D together for the first minute, then turn left to follow it. |
| [Strike from below](http://localhost:5173/?region=sinkhole&hour=15.7) | A 104 m worm dives under the pan. Leave the ring when the plume disappears or stay put to watch the floor open after about 36 seconds. |
| [Deep desert](http://localhost:5173/?region=worm) | Start on a compact patch high on a ridge. Jump and take a few steps to attract a worm. Enable diagnostics to inspect vibration, distance and diameter. |

The starting ridge overlooks the rich pan to the left of the sun-facing route. Two basins near the original cliffs have fixed locations to make comparisons repeatable. Farther out, the world seed determines basin locations, orientation, size and mineral deposits. Each pan reserves a gently undulating central apron. Rich pans have a working crawler and a carry-all. Dry pans have abandoned processing yards.

### Open sand and rock

The design draws on [Herbert’s glossary](https://andrejjh.github.io/duneToI.html) for the scale of a crawler and the impact sound of compacted drum sand. The [crossing in Book II](https://www.sparknotes.com/lit/dune/section6/) informs the contrast between rock refuges and exposed sand. [Mining in worm habitat](https://en.wikipedia.org/wiki/Sandworm_%28Dune%29) motivates the overlap between mineral deposits and deep sand.

`Terrain.conditions(x, z)` samples the loaded terrain for rock, flatness, spice, worm habitat strength, a territory flag and drum-sand intensity. A continuous field approximates sand depth across kilometres. Large massifs reduce that depth around their buried shoulders, while exposed rock excludes habitat. Rich basins have deep sand under their floors. Locally compacted patches can ring underfoot. The 135 m shelf reach, habitat threshold, compaction profile and colour treatment are game design choices.

## Test terrain streaming

Open `/?stream&res=2160` for the 4K test view, or `/?stream` to keep the selected resolution. The overlay shows player X and Z in metres, the steady tile count, completed shifts and the latest background load time, including GPU staging. This last number spans multiple frames. Use the frame timing next to FPS to spot stalls.

1. Enter the desert, press F and hold Shift + W. Use Space to gain altitude. The old wall at Z = 660 m should pass after about 13 seconds at full speed. Fly past Z = 1400 m to evict the starting tile. Watch for holes at the horizon, shifting shadows and seams across crests.
2. Press F to land, walk on sand and jump. Fly away and return within a few seconds. Prints should remain in place as the wind gradually fills them. **Return to start** deliberately clears the trail and reloads the original ridge.
3. Repeat with `/?stream&webgl` to exercise WebGL 2. Test diagonal motion, reversals and changing the time of day during a load.

## World and renderer

- `src/terrain.ts` generates deterministic dunes, rock groups and rubble in world coordinates. The starting massifs retain their authored layout. Try `/?seed=42` for a different world. The default test seed is 7109.
- `src/terrain.worker.ts` and `src/stream.ts` move a 2.32 km square height field around the player, including a 40 m border for sampling. Each shift copies the overlap, fills the exposed strips, recomputes lighting and builds meshes and wind wisps for incoming 160 m tiles. The renderer keeps 184 active ground tiles and replaces 14 on a one-axis shift. Nearby sand keeps its original refinement.
- `src/backdrop.ts` and `src/horizon.ts` extend the terrain using a 10 m grid that stays aligned across shifts. At the edge of the detailed grid, positions, slopes and lighting converge on the same distant surface. Distant cliffs cast shadows into the detailed terrain even before the finer tiles load.
- `src/landscape.ts` stages GPU uploads across frames. Once ready, the new meshes, collision and lighting switch together and outgoing meshes are disposed. The old and new shadow maps blend for one second on local moves. If generation falls too far behind, travel pauses until the ground is ready. The former fixed wall is gone. Precision of fine details will eventually degrade very far from the origin because rendering uses 32-bit coordinates.
- `src/worm.ts` tracks vibration independently of up to six active pursuits. Inside the streamed terrain, the approach samples the full height field for sightlines and rock. Farther out, it queries dunes, basins and buried rock shelves directly from the seed. The sky leaves depth available for distant plumes, while nearby dunes still occlude them. `src/wormRenderer.ts` and `src/leviathan.ts` share immutable geometry and pool per-worm particle buffers and light volumes. Each worm keeps its own wake and audio sources even if a different one becomes the closest threat. `src/wake.ts` keeps 24 seconds of launch positions for the suspended dust, curved sheets of displaced sand and ballistic grains. The moving wave displaces dunes, ripples and boot prints together. Hits use a swept mouth for a forward charge and a fixed circle for a rising mouth. Larger worms take longer to rise and close their jaws. The same bite phase drives the teeth, falling sand, trapped cargo, camera and audio.
- `src/strikes.ts` defines the travelling pressure front. `src/structures.ts` applies it to the same building sections as impacts and worm bites. `src/works/aftermath.ts` animates the mesh and generates the surviving rubble. `src/reserve.ts` controls the relay and `src/works/plume.ts` renders the cloud.
- `src/ranges.ts` places separated mountain ranges. `tools/strata.py` uses NumPy and SciPy to bake tilted beds, flutes and fractures into the reusable relief map in `public/strata.png`. `src/works` builds the machinery, city, interiors, aircraft and salvage from indexed meshes. `src/people` handles dress, faces, skeletons, patrols and lessons. `src/journey.ts` validates persistent discoveries.
- `src/surge.ts` samples the height and pressure along a disturbed bed. `src/shaders/surge.glsl` integrates turbulent sand through the raised banks, with the local ground controlling the base of the cloud. `src/shaders/wake.glsl` and `src/wake.ts` keep the surface and the player's feet aligned. `src/scour.ts` leaves a walkable channel or crater after a breach. A maximum of twelve recent cuts persist across streamed tiles and settle over time under gravity and wind. Like footprints they clear on reload.
- `src/plume.ts` starts with a narrow seam of dust. As the head rises, the shoulders throw wider fans of heavy sand and expose the moving ridge at the front. A sun-aligned 64³ grid accumulates optical depth for the cloud, spray, worm and dunes. Near the camera the renderer thins overlapping layers while retaining the full lighting grid. When a worm dives under the player, the airborne spray stops and the sand ripples inward.
- `src/wormSound.ts` layers intermittent calls over a continuous ground rumble. The camera tracks the bearing of the raised jaw or the sand above a buried head, including the tails of impacts. Turning away softens the mix. The rush of air builds with the apparent size of the mouth, and the airborne sound drops in pitch on a pass. The grind rises and falls with distance travelled across the sand. Short bursts of grain impacts play at a lower pitch during a charge and become a dry rattle above a rising worm. Underground strikes attenuate with depth. After a catch the sound surrounds the listener until blackout.
- `src/world.ts` sets up Babylon.js and loads its shader compilers locally. WebGPU uses 4× multisample antialiasing by default. Use `/?noaa` to save GPU memory. Use `/?webgl` to test WebGL 2. Serve from localhost or HTTPS for WebGPU. If device startup stalls for 5.5 seconds, the browser switches to WebGL 2 without leaving the world.
- `src/mesh.ts` refines curved crests from 1.25 m spacing to 31.25 cm and stitches the surrounding terrain to those finer edges.
- `src/ripples.ts` refines nearby sand on a grid of about 2 cm using instanced triangles. The wind field in `src/shaders/ripples.glsl` drives both surface height and lighting. Displacement is strongest within 6 m of the eye and fades to filtered shading at 11 m. Boot impressions share the same edges and compress the ridges. This fine relief leaves the collision surface and camera motion unchanged.
- `src/shaders` handles sand, rock, atmospheric light and airborne dust. `src/shaders/moons.glsl` shades two orbiting moons with cratered terrain, sunlight and reflected light. The procedural star field rotates around the celestial pole. Terrain shadows follow half-cell rays in light space. The penumbra widens with caster distance, and cubic filtering smooths the receivers. The worker sweeps along the dominant light axis and blends between successive projections. Heat distortion and blowing sand are visual approximations.
- `src/player.ts` uses the terrain height field for traversal. The free camera is a development tool. It can bypass steep slopes. Look down to see your clothes and boots. Free camera hides the body and its shadow.
- `src/outfit.ts` builds the layered sleeves, leggings, gloves and boots. `src/robe.ts` drapes an ankle-length linen robe and open mantle over both legs. The folds follow the knees and respond to wind. The hem uses a simple collision check against each shin. `src/pose.ts` poses the limbs against the ground and supplies the same joints to the shadow shaders. `src/gait.ts` supplies foot positions for the boots and sand impressions.
- `src/shaders/shared.glsl` grades the landscape, sky, drifting dust and clothing together. The sun elevation still drives direct and ambient light.
- `src/tracks.ts` sends local triangles to a worker for subdivision beneath each foot. `src/sole.ts` models a loose sand bed. The heel and ball press into the surface, then the worker shifts loose grains between neighbouring samples according to slope before estimating self-shadowing. The shader gradually fills the deformation. Prints last 32 seconds in average winds. Stronger winds fill them faster. Distant tracks are reconstructed when you return during the same run. The original mesh is restored when the last contact expires. This is a visual effect and does not alter player collision.
- `src/sound.ts` synthesizes the wind, distant tones, breathing, footsteps and underground sounds using Web Audio. It also mixes locally bundled [CC0 recordings](public/audio/credits.md) of distant thunder, rockfalls, trains and crowds. The loops are baked offline using `tools/terrain_audio.py`. The synthesizers continue if a loop cannot be loaded.
- The emblem, wordmark, terrain and materials are original. Fonts are Jost and IBM Plex Mono via Fontsource.

## Check the build

```sh
npm test
npm run build
npm run preview
```

The host tests use real WebSockets and disposable SQLite stores. They cover seed isolation, capacity, reconnects, device handoff, recovery, private inventory and online revival time. Multiplayer simulations cover combat, delayed inputs, shared worm encounters, a single pilot and reserve, and visibility changes.

Tests cover basin clearances, mineral drift, drum sand, terrain streaming, bounded tile coverage, repeat visits, ripple geometry and transitions, shadow response and alignment, boot deformation and seams, track expiration, movement, footfalls, camera limits and resolution. They check worm triggers, pursuit, escape, collision and checkpoint recovery. Tests also integrate a full day, check temperature and hydration, and exercise anonymous saves, pickups, lessons, optional narration, machinery, flight, combat, defense, riding and permadeath. The build type-checks the TypeScript and emits the browser application in `dist/`. Open the preview URL and verify entry, mouse capture, movement, pause, free camera and screenshot capture on the target GPU.
