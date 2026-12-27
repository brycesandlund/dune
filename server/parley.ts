import { pursuing } from '../src/people/alarm.ts'
import { inSouth } from '../src/campaign/atlas.ts'
import { equipment } from '../src/sites.ts'
import { dayAtDawn, timeLabel } from '../src/cycle.ts'
import { welcome, dispatches, councilGuide } from '../src/campaign/talk.ts'
import {
  opposes,
  speaker,
  occupied,
  disarmed,
  enlisted,
  oath,
  writ,
  type Speaker,
} from '../src/campaign/house.ts'
import { chapter } from '../src/campaign/state.ts'
import { greeting, respond, compel, type Lesson } from '../src/people/lessons.ts'
import { award, has, draw, type Skill } from '../src/journey.ts'
import type { Person } from '../src/people/patrol.ts'
import type { Traveller } from './character.ts'
import type { Room } from './room.ts'

type Grant = Exclude<Skill, 'memory'> | 'oath' | 'trial'
const subjects: Record<Speaker, Grant[]> = {
  guide: ['step'],
  adept: ['voice'],
  rider: ['ride'],
  marshal: ['blade', 'vault'],
  elder: ['oath'],
  prefect: ['trial'],
}
const lessons: Partial<Record<Grant, RegExp>> = {
  step: /sand.?walk|walk|worm|quiet|silent|cross|foot|step|rhythm|sneak|vibrat|nois/i,
  ride: /worm|mount|ride|riding|hook|maker|saddle/i,
  blade: /blade|sword|fight|combat|knife|melee|duel|fenc|sparring/i,
  voice: /voice|listen|command|compel|gesserit|water of life|control|obey|persuade|tone|pitch/i,
}
export type Thread = { turns: [string, string][]; memory: string; offer?: Grant }
export type Prompt = Pick<Thread, 'turns' | 'memory'> & {
  first: string
  line: string
  speaker: Speaker | 'memory'
  situation: string
  choices: string[]
}
type Decision = { words: string; decision: string; memory: string; sources?: string[] }
export type Dialogue = (
  prompt: Prompt,
  signal: AbortSignal,
  account: string,
) => Promise<Decision | null | undefined>

function available(room: Room, t: Traveller, role: Speaker) {
  return subjects[role].filter((k) => {
    if (k === 'oath' || k === 'trial')
      return (
        occupied(room.war, room.time) &&
        !enlisted(t.j) &&
        !t.j.marks.includes(k === 'trial' ? writ : oath)
      )
    return !has(t.j, k)
  })
}
function request(
  room: Room,
  t: Traveller,
  role: Speaker,
  thread: Thread,
  first: string,
  line: string,
): Prompt {
  const w = room.war
  const ready = available(room, t, role)
  const choices = ['talk']
  // Keep a pending challenge open through small talk and bare assent.
  const substance = line
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(
      /\b(?:okay|ok|yes|yeah|yep|sure|please|thanks|thank you|fine|i agree|i accept|i understand|i do|i will|i m ready|ready|go ahead|do it|show me|teach me|tell me|nima|chani|sister|elya|jessica|hadir|stilgar|captain|varro|gurney|sura|prefect|ordan)\b/g,
      '',
    )
    .trim()
  // A specific request can go directly to a practical lesson. For the
  // more consequential pledges keep a conversation before any grant.
  const direct =
    /\b(teach|learn|show|train|practice|help me|can (?:you|i)|how (?:can|do|should) i)\b/i.test(line)
  for (const k of ready) {
    if (thread.offer !== k) choices.push('offer_' + k)
    if (substance && (thread.offer === k || (direct && lessons[k]?.test(line))))
      choices.push('give_' + k)
  }
  if (role === 'prefect' && !enlisted(t.j)) choices.push('hostile')
  const situation = [
    'Arrakeen: ' + (w.conquest ? 'under permanent Harkonnen rule' : chapter(w, room.time)) + '.',
    w.garrison
      ? 'Eliminating the entire occupation also frees the north without a southern army. Fresh troops arrive at dawn. Remaining forces include ' +
        w.garrison.harkonnen +
        ' Harkonnen and ' +
        w.garrison.sardaukar +
        ' Sardaukar.'
      : '',
    w.victory !== undefined && w.rallyAt === undefined
      ? 'The occupation was defeated without calling the southern army.'
      : '',
    w.lost.length + ' of ' + w.sieges.length + ' northern refuges have fallen.',
    'The traveller ' +
      (enlisted(t.j) ? 'serves House Harkonnen.' : 'has made no oath to the occupiers.'),
    has(t.j, 'notes')
      ? 'The traveller carries field notes with bearings.'
      : 'The traveller has no field notes. Give directions by landmarks.',
    'Learned: ' +
      (['step', 'blade', 'ride', 'voice', 'vault', 'memory'] as const)
        .filter((k) => has(t.j, k))
        .join(', ') +
      '.',
    thread.offer && ready.includes(thread.offer) ? 'You have already offered ' + thread.offer + '.' : '',
    t.j.marks.includes(oath) ? 'The southern pledge has been given.' : '',
    t.j.marks.includes(writ) ? 'Ordan has granted entry to the Trial.' : '',
    !ready.length ? 'Nothing more to grant now. You can still converse freely.' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return { speaker: role, situation, choices, turns: thread.turns, memory: thread.memory, first, line }
}

function scripted(room: Room, t: Traveller, who: Person, line: string, first: string): Lesson {
  const id = who.post.id
  const prior = t.history.get(id) ?? first
  const answer = respond(who.post.role, line, t.j, prior)
  if (answer.order || /^v\s*:/i.test(line)) return answer
  if (id === 'prefect') {
    if (enlisted(t.j))
      return { words: 'You wear our seal. The last of the old House are still out there.' }
    if (!occupied(room.war, room.time)) return { words: 'The gates have closed.' }
    if (/kill you|attack you|cut your|your death/i.test(line)) {
      provoke(room, t)
      return { words: 'I will collect that wager myself.' }
    }
    if (t.j.marks.includes(writ))
      return { words: 'I have your name on my slate. Step forward when you are ready.' }
    if (/trial|fight|arena|bet|wager|blade|risk|brave|pledge|serve|loyal|\byes\b/i.test(line))
      return {
        words:
          'You have my seal. Face three captives with one blade. Two are drugged, one is not. Fall and die. Win without your shield and we take you for our own.',
        seal: 'trial',
      }
    return { words: 'Make me a wager, stranger. Why should I send you into the arena?' }
  }
  if (
    id === 'tribe/0' &&
    available(room, t, 'elder').length &&
    /aid|stand|north|help|join|oath|march|reclaim|fight|rise|free|rally|arrakeen|defend/i.test(line)
  )
    return {
      words:
        'We ride with you. Call the families together at the cistern, then lead them to the eastern gate.',
      seal: 'oath',
    }
  return answer.teach ? answer : (dispatches(who, room.war, room.time, line) ?? answer)
}

export function provoke(room: Room, t: Traveller) {
  t.provokedUntil = room.time + 60
  const i = t.j.marks.indexOf(writ)
  if (i >= 0) t.j.marks.splice(i, 1)
  if (t.threads.prefect) delete t.threads.prefect.offer
  room.dirty = true
}

// A private, read-only conversation. It shares the abort and persistence
// rules of a lesson, but never interprets an order, grant or seal.
export function remember(room: Room, t: Traveller, line: string, turn: number) {
  const reply = (response: Lesson) => {
    if (t.notes.length < 32) t.notes.push({ type: 'reply', turn, response })
  }
  if (!has(t.j, 'memory') || !line) return reply({ words: 'The voices are silent.' })
  if (t.speaking) return reply({ words: 'Wait for an answer.' })
  const thread: Thread = t.threads.memory ?? { turns: [], memory: '' }
  const finish = (answer?: Decision | null) => {
    const valid =
      answer?.decision === 'answer' &&
      !!answer.words?.trim() &&
      answer.words.length <= 500 &&
      typeof answer.memory === 'string'
    const response: Lesson = valid
      ? { words: answer.words, sources: answer.sources }
      : { ...respond('memory', line, t.j, ''), fallback: true }
    if (valid) thread.memory = answer.memory.slice(0, 260)
    thread.turns.push([line, response.words])
    if (thread.turns.length > 10) thread.turns.shift()
    t.threads.memory = thread
    room.dirty = true
    reply(response)
  }
  if (!room.voices) return finish()
  const { p, life } = t
  const prompt: Prompt = {
    speaker: 'memory',
    choices: ['answer'],
    line,
    first: greeting('memory', t.j),
    turns: thread.turns,
    memory: thread.memory,
    situation: [
      'Arrakeen ' + chapter(room.war, room.time),
      'Day ' + dayAtDawn(room.time) + ', local time ' + timeLabel(room.time),
      inSouth(p) ? 'In the southern camp. ' + councilGuide(room.war, room.time, t.j) : 'In the north',
      'instruments ' +
        Object.entries(equipment(t.found))
          .filter(([, held]) => held)
          .map(([name]) => name)
          .join(', '),
      'water ' + Math.round(life.water * 100) + '%',
      'position in game metres x=' + Math.round(p.x) + ' z=' + Math.round(p.z),
      'equipment and skills ' +
        t.j.marks
          .filter((k) => /^[a-z]+$/.test(k))
          .slice(0, 28)
          .join(', '),
      'holding ' + (t.j.equipped ?? t.j.tool ?? (t.j.hooks ? 'hooks' : 'nothing')),
      'riding ' + !!t.riding.active,
      'southern oath ' + t.j.marks.includes(oath),
    ].join('. '),
  }
  const abort = new AbortController()
  t.speaking = { turn, abort }
  const apply = (answer: Decision | null | undefined) => {
    if (abort.signal.aborted || t.speaking?.abort !== abort) return
    t.speaking = undefined
    if (!t.online || t.down || t.trial || !has(t.j, 'memory')) return
    finish(answer)
  }
  void room.voices(prompt, abort.signal, room.owner(t)).then(apply, () => apply(undefined))
}

export function converse(
  room: Room,
  t: Traveller,
  who: Person,
  line: string,
  turn: number,
  valid: () => boolean,
) {
  const reply = (response: Lesson) => {
    if (t.notes.length < 32) t.notes.push({ type: 'reply', turn, response })
  }
  const { id, role } = who.post
  const name = speaker(who.post)
  const first = welcome(who, room.war, room.time, t.j) ?? greeting(role, t.j)
  const thread: Thread = (name && t.threads[name]) || { turns: [], memory: '' }
  const voice = /^v\s*:/i.test(line)
  const finish = (result: Lesson) => {
    if (result.order) {
      compel(who, result.order)
      room.commanders.set(who, t)
    } else {
      t.history.set(id, result.words)
      if (name && !voice) {
        thread.turns.push([line, result.words])
        if (thread.turns.length > 10) thread.turns.shift()
        t.threads[name] = thread
        room.dirty = true
      }
    }
    if (result.teach && award(t.j, result.teach)) {
      if (result.teach === 'ride') draw(t.j, 'hooks')
      room.dirty = true
    }
    if (result.seal) award(t.j, result.seal === 'trial' ? writ : oath)
    reply(result)
  }
  if (pursuing(t.j, who) && !voice) return reply({ words: 'You attacked our people. Leave.' })
  if (enlisted(t.j) && !voice) {
    if (opposes(t.j, who)) return reply({ words: 'You bear their seal. Draw your blade.' })
    if (role === 'guard' && name !== 'prefect')
      return reply({
        words: 'The arena mark. You may pass. Our ships will handle the northern refuges.',
      })
  }
  if (t.speaking) return reply({ words: 'Wait for an answer.' })
  if (name === 'prefect' && !enlisted(t.j) && (!disarmed(t.j) || t.provokedUntil > room.time))
    return reply({
      words:
        t.provokedUntil > room.time ? 'Get out of my sight.' : 'Put that away. No blade. No shield.',
    })
  if (voice && (name === 'elder' || name === 'prefect'))
    return reply({ words: 'Your command finds no purchase.' })
  if (!name || !room.voices || voice) return finish(scripted(room, t, who, line, first))

  const abort = new AbortController()
  t.speaking = { turn, abort }
  const prompt = request(room, t, name, thread, first, line)
  // Keep inference off the simulation clock. The room can change hands,
  // the NPC can die, and the player can leave before a response arrives.
  const apply = (answer: Decision | null | undefined) => {
    if (abort.signal.aborted || t.speaking?.abort !== abort) return
    t.speaking = undefined
    if (
      !t.online ||
      t.down ||
      t.p.mounted ||
      t.p.footing.down ||
      t.drink ||
      !valid() ||
      pursuing(t.j, who) ||
      (name === 'prefect' && !enlisted(t.j) && (!disarmed(t.j) || t.provokedUntil > room.time))
    )
      return reply({ words: 'The conversation broke off.' })
    if (answer === undefined) return reply({ words: 'I missed that. Say it again.', fallback: true })
    if (
      !answer ||
      !prompt.choices.includes(answer.decision) ||
      typeof answer.words !== 'string' ||
      !answer.words.trim() ||
      answer.words.length > 500 ||
      typeof answer.memory !== 'string'
    )
      return reply({ words: 'I lost the thread. Ask me again.', fallback: true })
    if (!request(room, t, name, thread, first, line).choices.includes(answer.decision))
      return reply({ words: 'Things have changed since you asked.' })
    const result: Lesson = { words: answer.words }
    thread.memory = answer.memory.slice(0, 260)
    // Only interpret the exact decisions this specific speaker was offered.
    for (const k of available(room, t, name)) {
      if (answer.decision === 'offer_' + k) thread.offer = k
      if (answer.decision === 'give_' + k) {
        delete thread.offer
        if (k === 'trial' || k === 'oath') result.seal = k
        else result.teach = k
      }
    }
    if (name === 'prefect' && answer.decision === 'hostile') {
      provoke(room, t)
      delete thread.offer
    }
    finish(result)
  }
  void room.voices(prompt, abort.signal, room.owner(t)).then(apply, () => apply(undefined))
}
