import { yields } from './campaign/fieldLife.ts'
import { SPRINT_SPEED } from './player.ts'
import { airEndurance } from './airspace.ts'
import { cellSeconds, linkRadius, stingRange } from './seeker.ts'
import { boost } from './flight.ts'
import { maxFlasks } from './stores.ts'
import { reserve } from './sites.ts'
import { waterRate, DAY, PEAK_AIR } from './cycle.ts'
import { weapons } from './arms.ts'
import { maxWorms, disturbance } from './worm.ts'

// Use the live balance functions for quantitative advice. The same
// references select source snippets for the hosted and local readers.
export function recall(line: string) {
  const asks = (t: RegExp) => t.test(line.toLowerCase())
  if (asks(/hunter.?seeker|seeker|drone|remote dart/))
    return {
      source: 'seeker.ts',
      symbol: 'const linkRadius',
      words: `Buy a Hunter-Seeker in Arrakeen or look in the hidden reserve. Equip it with Q, then click from cover. Your body stays there. Steer with the mouse and WASD, use Space and C to rise and descend. The link lasts ${cellSeconds} seconds within ${linkRadius} metres. Click again to strike straight ahead up to ${stingRange} metres or press E to recall it. A shield can stop the dart.`,
    }
  if (asks(/fuel|refill|tank|endurance/) && asks(/thopter|aircraft|plane|pilot|wing|ship/))
    return {
      source: 'airspace.ts',
      symbol: 'const airEndurance',
      words: `Each ornithopter has one tank for the crew. You have about ${airEndurance / 60} minutes at cruise, less if you boost. Land within 45 metres of an intact pad, stop and have everyone exit. Your last crewmate out triggers the refill.`,
    }
  if (
    asks(
      /crash|collis|collid|turbulen|storm.*(?:fly|flight|wing)|(?:pilot|fly|flight|thopter|aircraft|harness).*storm/,
    )
  )
    return {
      source: 'airspace.ts',
      symbol: 'function turbulence',
      words:
        'Keep height and look for open ground. Storm gusts can carry you sideways or push you down. Give your wings room around towers and ships. Descend gently with C. Boosting into a dive can kill the whole crew.',
    }
  if (asks(/vision|glimpse/) && asks(/map|find|pin|where|direction|bearing/))
    return {
      source: 'visionMap.ts',
      symbol: 'function waypoint',
      words:
        'Open Inventory and look under Spice visions. Each place has a bearing and a distance from here. Pin a destination if you have a paracompass. Follow the bearing to the entrance first, then check it again inside.',
    }
  if (asks(/\bfield notes\b|surveyor.s journal/))
    return {
      source: 'landmarks.ts',
      symbol: 'function buriedLoot',
      words:
        'A surveyor left field notes in Sietch Rih. You can sometimes find a copy in the salvage yards beyond the first ridges. Once you have one, read it from your pack.',
    }
  if (
    asks(
      /\bvisions?\b|prescien|spiced? (food|bread|meal|lentils|dates)|food.*sietch|keeper.*(offer|food)/,
    )
  )
    return {
      source: 'spice.ts',
      symbol: 'function disturbance',
      words:
        'Stand on spice where a storm, low wings, a harvester or a blast lifts sand. In a sietch, linger near a water keeper. Press B to accept food or to leave a vision. Your pack remembers the bearing and distance.',
    }
  if (
    asks(
      /garrison|reinforcements?|sardaukar|last occupier|win (without|the war)|liberat|defeat.*harkonnen|free.*arrakeen/,
    )
  )
    return {
      source: 'campaign/people.ts',
      symbol: 'function reliefSize',
      words:
        'During occupation, you can free the north without calling the tribes. Clear every garrison, field crew and patrol, including troops still aboard transports. Field notes, if you have them, show the remaining positions. Atomics can clear several at once. More troops land at dawn.',
    }
  if (
    asks(
      /\bsura\b|rally|recruit|southern (elder|leader|council)|fundamentalists?|oath|bring.*north|tribes?|\barmy\b/,
    )
  )
    return {
      source: 'campaign/talk.ts',
      symbol: 'function councilGuide',
      words:
        'Ride a worm south through the storm to reach the council. During occupation, talk to Sura beside the cistern to win her pledge. Then close with Esc and press E at that same cistern to take the army straight to the eastern gate of Arrakeen. Only the trip south needs a worm.',
    }
  if (
    asks(
      /inventory|holster|drop.*(?:item|gear|weapon)|switch.*(?:item|gear|weapon)|change.*(?:item|gear|weapon)/,
    )
  )
    return {
      source: 'loadout.ts',
      symbol: 'function loadout',
      words:
        'Press I to see your inventory. Q cycles to the next item. G drops what you hold, and anyone nearby can pick it up with E. Worn gear works automatically.',
    }
  if (asks(/reviv|rescue|downed (?:player|traveller|friend)|resuscitat/))
    return {
      source: 'online/protocol.ts',
      symbol: 'const REVIVE_MS',
      words:
        'Follow the rescue cross towards your fallen companion. Get within three metres with a clear view and press E. A fallen traveller has thirty minutes of connected time to be revived.',
    }
  if (asks(/beacon|signal.*(?:party|friend|traveller)/))
    return {
      source: 'online/protocol.ts',
      symbol: 'const BEACON_SECONDS',
      words:
        'Find a signal beacon in a salvage yard or buy one at the market. Cycle to it with Q and click to mark this spot for ninety seconds. Other travellers hear a chirp and see a turquoise bearing. Click again to cancel it.',
    }
  if (asks(/suspens|harness|fuel/))
    return {
      source: 'stores.ts',
      symbol: 'function burnFuel',
      words:
        'Toggle the harness with V. A full tank lasts about four minutes in level flight. Hovering costs fuel too. Climbing and boosting burn it faster. Find a stocked harness case in a salvage yard and press E there to refuel.',
    }
  if (asks(/reload|ammo|ammunition|magazines?|\bclips?\b/))
    return {
      source: 'stores.ts',
      symbol: 'const magazines',
      words:
        'Press R to reload early. An empty gun reloads itself while you have rounds in reserve. Press E at a matching weapon case to restock. Land at an intact pad and have everyone disembark to rearm the aircraft.',
    }
  if (
    asks(/alarm|retaliat|(?:locals|people|guards|villagers|npcs).*(?:angry|pursu|chas|after me|attack)/)
  )
    return {
      source: 'people/alarm.ts',
      symbol: 'function alertWitnesses',
      words:
        'Hurt someone and up to six nearby defenders can come after you. Keep clear for seventy-five seconds. Further attacks can renew the alarm.',
    }
  if (asks(/flasks?/) && !asks(/ritual|water of life|basin/))
    return {
      source: 'stores.ts',
      symbol: 'function drinkStored',
      words:
        'Press E at an orange flag to pack up to ' +
        maxFlasks +
        ' flasks. You drink one automatically at ' +
        Math.round((1 - reserve) * 100) +
        '% water. Press E by the blue lamp inside a sietch to fill your reservoir and every flask.',
    }
  if (asks(/siphon|extract|draw water|fallen|deathstill|hunt.*(?:animal|mouse|fox|hawk)/))
    return {
      source: 'campaign/fieldLife.ts',
      symbol: 'const yields',
      words:
        'Find a deathstill siphon at the abandoned works. Stand beside a body and press E, or cycle to the siphon with Q and click. A person gives up to ' +
        Number((100 * yields.human).toFixed(1)) +
        '%, a fox ' +
        yields.fox * 100 +
        '%, a hawk ' +
        yields.hawk * 100 +
        '% and a mouse ' +
        yields.mouse * 100 +
        '%. Only one traveller can draw from each body.',
    }
  if (asks(/hook|balance|mount a worm|ride a worm|riding|worm.*back/) && !asks(/aircraft|thopter|fly/))
    return {
      source: 'riding.ts',
      symbol: asks(/cross|storm|lean|fall|balanc|slip|grip/) ? 'function lean' : 'function flank',
      words:
        'Stilgar at Sietch Tabr gives you the hooks when you train. Cycle to them with Q. As the jaws pass, jump and press E beside the flank. Even with both hooks attached, the southern storm increases the pull. Correct with A and D, hold S to brace and release with E.',
    }
  if (
    asks(/thump|(?:summon|lure|bait|draw|call|make).*(?:to me|giant|creature)/) ||
    (asks(/(?:summon|lure|bait|call).*worm/) && !asks(/avoid|without/))
  )
    return {
      source: 'worm.ts',
      symbol: 'function thumperCourse',
      words:
        'On deep sand, cycle to the thumper with Q and click to tune it. Face where you want the worm to go. For a crawler, get within 450 m while it is cutting, scroll to at least 60 m and aim ahead of its tracks. Press Enter to plant, then run sideways. The worm comes from behind you. Its size and heading can vary.',
    }
  if (
    asks(
      /gunship|carry.?all|crawler|harvester|machine|siege|armou?red|aircraft.*shield|(?:down|destroy|kill|hit|disable).*(?:fly|aircraft|thopter)/,
    )
  )
    return {
      source: 'combat.ts',
      symbol: 'private strikeHull',
      words:
        'A shielded gunship needs rockets. Use the siege laser or rockets against a crawler. Watch the pickup from cover. An approaching worm can swallow a whole crew.',
    }
  if (asks(/fly|thopter|pilot|flight|land(ing)?\b|take off|aircraft/))
    return {
      source: 'flight.ts',
      symbol: '  fly(',
      words:
        'Press E to board at the old tower or at one of four city pads. First aboard pilots. Six more can aim the laser, fire rockets, mark targets and reload. Space lifts you. Shift boosts you to ' +
        Math.round(3.6 * boost) +
        ' km/h. Use Q to switch pilot weapons. Click to fire, mark or service your mount. Land with C, then press E to exit.',
    }
  if (asks(/shield|block.*(?:shot|blade)|close combat/))
    return {
      source: 'combat.ts',
      symbol: 'wound(amount',
      words:
        'Find the belt at a spice field. H toggles protection against ranged fire. A blade can get through up close. Even if you stand still, an active field advertises your position to worms on deep sand.',
    }
  if (
    asks(
      /sand.?walk|walk.*quiet|quiet.*walk|avoid.*(call|rais|worm)|footsteps?.*(?:away|notice)|handbook/,
    )
  )
    return {
      source: 'gait.ts',
      symbol: 'function gait',
      words:
        'Find Chani at the downed courier and ask how to cross the dunes quietly. The handbook near its nose also teaches the step. Press X to toggle sandwalking on sand. Jumping and an active shield can still call a worm.',
    }
  if (asks(/worm|vibrat|drum|booming/)) {
    const on = (drum: number) => Math.round(1 / disturbance({ rock: false, worm: 1, drum }, 3.05, 0, 1))
    return {
      source: 'worm.ts',
      symbol: 'function disturbance',
      words:
        'On deep sand you can draw one in about ' +
        on(0) +
        ' seconds of walking. On pure drum sand it can take just ' +
        on(1) +
        '. Up to ' +
        maxWorms +
        ' may hunt at once. Lower the shield and press X with sandwalk training.',
    }
  }
  if (
    asks(/fountain|refill|drink(?:ing|able)? water|safe water|cistern/) ||
    (asks(/sietch|tabr|rih/) && asks(/water|thirst/) && !asks(/water of life|ritual/))
  )
    return {
      source: 'interaction.ts',
      symbol: 'Drink and fill all flasks',
      words:
        'In a sietch press E beside the blue lamp on the left as you enter the hall. The fountain fills your reservoir and all three flasks. You can return while it is intact. The far basin holds the Water of Life for the ritual.',
    }
  if (asks(/water of life|poison|adept|voice|basin|bowl/))
    return {
      source: 'journey.ts',
      symbol: 'const skills',
      words:
        'The Voice is what protects you from the water of life. Sister Jessica teaches it. Face a sentinel and type V: followed by an order.',
    }
  if (asks(/water|heat|thirst|thermo|hot|stillsuit|\bsuit\b|hydr|orange flag|survey post/)) {
    const minutes = (speed: number, suit = false) =>
      Math.round(1 / (waterRate(PEAK_AIR, 1, speed, suit) * 60))
    return {
      source: 'cycle.ts',
      symbol: 'function waterRate',
      words:
        'In peak sun a full reserve lasts about ' +
        minutes(3.05) +
        ' real minutes on foot, ' +
        minutes(SPRINT_SPEED) +
        ' running or ' +
        minutes(3.05, true) +
        ' walking in a stillsuit. Pack up to three flasks at orange flags. They restore ' +
        Math.round(reserve * 100) +
        '% each automatically at 72% water. Refill for free at the blue lamp on your left as you enter a sietch. The far basin holds the Water of Life.',
    }
  }
  if (asks(/gun|cut|guard|knife|fight|laser|pistol|rocket|range|weapon/))
    return {
      source: 'arms.ts',
      symbol: 'const weapons',
      words:
        'The maula reaches ' +
        weapons.maula.range +
        ' metres. Your scoped lasgun reaches ' +
        weapons.lasgun.range +
        '. Against a shield get close with a blade. A siege laser or rockets can disable a machine.',
    }
  if (asks(/time|night|day|sunset|sunrise|\bsun\b|dawn|dusk/))
    return {
      source: 'cycle.ts',
      symbol: 'const DAY',
      words:
        'Each full day lasts ' +
        DAY / 60 +
        ' real minutes. Sunrise is at 06:00 and sunset at 18:00. The cool hours before dawn are kindest.',
    }
  if (asks(/vault|secret|atomic|nuke|warhead/))
    return {
      source: 'landmarks.ts',
      symbol: 'function mentors',
      words:
        'Find Captain Gurney in the courtyard of Arrakeen and ask him about his family secret. He knows the approach to the reserve.',
    }
  if (asks(/sietch|shelter|tabr|rih|teacher|where.*learn/))
    return {
      source: 'landmarks.ts',
      symbol: 'function mentors',
      words:
        'Travel east of the first spice field to the Tabr foothills. Search the southern rock face for a narrow cleft and follow the ramp down. Jessica teaches the Voice to the left of the central aisle and Stilgar teaches worm riding on the right.',
    }
  return {
    source: 'landmarks.ts',
    symbol: 'function camp',
    generic: true,
    words:
      'Ask about water, worms, weapons or the sun. For a first expedition look for the downed courier by the broken tower. Its handbook teaches sandwalking.',
  }
}
