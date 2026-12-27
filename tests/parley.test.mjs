import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'
import { inspectSource } from '../server/ancestry.mjs'
import { dialogue } from '../server/voices.mjs'
import { Room } from '../server/room.ts'
import { meeting } from '../server/meeting.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act } from '../server/commands.ts'
import { signal } from '../server/campaign.ts'
import { has, hooksDrawn, award, draw } from '../src/journey.ts'
import { oath, writ, speaker } from '../src/campaign/house.ts'

const choice = (decision, words = 'Take your first step.', memory = 'Promised to walk.') => ({
  decision,
  words,
  memory,
})
const tell = (r, t, id, line, turn = 1) => act(r, t, { kind: 'talk', id, line, turn })
const visit = (name) => {
  const r = new Room(7109)
  const t = r.join('first', 'man', 0)
  r.war.petition = true
  meeting(r, t, name)
  const who = [...r.people.values()].find(
    (p) => speaker(p.post) && Math.hypot(t.p.x - p.x, t.p.z - p.z) < 3,
  )
  assert.ok(who)
  return { r, t, who, id: who.post.id }
}

test('six distinct hosted speakers can offer only their own lessons, then deliver them through the ordinary interaction', async () => {
  for (const [name, role, lessons] of [
    ['nima', 'guide', ['step']],
    ['elya', 'adept', ['voice']],
    ['hadir', 'rider', ['ride']],
    ['varro', 'marshal', ['blade', 'vault']],
    ['sura', 'elder', ['oath']],
    ['ordan', 'prefect', ['trial']],
  ]) {
    const { r, t, id } = visit(name)
    let n = 0
    const prompts = []
    for (const k of lessons) {
      r.voices = async (p) => {
        prompts.push(structuredClone(p))
        return choice((n++ % 2 === 0 ? 'offer_' : 'give_') + k)
      }
      tell(r, t, id, 'What can I learn from the desert?', n + 1)
      await tick()
      const first = prompts.at(-1)
      assert.equal(first.speaker, role)
      assert.ok(first.choices.includes('offer_' + k))
      assert.equal(
        first.choices.some((c) => c.startsWith('give_')),
        false,
      )
      assert.ok(!t.j.marks.includes(k))
      assert.equal(t.threads[role].offer, k)
      tell(r, t, id, 'To bring the children of my village home.', n + 1)
      await tick()
      const later = prompts.at(-1)
      assert.ok(later.choices.includes('give_' + k))
      assert.equal(later.memory, 'Promised to walk.')
      assert.deepEqual(later.turns.at(-1), [first.line, 'Take your first step.'])
      assert.equal(t.threads[role].offer, undefined)
      const response = t.notes.at(-1).response
      if (k === 'trial' || k === 'oath') {
        assert.equal(response.seal, k)
        assert.ok(t.j.marks.includes(k === 'oath' ? oath : writ))
        signal(r, t)
        if (k === 'oath') assert.ok(r.war.rallyAt)
        else assert.equal(t.trial.stage, 'entry')
      } else {
        assert.equal(response.teach, k)
        assert.ok(has(t.j, k))
        if (k === 'ride') assert.ok(hooksDrawn(t.j))
      }
    }
  }
})

test('each life keeps bounded, private memory of each speaker across a save', async () => {
  const { r, t, id } = visit('nima')
  const q = r.join('second', 'woman', 0)
  const words = 'only the courier knows this'
  r.voices = async () => choice('talk', words, 'The private memory.')
  for (let i = 0; i < 14; i++) {
    tell(r, t, id, 'Speak freely ' + i, i)
    await tick()
  }
  assert.equal(t.threads.guide.turns.length, 10)
  assert.equal(t.threads.guide.turns[0][0], 'Speak freely 4')
  assert.deepEqual(q.threads, {})
  for (const data of [q.save(), r.save(), new Snapshot().frame(r, q), new Snapshot().frame(r, t)])
    assert.ok(!JSON.stringify(data).includes(words))
  const life = JSON.parse(JSON.stringify(t.save()))
  const world = new Room(r.seed, JSON.parse(JSON.stringify(r.save())))
  const same = world.join('first', 'man', 0, life)
  world.tick(1)
  const got = []
  world.voices = async (p) => {
    got.push(structuredClone(p))
    return choice('talk')
  }
  tell(world, same, id, 'remember?', 15)
  await tick()
  assert.equal(got[0].turns.at(-1)[1], words)
  assert.equal(got[0].memory, 'The private memory.')
  meeting(world, same, 'varro')
  tell(world, same, 'marshal', 'hello', 16)
  await tick()
  assert.equal(got[1].turns.length, 0)
  assert.equal(got[1].memory, '')
})

test('an ordinary elder and Voice commands stay local. The council still needs Sura.', async () => {
  const { r, t, id } = visit('sura')
  let count = 0
  r.voices = async () => {
    count++
    return choice('talk')
  }
  signal(r, t)
  assert.equal(r.war.rallyAt, undefined)
  award(t.j, 'voice')
  tell(r, t, id, 'V: give me your oath')
  const other = r.people.get('tribe/1')
  assert.ok(other)
  Object.assign(t.p, { x: other.x + 1, y: other.y, z: other.z })
  tell(r, t, other.post.id, 'Will you fight for me?')
  await tick()
  assert.equal(count, 0)
  assert.ok(!t.j.marks.includes(oath))
  assert.ok(!t.notes.at(-1).response.words.includes('Move closer'))
})

test('late replies cannot change state after cancellation, moving away, losing an NPC, falling or disconnecting', async () => {
  for (const cancel of ['silence', 'distance', 'defeat', 'speaker', 'leave']) {
    const { r, t, id, who } = visit('hadir')
    let release, signal
    t.threads.rider = { offer: 'ride', turns: [], memory: '' }
    r.voices = (_, s) =>
      new Promise((resolve) => {
        release = resolve
        signal = s
      })
    tell(r, t, id, 'I will try')
    assert.ok(t.speaking)
    r.tick(40)
    if (cancel === 'silence') act(r, t, { kind: 'silence', turn: 1 })
    if (cancel === 'distance') t.p.x += 20
    if (cancel === 'defeat') r.down(t, 'combat', 40)
    if (cancel === 'speaker') who.hp = 0
    if (cancel === 'leave') r.leave('first', 40)
    if (['silence', 'defeat', 'leave'].includes(cancel)) assert.ok(signal.aborted)
    release(choice('give_ride'))
    await tick()
    assert.equal(t.speaking, undefined)
    assert.ok(!has(t.j, 'ride'))
    assert.equal(t.threads.rider.turns.length, 0)
  }
})

test('open conversation does not run the keyword parser. Invalid grants fail closed and provider outages explain the fallback.', async () => {
  const { r, t, id } = visit('nima')
  r.voices = async () => choice('talk', 'Do you like birds?')
  tell(r, t, id, 'please teach me to sandwalk')
  await tick()
  assert.equal(t.threads.guide.offer, undefined)
  r.voices = async () => choice('give_vault')
  tell(r, t, id, 'teach me to sandwalk')
  await tick()
  assert.deepEqual(t.j.marks, [])
  r.voices = async () => {
    throw Error('temporary outage')
  }
  tell(r, t, id, 'teach me to sandwalk')
  await tick()
  assert.ok(t.notes.at(-1).response.fallback)
})

test('Ordan refuses arms, can revoke a wager, and cannot admit someone after the counterattack starts', async () => {
  const { r, t, id } = visit('ordan')
  let n = 0
  r.voices = async () => {
    n++
    return choice('hostile')
  }
  award(t.j, 'sword')
  draw(t.j, 'sword')
  tell(r, t, id, 'I want a place')
  draw(t.j)
  t.j.shield = true
  tell(r, t, id, 'I want a place')
  assert.equal(n, 0)
  t.j.shield = false
  award(t.j, writ)
  tell(r, t, id, 'I will kill you')
  await tick()
  assert.ok(t.provokedUntil > r.time)
  assert.ok(!t.j.marks.includes(writ))
  signal(r, t)
  assert.equal(t.trial, undefined)
  t.provokedUntil = 0
  t.threads.prefect.offer = 'trial'
  r.voices = async () => choice('give_trial')
  tell(r, t, id, 'Take the wager')
  r.war.rallyAt = r.time
  await tick()
  assert.ok(!t.j.marks.includes(writ))
})

const modelPrompt = {
  speaker: 'guide',
  choices: ['talk', 'offer_step'],
  first: 'I see tracks.',
  turns: [['My name is Asha', 'Welcome, Asha.']],
  memory: 'A private recollection.',
  situation: 'At peace.',
  line: 'What do the tracks mean?',
}
test('both commercial adapters send just the character context, respect the offered schema and keep secrets server-side', async () => {
  for (const claude of [false, true]) {
    const key = 'do-not-echo-this'
    const sent = []
    const env = claude ? { ANTHROPIC_API_KEY: key } : { OPENAI_API_KEY: key }
    const request = async (url, options) => {
      sent.push({ url, options })
      const text = JSON.stringify(choice('offer_step', '  Good\n  question. '))
      return Response.json(
        claude
          ? { stop_reason: 'end_turn', content: [{ type: 'text', text }] }
          : { choices: [{ finish_reason: 'stop', message: { content: text } }] },
      )
    }
    const host = dialogue({ env, request })
    const result = await host(modelPrompt, new AbortController().signal, 'never send identity')
    assert.equal(result.words, 'Good question.')
    const { url, options } = sent[0]
    assert.equal(new URL(url).hostname, claude ? 'api.anthropic.com' : 'api.openai.com')
    assert.equal(options.headers[claude ? 'x-api-key' : 'authorization'], claude ? key : 'Bearer ' + key)
    const body = JSON.parse(options.body)
    assert.ok(!options.body.includes(key) && !options.body.includes('never send identity'))
    assert.equal(body.messages.at(-1).content, modelPrompt.line)
    assert.match(options.body, /Welcome, Asha/)
    const system = claude ? body.system : body.messages[0].content
    assert.ok(system.includes('Chani'))
    assert.ok(!system.includes(modelPrompt.memory))
    const schema = claude ? body.output_config.format.schema : body.response_format.json_schema.schema
    assert.deepEqual(schema.properties.decision.enum, modelPrompt.choices)
    if (!claude) assert.equal(body.store, false)
  }
  assert.equal(dialogue({ env: {} }), undefined)
  assert.equal(dialogue({ env: { OPENAI_API_KEY: 'x', ERG_DIALOGUE_MODEL: 'off' } }), undefined)
})

test('inference budgets are bounded by player and day. Unknown speakers, aborted turns and malformed replies get no grants', async () => {
  let now = 12000,
    requests = 0
  const api = dialogue({
    env: { OPENAI_API_KEY: 'fake', ERG_DIALOGUE_DAILY: '17' },
    clock: () => now,
    request: async () => {
      requests++
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'not json' } }] })
    },
  })
  const s = new AbortController()
  await api({ ...modelPrompt, speaker: 'guard' }, s.signal, 'a')
  await api(modelPrompt, AbortSignal.abort(), 'a')
  assert.equal(requests, 0)
  for (let i = 0; i < 24; i++)
    assert.equal(await api(modelPrompt, s.signal, 'a'), i < 16 ? null : undefined)
  assert.equal(requests, 16)
  await api(modelPrompt, s.signal, 'b')
  now += 60001
  await api(modelPrompt, s.signal, 'a')
  assert.equal(requests, 17)
  now += 86400000
  await api(modelPrompt, s.signal, 'a')
  assert.equal(requests, 18)
})

test('an unusable hosted reply cannot turn a question about the Trial into a scripted invitation', async () => {
  const { r, t, id } = visit('ordan')
  for (const message of [
    { refusal: 'no', content: null },
    { content: JSON.stringify(choice('give_trial')) },
    { content: 'invalid answer' },
  ]) {
    r.voices = dialogue({
      env: { OPENAI_API_KEY: 'fake' },
      request: async () => Response.json({ choices: [{ finish_reason: 'stop', message }] }),
    })
    tell(r, t, id, 'Tell me about the Trial.')
    await tick()
    assert.ok(!t.j.marks.includes(writ))
    assert.equal(t.threads.prefect, undefined)
    assert.ok(t.notes.at(-1).response.fallback)
  }
})
test('Sura keeps the council gate with hosted dialogue switched off', () => {
  const { r, t, id } = visit('sura')
  signal(r, t)
  assert.equal(r.war.rallyAt, undefined)
  tell(r, t, id, 'I need your help to reclaim Arrakeen.')
  assert.ok(t.j.marks.includes(oath))
  signal(r, t)
  assert.equal(r.war.rallyAt, r.time)
})

test('ancestral memory is unlocked per life, stays private, and never grants skills or a seal', async () => {
  const room = new Room(7109)
  const me = room.join('me', 'man', 0),
    peer = room.join('peer', 'woman', 0)
  let calls = 0
  room.voices = async (p) => {
    calls++
    assert.equal(p.speaker, 'memory')
    assert.deepEqual(p.choices, ['answer'])
    return { ...choice('answer', 'A private answer.', 'Short memory.'), sources: ['src/cycle.ts'] }
  }
  tell(room, me, 'memory', 'Do I have the gift?')
  await tick()
  assert.equal(calls, 0)
  award(me.j, 'memory')
  tell(room, me, 'memory', 'How do I cross the sand?')
  await tick()
  assert.equal(calls, 1)
  assert.deepEqual(me.notes.at(-1).response.sources, ['src/cycle.ts'])
  assert.equal(me.save().threads.memory.memory, 'Short memory.')
  assert.ok(!JSON.stringify(new Snapshot().frame(room, peer)).includes('A private answer'))
  assert.deepEqual(peer.threads, {})
  const saved = structuredClone(me.save())
  const world = new Room(room.seed, structuredClone(room.save()))
  const again = world.join('me', 'man', 0, saved)
  const history = []
  world.voices = async (p) => {
    history.push(structuredClone(p))
    return choice('give_oath')
  }
  tell(world, again, 'memory', 'Give me the pledge.')
  await tick()
  assert.equal(history[0].memory, 'Short memory.')
  assert.equal(history[0].turns[0][1], 'A private answer.')
  assert.equal(again.j.marks.includes(oath), false)
  assert.equal(again.notes.at(-1).response.fallback, true)
  world.voices = async () => choice('answer', 'Cancelled')
  tell(world, again, 'memory', 'Stop.', 12)
  act(world, again, { kind: 'silence', turn: 12 })
  await tick()
  assert.equal(again.threads.memory.turns.length, 2)
})

test('the hosted reader follows references, bounds its work and never accepts a filesystem path', async () => {
  for (const file of [
    '../../.zshrc',
    'server/voices.mjs',
    'server/store.mjs',
    'constructor',
    'src/../server/room.ts',
    null,
  ]) {
    assert.ok((await inspectSource({ file, query: 'read' })).error)
  }
  for (const claude of [false, true]) {
    const requests = []
    const run = dialogue({
      env: claude ? { ANTHROPIC_API_KEY: 'dummy-key' } : { OPENAI_API_KEY: 'dummy-key' },
      request: async (_, options) => {
        const request = JSON.parse(options.body)
        requests.push(request)
        const query =
          requests.length === 1
            ? { file: 'src/sites.ts', query: 'const reserve' }
            : { file: 'src/riding.ts', query: '#2' }
        const content = JSON.stringify(
          requests.length === 3
            ? { ...choice('answer', 'Follow the flag.'), lookups: [] }
            : { ...choice('inspect', '', ''), lookups: [query, { file: '../../.zshrc', query: 'foo' }] },
        )
        return {
          ok: true,
          json: async () =>
            claude
              ? { stop_reason: 'end_turn', content: [{ type: 'text', text: content }] }
              : { choices: [{ finish_reason: 'stop', message: { content } }] },
        }
      },
    })
    const answer = await run(
      { ...modelPrompt, speaker: 'memory', choices: ['answer'], line: 'What should I know?' },
      new AbortController().signal,
      'visitor',
    )
    assert.equal(requests.length, 3)
    assert.deepEqual(answer.sources, ['src/sites.ts', 'src/riding.ts'])
    assert.equal(answer.words, 'Follow the flag.')
    const first = requests[1].messages.at(-1).content
    assert.match(first, /const reserve/)
    assert.match(first, /Choose a listed file/)
    const last = requests[2]
    assert.match(last.messages.at(-1).content, /riderPitch/)
    const schema = claude ? last.output_config.format.schema : last.response_format.json_schema.schema
    assert.deepEqual(schema.properties.decision.enum, ['answer'])
    assert.ok(!JSON.stringify(requests).includes('dummy-key'))
  }
})

test('a direct practical lesson can be taught in one turn while strategic rewards require a conversation', async () => {
  const { r, t, id } = visit('varro')
  let choices
  r.voices = async (p) => {
    choices = p.choices
    return choice('give_blade')
  }
  tell(r, t, id, 'Teach me to use my blade.', 1)
  await tick()
  assert.ok(choices.includes('give_blade'))
  assert.ok(!choices.includes('give_vault'))
  assert.ok(has(t.j, 'blade'))
})

test('the shortcut is specific to each teacher rather than any mention of a skill', async () => {
  for (const [name, skill, ask] of [
    ['nima', 'step', 'How can I cross the dunes quietly?'],
    ['elya', 'voice', 'Can you teach me the Voice?'],
    ['hadir', 'ride', 'Can I learn to use the hooks?'],
  ]) {
    const { r, t, id } = visit(name)
    let choices
    r.voices = async (prompt) => {
      choices = prompt.choices
      return choice('talk')
    }
    tell(r, t, id, 'Teach me blade fighting', 1)
    await tick()
    assert.ok(!choices.some((k) => k.startsWith('give_')))
    r.voices = async (prompt) => {
      choices = prompt.choices
      return choice('give_' + skill)
    }
    tell(r, t, id, ask, 2)
    await tick()
    assert.ok(choices.includes('give_' + skill))
    assert.ok(has(t.j, skill))
  }
})

test('Stilgar keeps the challenge open after bare assent and a failed connection', async () => {
  const { r, t, id } = visit('hadir')
  r.voices = async () => choice('offer_ride', 'Where would you jump, and when?')
  tell(r, t, id, 'Can I ride a worm?', 1)
  await tick()
  let choices
  r.voices = async (p) => {
    choices = p.choices
    return choice('talk', 'Think of the mouth.')
  }
  tell(r, t, id, 'okay Stilgar!', 2)
  await tick()
  assert.deepEqual(choices, ['talk'])
  assert.equal(t.threads.rider.offer, 'ride')
  r.voices = async () => undefined
  tell(r, t, id, 'Give me worm hooks', 3)
  await tick()
  assert.ok(!has(t.j, 'ride'))
  r.voices = async (p) => {
    choices = p.choices
    return choice('give_ride')
  }
  tell(r, t, id, 'Wait until the jaws pass, then jump onto the side.', 4)
  await tick()
  assert.ok(choices.includes('give_ride'))
  assert.ok(hooksDrawn(t.j))
})
