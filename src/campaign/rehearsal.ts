// Local diagnostic visits run the same Room, controls and snapshot codec
// as multiplayer, without opening a socket or touching anyone's save.
import { guardPost } from '../people/patrol.ts'
import { deployment } from '../works/machinery.ts'
import { cityGuards, reliefPost, reliefSize } from './people.ts'
import { Spice, glimpses } from '../spice.ts'
import { trial } from '../trial/duel.ts'
import { prefect, iron, remnant } from './house.ts'
import { groups } from './resistance.ts'
import type { Dialogue } from '../../server/parley.ts'
import { Room } from '../../server/room.ts'
import { Snapshot } from '../../server/snapshot.ts'
import { MAX_SEED, STEP_SECONDS, type Input } from '../online/protocol.ts'
import { city, burrows, supplies } from '../landmarks.ts'
import { award, draw, skills, recordFall } from '../journey.ts'
import { equipment } from '../sites.ts'
import { START, DAY } from '../cycle.ts'
import { council, sura, crossing, latitude, passage, trail } from './atlas.ts'
import { rally } from './state.ts'
import { clamp } from '../geography.ts'

export function rehearsal(name: string, params: URLSearchParams, voices?: Dialogue) {
  const seed = Number(params.get('seed') ?? 7109)
  const arrival = name === 'arrival'
  const room = new Room(arrival && Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED ? seed : 7109)
  room.voices = voices
  room.war.petition = true
  const socket = new Snapshot()
  const t = room.join('visit', 'woman', 0)!
  const { p, j } = t,
    { war: w, field } = room
  if (!arrival) {
    for (const key of [...Object.keys(supplies), ...Object.keys(skills)]) award(j, key)
    for (const tool of ['thumper', 'scope', 'paracompass', 'chronometer', 'hydration'])
      t.found.push(tool + ':practice')
    // The visitor starts with the tool featured in the scene.
    if (['valley', 'skyline', 'raid', 'wildlife'].includes(name)) draw(j, 'scope', equipment(t.found))
    else if (name === 'burner') draw(j, 'burner')
    else if (name === 'patrol') draw(j, 'lasgun')
    else if (name === 'invasion' || name === 'defence') draw(j, 'scope', equipment(t.found))
    else draw(j, 'crysknife')
    t.life.stillsuit = true
    t.life.water = 1
  }
  const scene = (x: number, z: number, yaw: number, pitch = 0, y?: number) => {
    Object.assign(p, {
      x,
      y: y ?? field.floor(x, z),
      z,
      yaw,
      pitch,
      airborne: y !== undefined,
      floating: y !== undefined,
    })
  }
  let time = START
  // Advance the epoch, leaving seeded calendars in the live worlds alone.
  const at = Number(params.get('at'))
  const age = (base: number, max = 300) =>
    params.has('at') && Number.isFinite(at) ? clamp(at, 0, max) : base
  if (name === 'visions' || name === 'meal') {
    // Exercise the real intake or a guaranteed invitation. Neither seed
    // nor seen scenes are written to the player's live world.
    if (name === 'meal') {
      scene(burrows[0].x + 7.6, burrows[0].z - 2.25, 1.6, 0.088)
      t.spice = new Spice({}, () => 0.22)
    } else {
      time += 34
      scene(-171, 301, -0.5, -0.169)
    }
    const sceneId = params.get('scene')
    if (glimpses.some((g) => g === sceneId)) t.spice.memory.seen = glimpses.filter((g) => g !== sceneId)
  } else if (name === 'reinforcements' || name === 'laststand') {
    time = name === 'laststand' ? 3.5 * DAY - 28 : DAY * 3.25 - 7
    // Keep the last guard in the first occupation day, before reinforcements.
    w.occupied = time - (name === 'laststand' ? Math.min(315, DAY / 4 - 40) : 315)
    w.invasion = w.occupied - 224
    w.nextPatrol = w.nextAmbush = w.nextSiege = time + 650
    if (name === 'laststand') {
      // No special victory path. Leave the prefect and a live blade.
      for (const post of cityGuards) award(room.history, 'lost/' + post.id)
      for (let i = 0; i < reliefSize(1); i++) award(room.history, 'lost/' + reliefPost(1, i).id)
      for (const b of field.outposts.values()) {
        for (const post of guardPost(b))
          if (post.role === 'guard') award(room.history, 'lost/' + post.id)
        if (b.rich)
          award(
            room.history,
            'wreck/crawler' + deployment(b, room.seed).suffix + '@' + (time - 55).toFixed(3),
          )
      }
      draw(j, 'sword')
      scene(prefect.x + 2.12, prefect.z, -Math.PI / 2, 0.16)
    } else {
      const q = reliefPost(2, 16)
      draw(j, 'lasgun')
      scene(q.x + 34, q.z + 0.7, -Math.PI / 2, 0.1, field.floor(q.x, q.z) + 4)
    }
  } else if (name === 'trial' || name === 'conquest') {
    time = 3.5 * DAY - 28
    w.occupied = time - 315
    w.invasion = w.occupied - 224
    w.nextPatrol = w.nextAmbush = w.nextSiege = time + 640
    if (name === 'trial') {
      scene(prefect.x + 2, prefect.z, -Math.PI / 2, 0.04)
      t.trial = trial(false)
    } else {
      // One real defender left. Victory still requires a legal hit.
      const last = remnant[0]
      for (const g of groups())
        for (const a of g.members) if (a.id !== last.id) award(room.history, recordFall(a.id, a))
      award(j, iron)
      draw(j, 'sword')
      scene(last.x + 2.28, last.z, -Math.PI / 2, 0.179)
    }
  } else if (name === 'invasion' || name === 'duel' || name === 'defence') {
    time = w.invasion + age(name === 'duel' ? 88 : name === 'defence' ? 12 : 43, 224)
    if (name === 'duel') {
      scene(city.x + 468, city.z - 1.8, -1.44, 0.021)
      draw(j, 'crysknife')
    } else if (name === 'defence') scene(city.x + 554, city.z - 21, -0.01, -0.461)
    else scene(city.x - 127, city.z - 35, 1.53, -0.071, 91)
  } else if (name === 'occupation' || name === 'patrol' || name === 'raid' || name === 'siege') {
    time = name === 'raid' ? START + 39 * 280 + 55 : name === 'patrol' ? 3.737 * DAY : 3.5 * DAY - 28
    w.occupied = time - 315
    w.invasion = w.occupied - 224
    w.nextPatrol = w.nextAmbush = w.nextSiege = time + 650
    if (name === 'patrol') {
      const heading = 0.111
      scene(-1945, -3142, heading, -0.308)
      const x = p.x + 53 * Math.sin(heading),
        z = p.z + 53 * Math.cos(heading)
      w.sorties = 1
      w.patrols = [
        {
          x,
          z,
          y: field.floor(x, z),
          yaw: Math.PI + heading,
          id: 'drop-1',
          count: 12,
          at: time - age(20, 145),
        },
      ]
    } else if (name === 'siege') {
      const index =
        [0, 1, 3, 4].includes(Number(params.get('hall'))) && params.has('hall')
          ? Number(params.get('hall'))
          : 1
      const b = burrows[index]
      scene(b.x + 271 * b.turn, b.z - 367 * b.turn, (b.turn === 1 ? 0 : Math.PI) - 1.226, 0.056, 156)
      w.sieges = [index, ...[0, 1, 3, 4].filter((k) => k !== index)]
      w.siege = { index, at: time - age(37, 113), id: 'siege-1', support: params.has('fleet') }
      w.attempts = params.has('fleet') ? 3 : 1
      draw(j, 'cutter')
    } else if (name === 'raid') {
      w.ambush = { id: 'crawler', site: { x: -173, z: 348 }, at: time - age(7, 30) }
      scene(-254, 187, 0.516, 0.25, 88)
    } else scene(city.x + 396, city.z - 10, -1.55, 0.06)
  } else if (
    name === 'pass' ||
    name === 'oath' ||
    name === 'retake' ||
    name === 'victory' ||
    name === 'south'
  ) {
    time = (name === 'south' || name === 'oath') && params.has('night') ? 3.834 * DAY : 3.58 * DAY
    w.occupied = time - 472
    w.invasion = w.occupied - 224
    w.nextPatrol = w.nextAmbush = w.nextSiege = time + 715
    if (name === 'pass') {
      scene(trail.x + 4, trail.z - 1, Math.atan2(crossing.x - trail.x, crossing.z - trail.z), 0.072)
    } else if (name === 'retake' || name === 'victory') {
      const won = name === 'victory'
      const tick = won ? 245 + age(10, 120) : age(66, 245)
      w.rallyAt = time - tick
      for (const step of [66, 134]) if (tick > step) w.orders.push(w.rallyAt + step)
      if (won) {
        w.victory = w.rallyAt + 245
        w.orders.push(w.victory)
      }
      const post = rally[Math.min(2, w.orders.length)]
      const u = won ? 0 : clamp((tick - [0, 66, 134][w.orders.length]) / [66, 68, 111][w.orders.length])
      const from = rally[w.orders.length - 1]?.x ?? city.x + 603
      const x = won ? post.x : from + (post.x - from) * u
      scene(x + 8, city.z - 1.2, -1.556, won ? -0.119 : -0.026)
    } else if (name === 'oath') scene(sura.x, sura.z - 2.34, 0, 0.064)
    else scene(council.x + 122, council.z - 64, -1.061, 0.31, 49)
  } else if (name === 'crossing' || name === 'riding') {
    time = 3.58 * DAY
    w.occupied = time - 472
    w.invasion = w.occupied - 224
    w.nextPatrol = w.nextAmbush = w.nextSiege = time + 715
    const dx = -0.9963,
      dz = -0.086
    const lead = clamp(Number(params.get('lead')) || 270, 35, 3000)
    const off = (passage - latitude(crossing.x, crossing.z) - lead) / (-dx * 0.98366661 - dz * 0.18)
    const x = name === 'crossing' ? crossing.x + dx * off : trail.x - 124,
      z = name === 'crossing' ? crossing.z + dz * off : trail.z
    const yaw = Math.atan2(dx, dz)
    scene(x, z, yaw, 0.17)
    draw(j, 'hooks')
    const runner = {
      x,
      z,
      dx: Math.sin(yaw),
      dz: Math.cos(yaw),
      age: 30,
      speed: 34,
      radius: 29,
      remaining: -25,
      below: false,
      dive: 0,
      locked: true,
    }
    room.worm.state.charges.push(runner)
    room.worm.state.count++
    p.x += runner.dz * 30 - runner.dx * 17
    p.z -= runner.dx * 30 + runner.dz * 17
    p.airborne = true
    t.riding.use(room.worm, p)
    if (t.riding.active?.hooks)
      Object.assign(t.riding.active.hooks, { time: 6, secured: true, roll: 0, speed: 0 })
  } else if (name === 'valley') {
    time = 0.394 * DAY
    scene(city.x - 1050, city.z - 154, -1.42, 0.217, 221)
  } else if (name === 'skyline') scene(city.x + 575, city.z - 381, -1.209, 0.351, 316)
  else if (name === 'market') scene(city.x + 332, city.z - 19, -1.39, 0.036)
  else if (name === 'wildlife') scene(-4, 107.16, -0.012, 0.703)
  else if (name === 'fountain') {
    scene(burrows[0].x, burrows[0].z - 43, -0.56, 0.14)
    t.life.water = 0.33
  } else if (!arrival) scene(0, 96, 0, 0.18)
  room.time = time - STEP_SECONDS
  let ms = 0,
    owed = 0
  function advance(dt: number) {
    owed += dt
    let steps = 0
    while (owed >= STEP_SECONDS && steps < 45) {
      ms += STEP_SECONDS * 1000
      t.inputAt = ms
      room.tick(ms)
      owed -= STEP_SECONDS
      steps++
    }
    if (steps) return structuredClone(socket.frame(room, t))
  }
  const start = advance(STEP_SECONDS)!
  return {
    seed: room.seed,
    calendar: room.calendar,
    identity: t.identity,
    start,
    notes: t.notes,
    lost: () => room.trialLosses.has('visit'),
    input: (v: Input) => room.input(t, v, ms),
    advance,
  }
}
