import type { Journey } from '../journey.ts'
import { enlisted, needsOath, opposes } from './house.ts'
import { burrows } from '../landmarks.ts'
import type { Person } from '../people/patrol.ts'
import type { Lesson } from '../people/lessons.ts'
import {
  councilLost,
  lastHooks,
  chapter,
  rally,
  orderReady,
  scouts,
  siegeUnderway,
  type War,
} from './state.ts'

type Witness = Pick<Person, 'post' | 'allied' | 'liberated' | 'local'>
// Use the same next action in the field notes and the hosted guide.
export function councilGuide(w: War, t: number, j: Journey) {
  if (w.victory !== undefined) return 'Arrakeen is free. Press E at the cistern to return to South Pass.'
  if (councilLost(w))
    return 'The southern council has fallen. Press E at the cistern to return to South Pass.'
  if (enlisted(j)) return 'You serve House Harkonnen. Press E at the cistern to return to South Pass.'
  if (t < w.occupied)
    return 'The tribes will rally if Arrakeen falls. Until then, press E at the cistern to return to South Pass.'
  if (w.rallyAt) return 'Press E at the cistern to rejoin the north.'
  if (needsOath(w, j))
    return 'Talk to Sura beside the cistern. Ask for the riders and win her pledge. Close the conversation with Esc, then press E there to rally the tribes and return north.'
  return 'Press E at the cistern to call the tribes. This brings the army and its supporters to the eastern gate of Arrakeen.'
}

function councilWords(w: War, t: number) {
  if (w.victory)
    return 'The gates are ours. Our children can visit the northern wells again. The cistern will take you back to South Pass.'
  if (w.rallyAt)
    return 'Our riders have left for Arrakeen. Go to the blue water under the striped canopy and follow them north.'
  if (w.petition && !w.speakerLost && t >= w.occupied)
    return 'Sura speaks for the southern families. Find her beside the cistern. Ask for her oath before you call us north.'
  if (t < w.occupied)
    return 'The north still flies the hawk. If Arrakeen falls, call us here at the cistern. Until then, you can return to the pass.'
  return 'We heard you ride through the storm. Stand at the cistern under the high canopy and call us. We will follow your banner north.'
}

export function welcome(person: Witness, w: War | undefined, time: number, j?: Journey) {
  if (!w) return
  const { post } = person
  if (j && enlisted(j)) {
    if (post.id === 'prefect')
      return 'They still talk about your last stroke on Giedi Prime. What do you want of me now?'
    if (opposes(j, person)) return 'I know that seal. You serve our enemies.'
    if (post.role === 'guard') return 'I recognise the mark of the arena. You have leave to pass.'
  }
  if (post.id === 'prefect')
    return 'Hands where I can see them. I have one place left in the Trial on Giedi Prime. Why should I risk my purse on you?'
  if (w.victory !== undefined && post.id.startsWith('tribe/')) return councilWords(w, time)
  if (post.id === 'tribe/0' && time >= w.occupied && !w.rallyAt)
    return 'Your worm woke every hearth. I speak for the families here. What would you have us do?'
  if (post.id.startsWith('tribe/')) {
    if (w.petition && !w.speakerLost && time >= w.occupied && !w.rallyAt) return councilWords(w, time)
    return [
      councilWords(w, time),
      'Every hearth sent a rider to the council. Have you come to ask us to fight?',
      'The storm hides us from their ships. What news from the north?',
      'Leave your hooks by the shade. The elders are meeting at the water.',
    ][post.variant]
  }
  if (person.liberated)
    return w.victory
      ? 'Our standard flies over the keep again.'
      : 'The front is moving. Stay with the column.'
  if (person.allied) {
    if (time >= w.invasion) return 'Get off the open road. Their missiles are finding the batteries.'
    if (post.id.startsWith('gate/') || post.id.startsWith('ward/'))
      return 'The avenue leads to the keep. What are you looking for?'
    return 'Stay clear of the tracks. You can hear that crawler through a hundred dunes.'
  }
  if (person.local && post.role === 'artisan' && time >= w.occupied && !w.victory)
    return 'They changed the flags before we could bury our own. Speak quietly.'
}

export function dispatches(person: Witness, w: War, t: number, raw: string): Lesson | undefined {
  if (!person.local || /^\s*v\s*:/i.test(raw)) return
  const words = raw.toLowerCase().replace(/[’']/g, '')
  const local = person.post.id.startsWith('tribe/')
  const stage = chapter(w, t)
  const report = scouts(w, t)
  const reply = (words: string) => ({ words })
  if (/\b(stone ?burners?|blind(ness)?|flash)\b/.test(words))
    return reply(
      'The spice crews keep stone burners by the rocket racks. You have twelve seconds to get behind stone. Turn away. Some who looked into the light never saw again.',
    )
  if (/\b(suspensors?|harness|float|anti[ -]?gravity)\b/.test(words))
    return reply(
      'I saw a suspensor harness beside a long cutter in the salvage yard. It lifts a single rider. The storm will drive you back if you try to fly south.',
    )
  if (
    local &&
    /\b(war|south|tribes?|arrakeen|army|men|fight|rally|north|water|return|battle|oath|pool|join|recruit|follow|help|rise|attack|march|lead|council|elders?|cistern|fundamentalists?)\b/.test(
      words,
    )
  )
    return reply(councilWords(w, t))
  if (
    /\b(siege|save|falling|fallen|defen[cs]e|save the sietches|defend|delay|invasion|when will|attack next)\b/.test(
      words,
    )
  ) {
    if (w.victory) return reply('The last of their ships has gone. We are counting our dead.')
    if (report) return reply(report.name + '. ' + report.info + '.')
    if (stage === 'invasion')
      return reply(
        'The guns at the eastern gate are still firing. Bring down the big troop ships before they unload.',
      )
    if (stage === 'peace')
      return reply(
        'Our night watch looks for a ring among the stars. When the scouts see the fleet, you will have four minutes to reach the eastern gate.',
      )
    if (councilLost(w) && stage === 'occupation')
      return reply(
        'The council is gone. Find the remaining garrisons in your field notes. Leave none alive. Their numbers grow every dawn.',
      )
    if (w.lost.length === w.sieges.length)
      return reply(
        'The last northern hall is buried. Take the hooks at South Pass. The tribes beyond the storm are still there.',
      )
    const raid = siegeUnderway(w)
    if (raid)
      return reply(
        burrows[raid.index].name +
          (raid.support
            ? ' is surrounded. Get clear of the mountain.'
            : ' is under fire. Bring down the siege ship with rockets or a heavy beam.'),
      )
    if (stage === 'liberation')
      return reply('Their ships will keep firing until we take the palace. Keep the army moving.')
    return reply(
      'Their sieges depend on spice. Cut down harvesters and their carriers to buy us time. When the rockets come, aim for the siege ship.',
    )
  }
  if (
    /\b(south|southern|cross(ing)? the storm|recruit|council|tribes?|fundamentalists?)\b/.test(words)
  ) {
    if (w.victory)
      return reply(
        w.rallyAt === undefined
          ? 'No more ships. We drove them out of the north ourselves.'
          : 'The tribes have taken the city. Their standards fly all the way to the palace.',
      )
    if (councilLost(w))
      return reply(
        'The last hearth in the south has gone cold. We must hunt down the occupiers ourselves.',
      )
    if (w.rallyAt) {
      const flag = rally[w.orders.length]
      return reply(
        'Meet the column at ' +
          flag.name +
          '. ' +
          (orderReady(w, t)
            ? flag.order + '.'
            : 'Wait for the riders. Give the order at the blue flags.'),
      )
    }
    return reply(
      (lastHooks(w)
        ? 'The last hooks are at South Pass.'
        : 'Learn the hooks from Stilgar in Sietch Tabr. Follow your field notes to South Pass.') +
        ' Call a worm there. Ride straight through the storm until you find the southern council.',
    )
  }
  if (person.allied)
    return reply(
      w.victory
        ? 'The fighting is over. Walk in peace.'
        : stage === 'liberation'
          ? 'Watch the blue standards and give the next order there.'
          : 'The Atreides hold this ground. You are free to pass.',
    )
  if (local)
    return reply('All our families share the water in that cistern. What would you ask of the tribes?')
}
