import { recall } from '../memory.ts'
import { has, type Journey, type Skill } from '../journey.ts'
import type { Person, Role } from './patrol.ts'

export type Partner = Role | 'memory'
export type Order = 'leave' | 'halt' | 'follow' | 'drop'
export function direction(raw: string): Order | undefined {
  const line = raw.toLowerCase().replace(/[’']/g, '')
  if (/\b(dont|never|not|cannot|cant|wont|without|why|if|what)\b/.test(line)) return
  if (/\b(drop|disarm|weapon down|surrender|lay down|let go|put .*down)\b/.test(line)) return 'drop'
  if (/\b(stop|stay|halt|still|freeze|wait|kneel|silent|stand down|stand there|hold)\b/.test(line))
    return 'halt'
  if (/\b(come|follow|with me|closer|join|approach)\b/.test(line)) return 'follow'
  if (/\b(leave|go|away|run|retreat|flee|begone|out|back|clear|move)\b/.test(line)) return 'leave'
}
const introductions: Record<Partner, string> = {
  keeper:
    'Each jar here belongs to thirty people. Do you need a drink, or have you come to find a teacher?',
  artisan: 'We trade cloth for shade here. If you need a blade lesson, ask after the captain.',
  guide: 'The sand has a good ear. Tell me how you intend to cross it.',
  adept: 'You wish to be obeyed. Which part of the listener do you hear first?',
  rider: 'A tooth will cut a rope. A hook will turn a mountain. What have you come to learn?',
  marshal: 'I have two things left of the old House. A blade and a secret.',
  scout: 'Have you seen the tower with one arm? There is a courier down in the sand in front of it.',
  guard: 'This is a closed concession. Move on.',
  memory: 'I remember the paths under this world. Ask me how something works.',
}
export function greeting(role: Partner, j: Journey) {
  if (role === 'guide' && has(j, 'step'))
    return 'I know those footsteps. You found your own way to break the rhythm.'
  if (role === 'adept' && has(j, 'voice'))
    return 'You can hear it now. The basin at the back of this chamber is waiting for you.'
  if (role === 'rider' && has(j, 'ride')) return 'Hooks secure? Tell me if you need to hear it again.'
  return introductions[role]
}
export interface Lesson {
  words: string
  teach?: Skill
  seal?: 'oath' | 'trial'
  fallback?: boolean
  sources?: string[]
  conversational?: boolean
  order?: Order
}
// Both conversation prompts and authoritative checks look over low rails
// at the same height. Looking at the teacher's waist can hit the rail.
export const talkHeight = 1.26
export const talkRange = 3.25

export function respond(role: Partner, raw: string, j: Journey, prior = ''): Lesson {
  const voice = /^v\s*:\s*(.*)/i.exec(raw.trim())
  if (!voice) return role === 'guard' ? { words: 'Leave this area.' } : answer(role, raw, j, prior)
  if (!has(j, 'voice')) return { words: 'You cannot find the register. Seek Sister Jessica.' }
  if (role === 'memory') return { words: 'There is nobody here to hear you.' }
  if (!['scout', 'artisan', 'keeper', 'guard'].includes(role))
    return { words: 'Your teacher hears the change in your breath and resists.' }
  const order = direction(voice[1])
  if (!order) return { words: 'The command slips away. Use a direct order.' }
  return {
    order,
    words: {
      drop: 'The weapon falls.',
      follow: 'They fall in behind you.',
      leave: 'They turn and run.',
      halt: 'They go still.',
    }[order],
  }
}

export function compel(person: Person, order: Order) {
  person.order = order === 'drop' ? 'halt' : order
  person.orderTime = 16
  person.disarmed ||= order === 'drop'
  person.dropped ||= order === 'drop'
  person.stunned = order === 'leave' || order === 'follow' ? 0 : 16
  person.alert = 0
}

export function answer(role: Partner, raw: string, j: Journey, prior = ''): Lesson {
  if (role === 'memory') return { words: recall(raw).words }
  const line = raw.toLowerCase().replace(/[’']/g, '').trim()
  const ask = (t: RegExp) => t.test(line)
  const teach = (skill: Skill, words: string): Lesson => ({
    words,
    teach: has(j, skill) ? undefined : skill,
  })
  const say = (words: string) => ({ words })
  const chat = (words: string) => ({ words, conversational: true })
  // A short assent can refer to a teacher's last offer. A new question
  // must stand on its own, even if it contains "how" or "please".
  const yes = ask(
    /^(?:(?:yes|yeah|please|sure|go ahead|show me|teach me|i do|im ready|ready|ok(?:ay)?|tell me(?: how)?|how|do it)[,.!? ]*)+$/,
  )
  const sand = ask(
    /sand.?walk|walk(ing)?\b|cross|rhythm|irregular|patter|nois|silen|steps?|tread|vibrat|avoid.*worm|quiet|sneak|dance|(?:draw|dodge|evade|outrun|alert|summon|trigger|attract).*worm|worm.*(?:hear|detect|sense|notice)/,
  )
  const ride = ask(/\bmount\b|\bride\b|riding|climb|maker|hook|saddl|surf|turn.*worm|on.*(?:back|flank)/)
  const voice = ask(
    /\b(voice|commands?|orders?|control|power|listen|hear|pitch|tone|obey|persuade|convince|speech|compel|bind|accent|breath|bene|gesserit|fear|obedience|register|influence)\b|bend.*will|make.*(?:do|say|listen)|order.*around/,
  )
  const nukes = ask(
    /atomic|arsenal|nuke|nuclear|vault|secret|reserve|legacy|warhead|famil(y|ies).*(?:hide|power|cache)/,
  )
  const combat = ask(
    /fight|sword|knife|blade|duel|combat|melee|fencing|crys|\bspar|strike|defend myself|hand.to.hand/,
  )
  if (ask(/\b(no|dont|never|not)\b.{0,16}(teach|learn|show|want|tell me|interested)/))
    return say('There is no hurry. Ask when you are ready.')
  if (
    ask(/\b(boom(ing)?|rumbl(e|ing)|tremor|drum sand|wormsign)\b/) &&
    !ask(/learn|teach|sand.?walk|cross|ride/)
  )
    return say(
      'Break your stride. Get to stone if you can. Lower your shield and keep your feet on the ground. A single jump can call one here.',
    )
  if (ask(/\b(sun(set|rise)?|dawn|dusk|nightfall)\b/) && ask(/when|how long|time|rise|set/))
    return say('The sun rises at six and sets at eighteen. The air keeps cooling for most of the night.')
  if (ask(/how (?:much|long).*(?:thirst|water)|die of thirst|water.*last/) && !ask(/water of life/))
    return say(
      'It depends on the heat and your pace. Look for a hydration monitor beyond the first water post. It can tell you how much time you have.',
    )
  if (
    role === 'rider' &&
    ask(/feel|describe|child|first time|remember/) &&
    ride &&
    !ask(/teach|learn|want to|how (?:can|do) i/)
  )
    return chat(
      'I remember the first time. For a breath or two I could see the whole plain, and then I remembered to hold on.',
    )
  if (
    role === 'marshal' &&
    ask(/who.*(?:gave|made)|how did you|where did you|\byours?\b/) &&
    combat &&
    !ask(/teach|train|learn|show me/)
  )
    return chat(
      'I took this blade from a rack on the last transport out. Its owner had more use for a seat than a sword.',
    )
  if (
    ask(/water of life|poison|bowl|basin|drink the|blue water/) &&
    !(role === 'adept' && ask(/teach|learn|train/))
  )
    return say(
      has(j, 'voice')
        ? 'Your training will let you change the poison. Drink only when you are ready to hear the dead.'
        : role === 'adept'
          ? 'That water will kill you. Learn the Voice from me before you approach the basin.'
          : 'That water is poison. Ask Sister Jessica about the Voice before you approach the basin.',
    )
  if (
    ask(/water|thirst|heat|dry|\bsuit\b|stillsuit|\bhot\b|drink/) &&
    !ask(/water of life|suck|draw|reclaim|extract|fallen|dead|body|siphon|deathstill/)
  )
    return say(
      'Rest in the shade. Look for flasks beneath the orange flags. In a sietch, turn left at the blue lamp to refill. The turquoise drop marks the stillsuit stand.',
    )
  if (
    ask(
      /siphon|deathstill|suck|reclaim|extract|draw water|fallen|dead (?:foe|guard|enemy|animal|fox|mouse|hawk|person)|(?:moisture|water).*body/,
    )
  )
    return say(
      'The crew left a deathstill siphon near the broken tower. Stand beside a fallen person or animal and press E. Each body gives water just once.',
    )
  if (ask(/thumper/) || (ask(/worm/) && ask(/harvester|crawler/)))
    return say(
      'Face the crawler while it’s still cutting. Plant the thumper on deep sand and run sideways. The worm will come from behind you. Call a big one if you want it to take the machine.',
    )
  if (
    ask(
      /rocket|carry.?all|siege|(?:kill|take down|destroy|stop).*(?:harvester|gunship|thopter|crawler|ship|transport)/,
    )
  )
    return say(
      'Take the rocket tube at the spice field to bring down shielded aircraft. A siege laser from the sietch can stop a crawler.',
    )
  if (ask(/hunter.?seeker|remote dart|drone/))
    return say(
      'The merchants in Arrakeen sell Hunter-Seekers. Launch from cover. The dart carries your eyes and leaves your body behind.',
    )
  if (ask(/fuel|refill/) && ask(/aircraft|thopter|pilot|ship/))
    return say(
      'Set down at a working pad and have everyone step out. Your tank will fill when the last seat is empty.',
    )
  if (ask(/gunship|aircraft|patrol/) && ask(/cover|hide|sight|evade|sneak|stay out|avoid/))
    return say(
      'Get behind stone or the walls of the old works. Wait for the gunship to bank away before you cross open sand.',
    )
  if (ask(/land a|landing|dismount.*(?:flight|craft)|pilot|fly|\bship\b|gunship|ornithopter|thopter/))
    return say(
      'There is an ornithopter by the broken tower. E gets you aboard. Space lifts you. Hold C to descend, then stop before you step out. Watch for the gunship over the spice field.',
    )
  if (role === 'keeper' && ask(/teachers?|tabr|training|hadir|stilgar|elya|jessica/))
    return say(
      'Our teachers live at Sietch Tabr. Sister Jessica trains the Voice on the left of the great hall. On the right, Stilgar shows riders how to set the hooks.',
    )
  if (
    role === 'artisan' &&
    (ask(/captain|guide|varro|gurney|market|palace|keep|trade/) || combat || nukes)
  )
    return say(
      'Walk toward the palace doors. Turn left before the gates. The captain trains in the blue court by the crossed blades.',
    )
  if (role === 'guide' && (sand || (yes && /sand|cross/.test(prior))))
    return teach(
      'step',
      'Two short, one long. Interrupt yourself. Press X to toggle the sandwalk and I will count the gaps with you. Never jump on drum sand.',
    )
  if (
    role === 'adept' &&
    (voice ||
      ask(/(?:teach|learn|train).*water of life/) ||
      (yes && /listener|register|voice/.test(prior)))
  )
    return teach(
      'voice',
      'Find the register that belongs to them. Breathe in, then speak the command. Face a guard and press Enter. Begin with V: and use a short order.',
    )
  if (role === 'rider' && (ride || (ask(/worm/) && !sand) || (yes && /hook|worm/.test(prior))))
    return teach(
      'ride',
      'Take my hooks. Let the mouth pass, jump beside the flank and press E to cast. Lean with A and D to steer. Once you have your balance, W lifts the worm into a leap. S drives it down. E releases both lines.',
    )
  if (role === 'marshal' && yes && /blade/.test(prior) && /secret/.test(prior))
    return say('Which would you hear first? How to handle a blade, or the family secret?')
  if (role === 'marshal' && (nukes || (yes && /secret/.test(prior))))
    return teach(
      'vault',
      'Find the split rock southwest of the first ridge. The door faces the old yard.' +
        (has(j, 'notes') ? ' I have marked the approach in your field notes.' : ''),
    )
  if (role === 'marshal' && (combat || (yes && /blade/.test(prior))))
    return teach(
      'blade',
      'Let your opponent step into the cut. Slow at the shield, then drive through. Your blade will reach farther and do more damage in close quarters.',
    )
  if (
    ask(/sietch|home|village|friend|fremen|cave|safe|shelter|elya|jessica/) &&
    !voice &&
    !ride &&
    !nukes
  )
    return say(
      'Look for twin lights in the mountains east of the crawler, beyond the dunes. Follow the passage down into the rock.',
    )
  if (ask(/harvest|spice|crawler/))
    return say(
      'The crawler cuts across open spice. When the carrier lowers its cables, get clear. Its tracks bring worms.',
    )
  if (nukes || combat || ask(/varro|gurney|marshal/))
    return say(
      'Captain Gurney drilled us in the courtyard at Arrakeen. Look for him by the foot of the palace.',
    )
  if ((ride && !sand) || ask(/hadir|stilgar/))
    return say('Ask Stilgar at Sietch Tabr about the hooks. You will need more than courage.')
  if (sand || ask(/nima|chani/))
    return say('Chani teaches the walk. Look by the wreck, or find the handbook near its nose.')
  if (voice) return say('Sister Jessica at Sietch Tabr can teach you the register of command.')
  if (ask(/worm|thump|drum|shield/))
    return say(
      'Move to stone when you hear the sand boom. Lower your shield, even standing still. Ask Chani at the wreck how to move quietly.',
    )
  if (ask(/where|refinery|wreck|direction|yard|tower|lost/))
    return say(
      'The old refinery is the tower with the broken arm. A handbook lies by the cockpit of the wreck.',
    )
  if (ask(/your name|who are you|what do (?:they|people) call you/))
    return chat(
      {
        guide: 'Chani. I keep watch for couriers at the old tower.',
        rider: 'Stilgar. I set my first hooks before I could lift a full water bag.',
        adept: 'I am Sister Jessica. In this hall we learn the Voice.',
        marshal: 'Captain Gurney. I keep the blades sharp and the old stories sharper.',
        artisan: 'I sell cloth under the striped awnings in Arrakeen.',
        keeper: 'I keep the keys to the great cistern.',
        scout: 'I watch the broken tower and the passes below it.',
        guard: 'Move along.',
      }[role],
    )
  if (ask(/thank|farewell|goodbye/)) return say('May you find shade before it finds you.')
  return chat(
    {
      guide: 'Ask about crossing the dunes, or the way to shelter.',
      adept: 'Listen for the pitch of the voice. What else would you like to understand?',
      rider: 'Tell me what you know about riding a worm.',
      marshal: 'Choose. Do you wish to learn the blade, or hear the family secret?',
    }[role as 'guide'] ?? introductions[role],
  )
}
