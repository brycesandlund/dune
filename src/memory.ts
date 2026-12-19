import { recovered } from './journey.ts'
import { boost } from './flight.ts'
import { reserve } from './sites.ts'
import { waterRate, DAY, PEAK_AIR } from './cycle.ts'
import { weapons } from './arms.ts'
import { maxWorms, disturbance } from './worm.ts'

// Use the live balance functions for quantitative advice. The same
// references select source snippets for the optional local narrator.
export function recall(line: string) {
  const asks = (t: RegExp) => t.test(line.toLowerCase())
  if (asks(/siphon|extract|draw water|fallen|deathstill/))
    return {
      source: 'journey.ts',
      symbol: 'const recovered',
      words:
        'An extractor from the abandoned works will reclaim ' +
        Math.round(100 * recovered) +
        '% per fallen sentinel. Stand close and press E. Each can be used only once.',
    }
  if (asks(/hook|balance|mount a worm|ride a worm|riding|worm.*back/) && !asks(/aircraft|thopter|fly/))
    return {
      source: 'riding.ts',
      symbol: 'function flank',
      words:
        'Hadir at Sietch Tabr gives you the hooks when you train. Draw them from Tab. As the jaws pass, jump and press E beside the flank. Lean with A and D to steer, stay balanced and release with E.',
    }
  if (
    asks(/thump|(?:summon|lure|bait|draw|call|make).*(?:to me|giant|creature)/) ||
    (asks(/(?:summon|lure|bait|call).*worm/) && !asks(/avoid|without/))
  )
    return {
      source: 'worm.ts',
      symbol: 'function thumperCourse',
      words:
        'Press T on deep sand. Face where you want the worm to go. For a crawler, get within 450 m while it is cutting, scroll to at least 60 m and aim ahead of its tracks. Press Enter to plant, then run sideways. The worm comes from behind you. Its size and heading can vary.',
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
      symbol: 'fly(dt',
      words:
        'Board the aircraft by the old tower with E. Space lifts you. Shift boosts you to ' +
        Math.round(3.6 * boost) +
        ' km/h. Use 3 or 6 and click to fire. Stop on level ground with C, then press E to exit.',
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
        'Find Nima at the downed courier and ask how to cross the dunes quietly. The handbook near its nose also teaches the step. Hold X to sandwalk. Jumping and an active shield can still call a worm.',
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
        ' may hunt at once. Lower the shield and hold X with sandwalk training.',
    }
  }
  if (asks(/water of life|poison|adept|voice|basin|bowl/))
    return {
      source: 'journey.ts',
      symbol: 'const skills',
      words:
        'The Voice is what protects you from the water of life. Sister Elya teaches it. Face a sentinel and type V: followed by an order.',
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
        minutes(6.6) +
        ' running or ' +
        minutes(3.05, true) +
        ' walking in a stillsuit. An orange flag restores ' +
        Math.round(reserve * 100) +
        '%. Take shade.',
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
        'Find Captain Varro in the courtyard of Arrakeen and ask him about his family secret. Then check your field notes.',
    }
  if (asks(/sietch|shelter|tabr|rih|teacher|where.*learn/))
    return {
      source: 'landmarks.ts',
      symbol: 'function mentors',
      words:
        'Open Tab to find the approach to Sietch Tabr. Follow the ramp down between the lamps. Elya teaches the Voice to the left of the central aisle and Hadir teaches worm riding on the right.',
    }
  return {
    source: 'landmarks.ts',
    symbol: 'function camp',
    words:
      'Ask about water, worms, weapons or the sun. For a first expedition look for the downed courier by the broken tower. Its handbook teaches sandwalking.',
  }
}
