import test from 'node:test'
import assert from 'node:assert/strict'
import { Soundscape } from '../src/sound.ts'
import { stormExposure } from '../src/storm.ts'

// Record scheduled Web Audio events, including the release of looping voices.
// Node has no AudioContext. We need only parameter targets and graph lifetime.
function instrument(t) {
  const sources = [],
    pans = []
  const param = () => ({
    value: 0,
    setTargetAtTime(v) {
      assert.ok(Number.isFinite(v))
      this.value = v
    },
    setValueAtTime(v) {
      this.value = v
    },
    linearRampToValueAtTime(v) {
      this.value = v
    },
    exponentialRampToValueAtTime(v) {
      this.value = v
    },
  })
  const node = (params = {}) => ({
    connect(output) {
      this.output = output
      return output
    },
    disconnect() {},
    ...params,
  })
  const source = () =>
    node({
      frequency: param(),
      playbackRate: param(),
      setPeriodicWave() {},
      start(time, _offset, duration) {
        this.began = time
        this.transient = !!duration
        sources.push(this)
      },
      stop(time) {
        this.ended = time
        this.stopped = true
      },
    })
  const original = globalThis.AudioContext
  globalThis.AudioContext = class {
    sampleRate = 8000
    currentTime = 1
    resume() {}
    createBuffer(_channels, length, rate) {
      const data = new Float32Array(length)
      return { duration: length / rate, getChannelData: () => data }
    }
    createStereoPanner() {
      const pan = param()
      pans.push(pan)
      return node({ pan })
    }
    createGain() {
      return node({ gain: param() })
    }
    createBiquadFilter() {
      return node({ frequency: param(), Q: param(), gain: param() })
    }
    createDynamicsCompressor() {
      return node({ threshold: param(), ratio: param() })
    }
    createWaveShaper() {
      return node()
    }
    createPeriodicWave() {}
    createOscillator = source
    createBufferSource = source
  }
  t.after(() => {
    if (original) globalThis.AudioContext = original
    else delete globalThis.AudioContext
  })
  const sound = new Soundscape()
  sound.start()
  sources.length = pans.length = 0
  return { sound, sources, pans }
}

test('a beacon schedules two short chirps through effects and respects pause and mute', (t) => {
  const { sound, sources } = instrument(t)
  sound.beacon()
  assert.equal(sources.length, 2)
  assert.equal(sources[0].ended, sources[1].began)
  for (const chirp of sources) {
    assert.ok(chirp.stopped)
    assert.ok(chirp.ended - chirp.began < 0.2)
    assert.equal(chirp.output.output, sound.bus)
  }
  sound.level(0)
  sound.beacon()
  assert.equal(sources.length, 2)
  sound.level(1)
  sound.pause()
  sources.length = 0
  sound.beacon()
  assert.equal(sources.length, 0)
})

test('an approaching wall builds in the bass and low mids before local wind, then releases its sources', (t) => {
  const { sound, sources } = instrument(t)
  const player = { free: true, yaw: 0, exposure: 1, sprint: 0, vx: 0, vz: 0, phase: 0, x: 0, z: 0 }
  const at = (front) => {
    const local = stormExposure({ front, width: 1320, height: 720 }, 0)
    sound.update(1 / 60, 1, player, 1, 0, 0, 0, local)
    return sources
      .filter((s) => s.loop && !s.stopped)
      .map((s) => ({ hz: s.output.frequency.value, gain: s.output.output.gain.value }))
  }
  assert.deepEqual(at(3000), [])
  const far = at(1400),
    near = at(400),
    inside = at(-40)
  assert.equal(near.length, far.length)
  const level = (layers, low, high) =>
    layers.filter((b) => b.hz >= low && b.hz < high).reduce((sum, b) => sum + b.gain, 0)
  for (const [low, high] of [
    [20, 90],
    [90, 400],
  ]) {
    assert.ok(level(far, low, high) > 0)
    assert.ok(level(near, low, high) > level(far, low, high) * 2)
  }
  assert.ok(level(inside, 1000, 4000) > level(near, 1000, 4000))
  assert.deepEqual(at(-2100), [])
})

test('concurrent thumpers keep their own beat and bearing even if their order changes', (t) => {
  const { sound, pans } = instrument(t)
  const player = { x: 0, z: 0, yaw: 0 }
  const a = {},
    b = {}
  const left = { x: -4, z: 0, beat: 0 },
    right = { x: 4, z: 0, beat: 0 }
  const fire = (...entries) => {
    sound.thump(new Map(entries), player)
    return pans.map((p) => p.value)
  }
  assert.deepEqual(fire([a, left], [b, right]), [-1, 1])
  assert.deepEqual(fire([b, right], [a, left]), [-1, 1])
  assert.deepEqual(fire([b, { ...right, beat: 1 }], [a, left]), [-1, 1, 1])
})

test('each charge ruptures independently and exits without restarting its neighbour', (t) => {
  const { sound, sources } = instrument(t)
  const listener = { position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0 } }
  const a = {},
    b = {}
  const mix = (left, right, reversed = false, engulfed = 0) => {
    const views = new Map()
    if (reversed) views.set(b, view(90, right))
    views.set(a, view(-90, left))
    if (!reversed) views.set(b, view(90, right))
    sound.quake(views, 0, engulfed, listener)
    age++
    return sources.filter((s) => s.transient).length
  }
  let age = 0
  const view = (x, lift) => ({
    x,
    y: 0,
    z: 128,
    dx: 0,
    dz: -1,
    r: 47,
    height: 0,
    age,
    lift,
    fade: 1,
    speed: 24,
    radial: false,
    impact: 0,
  })
  assert.equal(mix(0, 0), 0)
  const first = mix(0, 0.42, true)
  assert.ok(first > 0)
  assert.equal(mix(0, 0.5), first)
  assert.equal(mix(0.42, 0.6), 2 * first)
  const running = () => sources.filter((s) => !s.stopped && !s.transient).length
  const both = running()
  assert.ok(both > 0)
  assert.equal(mix(0.5, 0.7, true, 0.1), 2 * first)
  assert.equal(running(), both / 2)
  sound.quake(new Map(), 0, 0, listener)
  assert.equal(running(), 0)
})
test('the closest Hunter-Seeker warns nearby listeners and releases its sound on recall or mute', (t) => {
  const { sound, sources, pans } = instrument(t)
  const p = { x: 0, y: 0, z: 0, eye: 1.7, yaw: 0 }
  const d = { x: 20, y: 1.7, z: 0 }
  sound.seekers(p, undefined, [d])
  assert.equal(sources.length, 0)
  d.x = 6
  sound.seekers(p, undefined, [d])
  assert.equal(sources.length, 2)
  assert(pans[0].value > 0)
  const rotor = sources.find((q) => !q.loop)
  const distanceGain = rotor.output.output.gain.value
  d.x = -1
  sound.seekers(p, undefined, [
    { ...d, x: 5 },
    { ...d, strike: true },
  ])
  assert.equal(sources.length, 2)
  assert(pans[0].value < 0)
  assert(rotor.output.output.gain.value > distanceGain)
  assert(rotor.frequency.value > 300)
  sound.seekers(p)
  assert(sources.every((q) => q.stopped))
  sound.seekers(p, { dash: 0 })
  assert.equal(sources.length, 4)
  sound.level(0)
  sound.seekers(p, { dash: 0 })
  assert(sources.every((q) => q.stopped))
})
