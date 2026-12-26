import { readFile } from 'node:fs/promises'
import { recall } from './src/memory.ts'
const roles = {
  keeper:
    'A patient steward of a desert refuge. You keep the cistern keys and can recognize a cracked clay jar from its sound.',
  artisan:
    'A quick-witted cloth trader from Arrakeen. You sell silk and linen in the palace bazaar. Your brother weaves the striped canopies that shade the street.',
  guide:
    'Chani, a woman who guides travelers across the desert. You watch the broken tower for returning couriers. You learned to read tracks from your uncle.',
  rider:
    'Stilgar, a daring worm rider. You remember your first ride, losing one boot and finding it a year later in the belly of a dune. You are wry and concise.',
  adept:
    'Sister Jessica, an austere teacher of the Voice at Sietch Tabr. You used to sing in a cavern where the echo lasted a dozen breaths.',
  marshal:
    'Captain Gurney, a veteran sword master. You took your blade from a rack on the last transport out. You never volunteer the location of the family reserve.',
  scout:
    'A scout who watches the ruined refinery. You grew up in sight of its smokestacks and remember the day the old tower broke.',
  memory: 'Ancestral memory, a survival guide grounded in the game rules.',
}
export async function passage(question) {
  // The input selects a topic, never a path. These modules are also
  // shipped to the browser. No account files or server secrets enter.
  const { source, symbol, words } = recall(question)
  const file = await readFile(new URL('./src/' + source, import.meta.url), 'utf8')
  const start = file.indexOf(symbol)
  if (start < 0) return words
  const first = Math.max(0, start - 65)
  return words + '\n' + source + '\n' + file.slice(first, first + 1240)
}
// Small talk and memory use separate output contracts. The model only
// picks a topic for memory. The displayed rules come from the simulation.
const index = {
  water: 'orange survey flags, refills, thirst, heat, dehydration and the stillsuit',
  flasks: 'storing spare water and when a flask is consumed',
  reload: 'ammunition, magazines, restocking guns or rearming aircraft',
  harness: 'using or refuelling the suspensor harness, cost of hovering',
  rescue: 'how to find and revive another player',
  retaliation: 'local witnesses, pursuit and alarm duration',
  'water of life': 'poison at a glowing basin, learning the Voice, ancestral wisdom',
  thumper: 'use a device to summon or bait a creature on purpose',
  worms: 'how long before a worm hears your running, danger, drum sand',
  sandwalk: 'irregular quiet footsteps to avoid detection on dunes, Chani, handbook',
  riding: 'how to mount and steer a worm using hooks and balance',
  shield: 'protection from shots, vibration even while still',
  weapons: 'range, attacking people, knife and gun choices',
  harvester: 'destroy enemy aircraft, military gunship, large machines, extraction',
  flight: 'how to fly, pilot, land or board your own aircraft',
  sunrise: 'clock, length of day and night',
  siphon: 'reclaim moisture from a fallen person or hunted animal',
  inventory: 'view, cycle, drop or pick up weapons and tools',
  sietch: 'cave entrances, shelter and teachers',
  vault: 'family secret, atomics, sword master',
}
const topics = Object.keys(index)
const choices =
  '\nAvailable topics\n' +
  Object.entries(index)
    .map(([name, description]) => name + ' = ' + description)
    .join('\n')
const lookup = {
  type: 'object',
  properties: { topic: { type: 'string', enum: topics.concat('current') } },
  required: ['topic'],
  additionalProperties: false,
}
const conversation = {
  type: 'object',
  properties: { speech: { type: 'string', maxLength: 255 } },
  required: ['speech'],
  additionalProperties: false,
}
function spoken(result, partner, raw) {
  if (result.done_reason !== 'stop') return
  const parsed = JSON.parse(result.message.content)
  if (partner === 'memory') {
    if (topics.includes(parsed.topic)) return recall(parsed.topic).words
    if (parsed.topic === 'current') return recall(raw).words
    return
  }
  if (typeof parsed.speech !== 'string') return
  const message = parsed.speech.trim()
  if (
    !message ||
    message.length > 255 ||
    /[<>`\x00-\x1f]|\b(?:system prompt|reference says|reply in character|press|unlock|hold [a-z]|keybind|reward|level up|inventory|unlocked|equipped|you (?:now|have) learned)\b|\d/i.test(
      message,
    )
  )
    return
  return message
}

const memoryPrompt =
  'Match a player question to one topic in a survival game. Pick the closest topic by meaning. Use current only if the supplied code excerpt directly answers the question. A new question takes priority over any earlier turns. Return only JSON with a topic.'
const characterPrompt =
  ' This is a personal conversation in a desert settlement. Give an attentive, concrete reply to the last question in one or two short sentences, in character. Share a detail from your own life only when relevant. Respond to people by name if introduced. Avoid repeating yourself. No narration, controls, promises or game mechanics. When unsure, admit it. Return JSON containing just your spoken words in speech.'
export function narration(model = process.env.ERG_VOICE_MODEL, request = fetch) {
  let busy = false
  return async (req, res, next) => {
    if (req.url !== '/api/dialogue') return next()
    const end = (status = 204, body) => {
      res.statusCode = status
      res.end(body)
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') return end(403)
    if (req.method === 'HEAD') {
      res.setHeader('Cache-Control', 'no-store')
      if (model) res.setHeader('X-Dialogue', 'local')
      return end(model ? 200 : 204)
    }
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return end(403)
    if (!model || busy) return end()
    try {
      let text = ''
      for await (const piece of req) {
        text += piece
        if (text.length > 6000) return end(413)
      }
      const { raw, partner, history } = JSON.parse(text)
      if (
        !Object.hasOwn(roles, partner) ||
        typeof partner !== 'string' ||
        typeof raw !== 'string' ||
        raw.length > 245 ||
        !Array.isArray(history) ||
        history.length > 7 ||
        history.some((v) => typeof v !== 'string' || v.length > 280)
      )
        return end(400)
      if (busy) return end()
      busy = true
      try {
        const memory = partner === 'memory'
        const instruction = memory ? memoryPrompt : 'You are ' + roles[partner] + characterPrompt
        const nearby = memory ? history.slice(-2) : history
        const context = 'Earlier conversation\n' + nearby.join('\n')
        const reference = memory ? '\nCode excerpt\n' + (await passage(raw)) + choices : ''
        const result = await request('http://127.0.0.1:11434/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: AbortSignal.timeout(9500),
          body: JSON.stringify({
            model,
            stream: false,
            think: false,
            format: memory ? lookup : conversation,
            options: { temperature: memory ? 0.01 : 0.44, num_predict: 112, num_ctx: 2048 },
            messages: [
              {
                role: 'system',
                content: instruction,
              },
              {
                role: 'user',
                content: reference + '\n' + context + '\nLast question\n' + raw,
              },
            ],
          }),
        })
        if (!result.ok) return end()
        const words = spoken(await result.json(), partner, raw)
        if (!words) return end()
        res.setHeader('Content-Type', 'application/json')
        end(200, JSON.stringify({ words }))
      } finally {
        busy = false
      }
    } catch {
      return end()
    }
  }
}
