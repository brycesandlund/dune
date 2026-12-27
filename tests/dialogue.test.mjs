import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Readable } from 'node:stream'
import { narration, passage } from '../narrator.mjs'
import { answer, direction, greeting } from '../src/people/lessons.ts'
import { newJourney } from '../src/journey.ts'
import { recall } from '../src/memory.ts'

test('directions to teachers, incidental speech and genuine requests stay distinct', () => {
  const j = newJourney()
  const speak = (role, q) => answer(role, q, j, greeting(role, j))
  for (const role of ['guide', 'adept', 'marshal', 'rider']) {
    for (const question of [
      'How do I find water?',
      'Will the sun ever set?',
      'Where can I get an ornithopter?',
      'Thank you.',
      'Not interested in learning to ride.',
    ]) {
      assert.equal(speak(role, question).teach, undefined, role + ' / ' + question)
    }
  }
  assert.equal(speak('guide', 'Yes, please!').teach, 'step')
  assert.equal(speak('adept', 'Teach me how to make people obey.').teach, 'voice')
  assert.equal(speak('marshal', 'Tell me the secret.').teach, 'vault')
  assert.equal(speak('marshal', 'Yes').teach, undefined)
  assert.match(speak('scout', 'Where do I learn to ride worms?').words, /Stilgar/)
  assert.match(speak('keeper', 'Where can I learn to sandwalk?').words, /Chani/)
  assert.equal(direction("Don't shoot or follow me"), undefined)
  assert.equal(direction('Drop your blade'), 'drop')
})
test('warnings and direct requests always get fixed answers while small talk is open', () => {
  const j = newJourney()
  const basin = answer('adept', 'Can I drink what is in that basin?', j)
  assert.match(basin.words, /kill/)
  assert.ok(!basin.conversational && !basin.teach)
  const boom = answer('guide', 'What should I do if I hear a booming sound?', j)
  assert.match(boom.words, /stone/)
  assert.ok(!boom.teach)
  assert.equal(answer('marshal', 'How did you come by that sword?', j).teach, undefined)
  assert.equal(answer('marshal', 'Teach me your sword technique', j).teach, 'blade')
  assert.ok(answer('guide', 'Do you remember my name?', j).conversational)
  assert.match(recall('When does the sun rise?').words, /06:00/)
  assert.match(recall('How do I take down a flying enemy?').words, /rockets/)
  assert.match(recall('How do I avoid attracting a worm?').words, /Press X to toggle/)
  assert.match(recall('How do I avoid calling a worm?').words, /Press X to toggle/)
  assert.match(recall('Can I call a worm on a harvester?').words, /aim ahead of its tracks/)
  assert.match(answer('guide', 'How do I use a thumper on a crawler?', j).words, /behind you/)
})

test('ancestral memory picks a bounded piece of game code for each topic', async () => {
  for (const q of [
    'deal with a worm',
    'find water',
    'How do flasks work?',
    'Where do I refill my harness fuel?',
    'How can I reload the siege laser?',
    'Why are the locals chasing me?',
    'How can I revive someone?',
    'Where is a fountain?',
    'when does the sun set',
    'water of life',
    'vault',
    'pistol',
    'aircraft',
    'How does the Hunter-Seeker work?',
    'Where do I refill my ornithopter fuel?',
    'Why did I crash?',
    'Where is my vision on the map?',
    'shield',
    'harvester',
    'siphon',
    'inventory',
    'thumper',
    'riding',
    'help',
    '../../runs.mjs',
  ]) {
    const response = await passage(q)
    assert.ok(response.startsWith(recall(q).words))
    assert.ok(response.includes('.ts\n'), q)
    assert.ok(response.length < 1850)
    assert.ok(!response.includes('runStore('))
  }
})
const hints = { partner: 'guide', raw: 'What is your name?', history: ['Feet together.'] }
async function send(handle, body = hints, site = 'same-origin', method = 'POST') {
  const req = Object.assign(Readable.from([JSON.stringify(body)]), {
    url: '/api/dialogue',
    method,
    headers: { 'sec-fetch-site': site, 'content-type': 'application/json' },
  })
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v
    },
    end(value) {
      this.data = value
    },
  }
  await handle(req, res, () => assert.fail('unhandled'))
  return res
}
test('the optional local narrator receives only the selected conversation and returns text', async () => {
  let payload
  const service = narration('test-model', async (url, options) => {
    assert.equal(new URL(url).hostname, '127.0.0.1')
    payload = JSON.parse(options.body)
    return Response.json({
      done_reason: 'stop',
      message: { content: JSON.stringify({ speech: '  Tread softly.  ' }) },
      award: 'voice',
    })
  })
  const response = await send(service)
  assert.equal(response.statusCode, 200)
  assert.deepEqual(JSON.parse(response.data), { words: 'Tread softly.' })
  assert.match(payload.messages[0].content, /Chani/)
  assert.match(payload.messages[1].content, /Feet together/)
  assert.equal(payload.model, 'test-model')
  assert.deepEqual(payload.format.required, ['speech'])
  await send(service, { ...hints, partner: 'memory', raw: 'thirst', history: [] })
  assert.deepEqual(payload.format.required, ['topic'])
  assert.match(payload.messages[1].content, /cycle.ts/)
  assert.ok(!JSON.stringify(payload).includes('Feet together.'))
  assert.equal((await send(service, { ...hints, partner: 'constructor' })).statusCode, 400)
  assert.equal((await send(service, { ...hints, history: [{}] })).statusCode, 400)
  assert.equal((await send(service, hints, 'cross-site')).statusCode, 403)
})
test('only an explicitly configured narrator advertises dialogue', async () => {
  const status = (model) => send(narration(model), {}, 'same-origin', 'HEAD')
  const disabled = await status('')
  assert.equal(disabled.statusCode, 204)
  assert.ok(!disabled.headers['X-Dialogue'])
  const enabled = await status('qwen3:4b')
  assert.equal(enabled.headers['X-Dialogue'], 'local')
  assert.equal(enabled.headers['Cache-Control'], 'no-store')
})

test('memory can select a real topic but cannot author survival advice', async () => {
  const raw = 'Can I invite the giant to my location?'
  const payload = { partner: 'memory', history: [], raw }
  const result = (fields, reason = 'stop') =>
    narration('model', async () =>
      Response.json({ done_reason: reason, message: { content: JSON.stringify(fields) } }),
    )
  const response = await send(result({ topic: 'thumper', speech: 'Throw a rock.' }), payload)
  assert.equal(JSON.parse(response.data).words, recall('thumper').words)
  assert.equal((await send(result({ topic: '../runs.mjs' }), payload)).statusCode, 204)
  assert.equal((await send(result({ speech: 'Press Q to drink.' }))).statusCode, 204)
  assert.equal((await send(result({ speech: '  Incomplete' }, 'length'))).statusCode, 204)
  assert.equal((await send(result({ speech: '<span>Hi</span>' }))).statusCode, 204)
})

test('lessons still work without an LLM and on unavailable or invalid narration', async () => {
  for (const service of [
    narration(''),
    narration('model', () => {
      throw Error('not loaded')
    }),
    narration('model', async () => Response.json({ message: { content: '<not-text>' } })),
  ])
    assert.equal((await send(service)).statusCode, 204)
  assert.equal(answer('guide', 'Can I learn to sandwalk?', newJourney()).teach, 'step')
})
