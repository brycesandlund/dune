import { Soundtrack } from './music/player.ts'
import type { Situation } from './music/director.ts'
import { TerraceSound } from './trial/sound.ts'
import type { Trial } from './trial/duel.ts'
import { battleCry, columnCry, squadCenter, fieldSound } from './campaign/acoustics.ts'
import type { Journey } from './journey.ts'
import { relayImpact } from './strikes.ts'
import type { Person } from './people/patrol.ts'
import type { Flight } from './flight.ts'
import type { PublicSeeker, Seeker } from './seeker.ts'
import type { Flash } from './combat.ts'
import type { rigging } from './works/yards.ts'
import type { EngineSound } from './works/scene.ts'
import { Recordings } from './recordings.ts'
import { type Listener, wormSound, wormSource } from './wormSound.ts'
import type { Charge, WormView } from './worm.ts'
import type { Player } from './player.ts'
import { clamp, smooth } from './terrain.ts'

// Sample once per frame so wind audio and suspended dust crest together.
export function gustAt(time: number) {
  return (
    0.79 + 0.22 * Math.sin(time * 0.64) + 0.16 * Math.cos(time * 1.43) + 0.06 * Math.sin(time * 2.58)
  )
}

// Compacted sand rings most on a hard landing. Deep, loose sand transmits
// only a muted low thud. Neither effect implies a creature is present.
export function impact(worm: number, drum: number, landing: boolean) {
  return (0.012 * worm + 0.23 * drum) * (landing ? 1.42 : 1)
}

// Accumulate actual descent on loose sand. A crest crossing or a jump
// alone shouldn't set off a whole dune.
export class DuneSong {
  private descent = 0
  private cooldown = 0
  private remaining = 0
  update(dt: number, downhill: number) {
    this.cooldown = Math.max(0, this.cooldown - dt)
    this.remaining = Math.max(0, this.remaining - dt)
    this.descent =
      this.cooldown > 0 ? 0 : Math.max(0, this.descent + dt * (downhill > 0.85 ? downhill : -2))
    if (this.descent >= 2.4) {
      this.remaining = 5
      this.cooldown = 40
      this.descent = 0
    }
    return Math.sin((Math.PI * this.remaining) / 5) ** 2
  }
}

export function sandDescent(p: Player) {
  const speed = Math.hypot(p.vx, p.vz)
  if (p.free || p.airborne || speed < 0.5) return 0
  const g = p.ground
  if (g.rockAt(p.x, p.z) > 60) return 0
  const dx = (0.5 * p.vx) / speed,
    dz = (0.5 * p.vz) / speed
  const slope = g.sample(p.x - dx, p.z - dz) - g.sample(p.x + dx, p.z + dz)
  return slope > 0.31 ? slope * speed : 0
}

// Procedural air and impacts over location-specific field recordings.
export class Soundscape {
  stepLevel = 0.5
  private recordings = new Recordings()
  private ctx?: AudioContext
  private master!: GainNode
  private effects!: GainNode
  private bus!: GainNode
  private terraces?: TerraceSound
  shared?: () => import('./online/protocol.ts').SharedScore | null
  private soundtrack?: Soundtrack
  private musicLevel = 0
  private mourning = false

  musicVolume(v: number) {
    if (!v) this.pauseScore()
    this.musicLevel = v
    if (this.soundtrack) this.soundtrack.volume = v
  }
  get track() {
    return this.musicLevel ? (this.soundtrack?.label ?? '') : 'Music off'
  }
  score(state: Situation, duck = false) {
    this.mourning = false
    if (this.playing && this.volume) this.soundtrack?.update(state, duck, this.shared?.())
  }
  // Keep rotating elegies for as long as the player is waiting. Effects
  // are muted separately and a revival releases both streams.
  farewell(downed: boolean) {
    if (!this.mourning) return
    if (!downed) return this.pauseScore()
    this.soundtrack?.update({ scene: 'loss' }, false, this.shared?.())
  }
  pauseScore() {
    this.soundtrack?.pause(this.mourning)
    this.mourning = false
  }

  trial(m?: Trial) {
    const ctx = this.ctx
    if (!ctx) return
    if (m) {
      if (!this.terraces) {
        this.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.07)
        this.terraces = new TerraceSound(ctx, this.effects, this.buffer, this.recordings)
      }
      this.terraces.update(m, this.stepLevel, this.playing && this.volume > 0)
    } else if (this.terraces) {
      this.terraces.dispose()
      this.terraces = undefined
      this.bus.gain.setTargetAtTime(1, ctx.currentTime, 0.15)
    }
  }
  private buffer!: AudioBuffer
  private windBus!: GainNode
  private stepBus!: GainNode
  private winds: { amp: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode }[] = []
  private storm?: ReturnType<Soundscape['stormBank']>
  private impacts?: AudioBuffer
  private pulse!: GainNode
  private breath!: GainNode
  private rasp!: BiquadFilterNode
  private volume = 0.68
  private breathing = 0
  private harmonics: GainNode[] = []
  private low!: GainNode
  private bed!: GainNode
  private exertion = 0
  private distant = 16
  private playing = false
  private sand!: ReturnType<Soundscape['layer']>
  private cloth!: ReturnType<Soundscape['layer']>
  private resonance!: GainNode
  private wormMix!: GainNode
  private voices = new Map<Charge, ReturnType<Soundscape['wormVoice']>>()
  private warning?: ReturnType<Soundscape['layer']>[]
  private lastBeat = new WeakMap<Charge, number>()
  private song = new DuneSong()
  private traveller?: Player

  start() {
    if (!this.ctx) this.build()
    void this.ctx!.resume()
    this.playing = true
    if (this.volume) this.soundtrack?.resume()
    this.level(this.volume)
  }
  pause(downed = false) {
    if (!this.ctx) return
    this.playing = false
    if (downed && this.musicLevel && this.volume) this.mourning = true
    else this.pauseScore()
    this.level(this.volume)
    this.farewell(downed)
  }
  level(v: number) {
    this.volume = v
    if ((!this.playing && !this.mourning) || !v) this.pauseScore()
    if (!this.ctx) return
    this.effects.gain.setTargetAtTime(this.playing ? 1 : 0, this.ctx.currentTime, 0.13)
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.13)
  }
  private build() {
    const ctx = (this.ctx = new AudioContext())
    this.recordings.prepareShots(ctx)
    this.bus = ctx.createGain()
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.effects = ctx.createGain()
    this.effects.gain.value = 0
    this.bus.connect(this.effects).connect(this.master)
    if (typeof Audio !== 'undefined' && typeof ctx.createMediaElementSource === 'function') {
      this.soundtrack = new Soundtrack(ctx, this.master)
      this.soundtrack.volume = this.musicLevel
    }
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -13
    limiter.ratio.value = 6
    // A breach can align the bass partials with a landing faster than
    // the compressor attacks. Round just those peaks before the output.
    const ceiling = ctx.createWaveShaper()
    const curve = new Float32Array(4097)
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1) - 0.5) * 4
      const excess = Math.max(0, Math.abs(x) - 0.6)
      curve[i] = Math.sign(x) * (Math.min(0.6, Math.abs(x)) + 0.35 * Math.tanh(excess / 0.35))
    }
    ceiling.curve = curve
    const trim = ctx.createGain()
    trim.gain.value = 0.5
    this.master.connect(limiter).connect(trim).connect(ceiling).connect(ctx.destination)
    this.buffer = ctx.createBuffer(1, ctx.sampleRate * 9, ctx.sampleRate)
    const data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.windBus = ctx.createGain()
    this.windBus.connect(this.bus)
    this.wormMix = ctx.createGain()
    this.wormMix.connect(this.bus)
    this.stepBus = ctx.createGain()
    this.stepBus.connect(this.bus)
    for (const [freq, q] of [
      [115, 0.72],
      [285, 1.2],
      [670, 3.8],
      [3050, 0.55],
    ]) {
      this.winds.push(this.layer(freq, q, this.windBus))
    }
    this.sand = this.layer(5450, 0.92, this.windBus)
    this.cloth = this.layer(1120, 0.86, this.stepBus)
    this.resonance = ctx.createGain()
    this.resonance.gain.value = 0
    this.resonance.connect(this.bus)
    for (const [frequency, gain] of [
      [91, 1],
      [91.65, 0.42],
      [182, 0.23],
      [273, 0.085],
    ]) {
      const tone = ctx.createOscillator(),
        level = ctx.createGain()
      tone.frequency.value = frequency
      level.gain.value = gain
      tone.connect(level).connect(this.resonance)
      tone.start()
    }
    this.pulse = ctx.createGain()
    this.pulse.gain.value = 0
    const heart = ctx.createOscillator()
    heart.frequency.value = 72
    heart.connect(this.pulse).connect(this.bus)
    heart.start()
    const mask = this.layer(790, 1.15)
    this.breath = mask.amp
    this.rasp = mask.filter
    this.low = this.layer(57, 1).amp
    this.bed = ctx.createGain()
    this.bed.gain.value = 0
    this.low.disconnect()
    this.low.connect(this.bed).connect(this.bus)
    // Quiet beating partials behind the wind. Stereo detuning makes the
    // drone seem to drift past rather than sit at the centre of the head.
    for (const [pitch, pan] of [
      [55, -0.04],
      [82.41, -0.44],
      [82.68, 0.44],
      [110.16, 0.3],
      [164.81, -0.58],
      [220.32, 0.63],
    ]) {
      const oscillator = ctx.createOscillator(),
        level = ctx.createGain(),
        spread = ctx.createStereoPanner()
      oscillator.frequency.value = pitch
      level.gain.value = 0
      spread.pan.value = pan
      oscillator.connect(level).connect(spread).connect(this.windBus)
      oscillator.start()
      this.harmonics.push(level)
    }
  }
  private layer(freq: number, q: number, output: AudioNode = this.bus, buffer = this.buffer) {
    const c = this.ctx!
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter()
    const amp = c.createGain(),
      pan = c.createStereoPanner()
    amp.gain.value = 0
    source.buffer = buffer
    source.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = q
    source.connect(filter).connect(amp).connect(pan).connect(output)
    source.start(0, Math.random() * (buffer.duration - 1))
    return { amp, filter, pan, source }
  }
  // Short, uneven clusters of impacts. Generate them on the sample
  // clock once, so individual grains remain distinct at low frame rates.
  private grainBed() {
    if (this.impacts) return this.impacts
    const ctx = this.ctx!
    const rate = ctx.sampleRate
    const buffer = ctx.createBuffer(1, rate * 5, rate)
    const data = buffer.getChannelData(0)
    const noise = this.buffer.getChannelData(0)
    for (
      let start = 0;
      start < data.length;
      start += Math.floor(rate * (0.007 + Math.random() * 0.025))
    ) {
      const force = 0.25 + 0.75 * Math.random()
      for (let j = 0; j < 6; j++) {
        const at = start + Math.floor(j * rate * (0.004 + Math.random() * 0.01))
        const length = Math.floor(rate * (0.009 + 0.026 * Math.random()))
        const hz = 840 + Math.random() * 1940
        const level = 0.55 * force * (1 - 0.11 * j)
        for (let i = 0; i < length; i++) {
          const k = (at + i) % data.length
          const tick = Math.sin((2 * Math.PI * hz * i) / rate)
          data[k] += level * (1 - i / length) ** 4 * (noise[k] + 0.15 * tick)
        }
      }
    }
    this.impacts = buffer
    return buffer
  }

  // The far wall is a broad, rolling source. Uncorrelated layers carry its
  // weight up into the low mids on speakers that roll off below 100 Hz.
  private stormBank() {
    const bands = [
      // Hz, Q, playback rate, stereo spread, level
      [32, 1.25, 0.42, 0, 5.2],
      [43, 6.1, 0.36, -0.08, 8.4],
      [83, 5.3, 0.48, 0.12, 5.1],
      [127, 4.6, 0.67, -0.21, 3.6],
      [55, 1.48, 0.52, -0.15, 3.6],
      [93, 1.26, 0.69, 0.23, 2.8],
      [158, 1.38, 0.81, -0.37, 1.95],
      [242, 1.1, 0.59, 0.46, 1.04],
      [405, 1.6, 0.77, -0.29, 0.56],
      [765, 1.42, 0.86, 0.35, 0.22],
    ].map(([hz, q, rate, spread, level]) => {
      const layer = this.layer(hz, q, this.windBus)
      layer.source.playbackRate.value = rate
      return { ...layer, hz, spread, level, resonant: q > 4 }
    })
    const grit = this.layer(1920, 0.84, this.windBus, this.grainBed())
    // Two independent sections of a wide weather front. The lowest
    // frequencies stay near centre while the edges drift past either ear.
    const left = this.recordings.loop(this.ctx!, 'front', this.bus)
    const right = this.recordings.loop(this.ctx!, 'front', this.bus)
    return { bands, grit, left, right }
  }

  private stormRoar(t: number, yaw: number, rumble: number, wind: number) {
    // Release the looping sources between storms, including diagnostic jumps.
    if (!rumble && !wind) {
      if (this.storm) {
        for (const layer of [...this.storm.bands, this.storm.grit]) {
          layer.amp.gain.setTargetAtTime(0, t, 0.09)
          layer.source.stop(t + 0.65)
        }
        this.storm.left.stop()
        this.storm.right.stop()
        this.storm = undefined
      }
      return
    }
    const { bands, grit, left, right } = (this.storm ??= this.stormBank())
    // Slow surges in the wall, faster pressure drops and sand strikes as
    // it passes. Their clocks overlap without a common rhythmic downbeat.
    const roll = Math.sin(0.71 * t + 1.23 * Math.cos(0.41 * t))
    const gust = clamp(
      0.43 +
        0.31 * Math.sin(2.23 * t + 3 * Math.sin(0.62 * t)) +
        0.2 * Math.cos(4.17 * t) +
        0.15 * Math.sin(7.61 * t),
    )
    const buffet = gust * gust
    const pressure = rumble * (0.87 + 0.13 * roll) + wind * (0.22 + 0.42 * buffet)
    // A slower rolling resonance moves through the bottom octaves
    // before the wind arrives. Drift the peaks together, keeping a
    // broad, uneven pitch contour without a repeated musical note.
    const swell = clamp(0.43 + 0.35 * roll + 0.27 * Math.sin(1.43 * t + 2.2 * roll))
    const surge = 0.46 + 1.25 * swell * swell
    const sweep = 0.5 * Math.sin(1.61 * t) + 0.27 * Math.cos(0.95 * t)
    const bearing = -Math.sin(yaw)
    const thunder = Math.pow(rumble, 0.76) * (1.3 + 0.27 * roll) + 0.27 * wind
    const depth = 143 + 185 * rumble + 126 * wind
    left.set(thunder, 0.91 + 0.042 * roll, depth, -0.32 + 0.22 * bearing)
    right.set(thunder * (0.69 + 0.13 * sweep), 1.13 - 0.085 * swell, depth, 0.39 + 0.22 * bearing)
    for (const { hz, level, spread, resonant, amp, filter, pan } of bands) {
      // The nearer the front, the more upper harmonics cut through.
      const highs = clamp((hz - 55) / 325)
      const lift = 1 - highs * (1 - clamp(0.13 + rumble * 0.78 + wind * 0.51))
      const curl = Math.sin(t * (0.43 + hz * 0.003) + spread * 8 + 0.93 * roll)
      const pulse = 1 + 0.17 * curl + wind * highs * 0.42 * buffet
      const body = resonant ? surge * (1 - 0.25 * wind) : 1
      const drift = resonant ? 0.055 * curl + 0.09 - 0.19 * swell : 0.12 * curl + 0.13 * buffet * wind
      amp.gain.setTargetAtTime(
        (hz < 150 ? 0.66 : 0.86) * level * pressure * lift * pulse * body,
        t,
        0.16 - 0.09 * wind,
      )
      filter.frequency.setTargetAtTime(hz * (1 + drift), t, 0.14)
      pan.pan.setTargetAtTime(
        spread + (0.09 + 0.31 * highs) * bearing * (1 - wind) + wind * 0.27 * sweep,
        t,
        0.12,
      )
    }
    const spray = wind * (0.12 + 0.63 * buffet)
    grit.amp.gain.setTargetAtTime(spray, t, 0.025)
    grit.source.playbackRate.setTargetAtTime(0.83 + 0.38 * gust, t, 0.1)
    grit.filter.frequency.setTargetAtTime(1550 + 1600 * gust, t, 0.1)
    grit.pan.pan.setTargetAtTime(sweep, t, 0.06)
  }

  // A quick initial fracture, then a lower pressure front and stereo
  // reflections. Schedule on the audio clock so low FPS cannot smear the hit.
  private rupture(view: WormView, slam: boolean, output: GainNode) {
    const ctx = this.ctx!
    const weight = Math.sqrt(Math.min(view.r, 75) / 75)
    const pitch = (1.28 - 0.4 * weight) * (slam ? 0.88 : 1.03)
    const impact = view.fade * (slam ? 1 : 0.79) * (0.55 + 0.45 * weight)
    if (impact <= 0) return
    for (const [delay, gain, bearing] of [
      [0, 1, 0],
      [0.31 + 0.21 * weight, 0.38, -0.48],
      [0.52 + 0.32 * weight, 0.29, 0.43],
    ]) {
      const t = ctx.currentTime + delay
      const env = ctx.createGain()
      const pan = ctx.createStereoPanner()
      pan.pan.value = bearing
      env.connect(pan).connect(output)
      const duration = 1.31 + 2.28 * weight
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(impact * gain, t + (delay ? 0.165 : slam ? 0.047 : 0.031))
      env.gain.exponentialRampToValueAtTime(impact * gain * 0.36, t + duration * 0.24)
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      for (const [hz, level] of [
        [36, 1.04],
        [61, 0.66],
        [98, 0.32],
      ]) {
        const osc = ctx.createOscillator()
        const amp = ctx.createGain()
        amp.gain.value = level
        osc.frequency.setValueAtTime(hz * pitch * (delay ? 1.14 : 1.54), t)
        osc.frequency.exponentialRampToValueAtTime(hz * pitch, t + 0.26)
        osc.frequency.exponentialRampToValueAtTime(hz * pitch * 0.82, t + duration)
        osc.connect(amp).connect(env)
        osc.start(t)
        osc.stop(t + duration)
      }
      const debris = ctx.createBufferSource()
      debris.buffer = this.buffer
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(delay ? 419 : slam ? 1310 : 930, t)
      filter.frequency.exponentialRampToValueAtTime(115, t + 0.52)
      const grit = ctx.createGain()
      grit.gain.value = slam ? 1.24 : 1.08
      debris.connect(filter).connect(grit).connect(env)
      debris.start(t, Math.random() * 6, duration)
    }
  }

  // A charge owns its pressure pulses, direction and one-shot history.
  // The map can be sorted for rendering without changing audible sources.
  quake(views: ReadonlyMap<Charge, WormView>, pressure: number, engulfed: number, listener: Listener) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const listening = this.playing && this.volume > 0
    const warning = listening && !engulfed ? smooth(clamp((pressure - 0.55) / 0.45)) : 0
    const active = listening && (views.size > 0 || warning > 0)
    if (!active && !this.voices.size && !this.warning) return
    const inside = engulfed > 0 ? views.keys().next().value : undefined
    for (const [charge, voice] of this.voices) {
      if (!listening || !views.has(charge) || (inside && inside !== charge)) {
        voice.stop()
        this.voices.delete(charge)
      }
    }
    // Before a head has a location only the bed conducts the warning.
    if (warning > 0) {
      this.warning ??= [this.layer(38, 0.86), this.layer(83, 6.7)]
      this.warning[0].amp.gain.setTargetAtTime(0.38 * warning, t, 0.1)
      this.warning[1].amp.gain.setTargetAtTime(0.152 * warning, t, 0.034)
    } else if (this.warning) {
      for (const { amp, source } of this.warning) {
        amp.gain.setTargetAtTime(0, t, 0.08)
        source.stop(t + 0.6)
      }
      this.warning = undefined
    }
    let steps = 1,
      wind = 1,
      power = 0
    if (listening)
      for (const [charge, view] of views) {
        if (inside && charge !== inside) continue
        let voice = this.voices.get(charge)
        if (!voice) {
          voice = this.wormVoice()
          this.voices.set(charge, voice)
        }
        const { stepGain, windGain, weight } = voice.play(view, listener, engulfed)
        steps = Math.min(steps, stepGain)
        wind = Math.min(wind, windGain)
        power += weight * weight
      }
    // Two nearby breaches share the headroom. A distant sign contributes
    // little, so it cannot cut a loud foreground pass in half.
    const room = 1.54 * (1 - 0.12 * (this.soundtrack?.atStrike ?? 0))
    this.wormMix.gain.setTargetAtTime(room / Math.sqrt(1 + 1.6 * Math.max(0, power - 1)), t, 0.045)
    this.stepBus.gain.setTargetAtTime(steps, t, active ? 0.06 : 0.25)
    this.windBus.gain.setTargetAtTime(wind, t, active ? 0.16 : 0.55)
  }

  private wormVoice() {
    const ctx = this.ctx!
    const tremors: ReturnType<Soundscape['layer']>[] = []
    const rumble: { osc: OscillatorNode; amp: GainNode }[] = []
    // Move the entire mix together, including the tails of sounds
    // already playing when the listener turns or the head passes by.
    const wormBus = ctx.createGain()
    wormBus.gain.value = 0
    const wormPan = ctx.createStereoPanner()
    const wormFilter = ctx.createBiquadFilter()
    wormFilter.type = 'lowpass'
    wormFilter.Q.value = -3
    // Bring the existing grit and upper harmonics through on small
    // speakers without driving the sub-bass harder into the limiter.
    const wormPresence = ctx.createBiquadFilter()
    wormPresence.type = 'highshelf'
    wormPresence.frequency.value = 180
    wormBus.connect(wormPresence).connect(wormFilter).connect(wormPan).connect(this.wormMix)
    for (const [hz, q] of [
      [64, 0.85],
      [148, 1.3],
      [480, 1.7],
      [1900, 0.52],
      [38, 0.86], // rolling subsoil
      [235, 1.72], // fracturing crust
      [3280, 0.74], // sand falling back into the throat
      [83, 6.7], // long resonances in the bed
      [110, 1.1], // reflected impacts
      [142, 0.84], // rolling shoulders
      [162, 0.92],
    ])
      tremors.push(this.layer(hz, q, wormBus))
    const shear = this.recordings.loop(ctx, 'shear', wormBus)
    const thunder = this.recordings.loop(ctx, 'front', wormBus)
    const grinding = this.layer(275, 1.45, wormBus)
    const grains = this.layer(1500, 0.85, wormBus, this.grainBed())
    // A falling, rough-edged call rides above the sub-bass. Its upper
    // partials keep the breach audible on small speakers.
    const bellow = ctx.createOscillator()
    const partials = new Float32Array([
      0, 0.32, 0.55, 0.56, 0.31, 0.42, 0.17, 0.06, 0.25, 0.07, 0.04, 0.02,
    ])
    bellow.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length), partials))
    const throat = ctx.createBiquadFilter()
    throat.type = 'lowpass'
    throat.Q.value = 3.5
    const callGain = ctx.createGain()
    callGain.gain.value = 0
    bellow.connect(throat).connect(callGain).connect(wormBus)
    bellow.start()
    for (const hz of [31, 32, 62, 93, 124, 186, 43, 86]) {
      const osc = ctx.createOscillator(),
        amp = ctx.createGain()
      osc.frequency.value = hz
      amp.gain.value = 0
      osc.connect(amp).connect(wormBus)
      osc.start()
      rumble.push({ osc, amp })
    }

    let prev: WormView | undefined
    const play = (view: WormView, listener: Listener, engulfed: number) => {
      const t = ctx.currentTime
      const source = wormSource(view, listener, engulfed)
      const doppler = source.doppler
      wormPan.pan.setTargetAtTime(source.pan, t, 0.025)
      wormFilter.frequency.setTargetAtTime(source.cutoff, t, 0.04)
      if (prev && view.age > prev.age) {
        if (prev.lift < 0.33 && view.lift >= 0.33) this.rupture(view, false, wormBus)
        if (prev.impact < 0.72 && view.impact >= 0.72) this.rupture(view, true, wormBus)
      }
      prev = view
      const {
        volume,
        grind,
        scrape,
        gravel,
        rattle,
        grainRate,
        windGain,
        breachGain,
        presenceDb,
        stepGain,
        spread,
        thump,
        undertone,
        pitch,
        sub,
        bass,
        noise,
        voice,
        call,
        treble,
        crack,
        pulse,
        lift,
        moan,
      } = wormSound(view, 0, engulfed, t, source.distance)
      // The moving wedge of sand is audible before the first breach.
      // Keep angular falloff and Doppler tied to this particular head.
      const load = clamp(view.r / 170)
      // Two different paths. The deeper roll builds through the ground
      // ahead of the breach, while the airborne gravel follows the moving
      // head. Preserve the silence over a submerged, vertical strike.
      const swell = 1 / (1 + (source.distance / (465 + 4 * view.r)) ** 2)
      const foundation = view.radial ? 0.24 * lift : (0.81 + 2.67 * swell) * (1 - 0.47 * lift)
      thunder.set(
        foundation * volume * (1.48 + 0.64 * load),
        0.71 - 0.16 * load + 0.045 * moan,
        112 + 83 * swell + 18 * pulse,
        -0.26 * spread,
      )
      shear.set(
        (1.79 + 1.18 * load + (view.radial ? 0 : 2.05 * swell) - 0.68 * lift) * volume * 0.8,
        (0.87 - 0.26 * load + 0.046 * pulse) * doppler,
        226 + treble * (223 * lift + 362 * spread),
        0.27 * spread,
      )
      wormBus.gain.setTargetAtTime(source.gain * (1 + 0.75 * (breachGain - 1)), t, 0.033)
      wormPresence.gain.setTargetAtTime(presenceDb * 0.82, t, 0.045)
      bellow.frequency.setTargetAtTime(call * doppler, t, 0.03)
      throat.frequency.setTargetAtTime((170 + 140 * crack + 86 * lift + 40 * pulse) * pitch, t, 0.04)
      callGain.gain.setTargetAtTime(0.85 * voice, t, 0.061)
      grinding.amp.gain.setTargetAtTime(grind, t, 0.069)
      grinding.filter.frequency.setTargetAtTime((142 + 92 * scrape + 24 * pulse) * doppler, t, 0.093)
      // The same impacts become a much deeper crunch under a moving jaw.
      const rate = grainRate * doppler
      grains.source.playbackRate.setTargetAtTime(rate, t, 0.05)
      grains.filter.frequency.setTargetAtTime(1580 * rate, t, 0.05)
      grains.amp.gain.setTargetAtTime(0.68 * rattle + 0.84 * gravel, t, 0.019)
      const frequencies = [
        65,
        148,
        (415 + 166 * pulse) * doppler,
        1870 * doppler,
        39,
        225 + 95 * pulse,
        3280 * doppler,
        91 - 26 * moan,
        117,
        137 + 56 * pulse,
        151 + 48 * moan,
      ]
      const width = (0.1 + 0.81 * spread) * treble
      tremors.forEach(({ amp, pan, filter }, i) => {
        amp.gain.setTargetAtTime(noise[i], t, i === 4 ? 0.1 : 0.034)
        // Only the last two layers belong to the separate shoulders.
        if (i >= 9) pan.pan.setTargetAtTime(i === 9 ? -width : width, t, 0.08)
        filter.frequency.setTargetAtTime(frequencies[i] * pitch, t, 0.059)
      })
      const tones = [
        sub,
        sub + 0.76,
        sub * 2.01,
        thump * 3.03,
        sub * 4.02,
        thump * 6.03,
        undertone,
        undertone * 2.015,
      ]
      rumble.forEach(({ osc, amp }, i) => {
        osc.frequency.setTargetAtTime(tones[i], t, i < 2 ? 0.052 : 0.016)
        amp.gain.setTargetAtTime(bass[i], t, i < 2 ? 0.036 : 0.012)
      })

      const weight = clamp(source.gain * breachGain * view.fade * 2.5)
      return { windGain, stepGain, weight }
    }
    const stop = () => {
      const t = ctx.currentTime
      wormBus.gain.setTargetAtTime(0, t, 0.033)
      for (const { source } of [...tremors, grinding, grains]) source.stop(t + 0.28)
      for (const { osc } of rumble) osc.stop(t + 0.28)
      shear.stop()
      thunder.stop()
      bellow.stop(t + 0.28)
    }
    return { play, stop }
  }

  // The engine block transmits through the crawler. The rotors live
  // above the listener, with their own bearing, beat and approach.
  private footfalls = new WeakMap<Person, { beat: number; landed: boolean }>()
  private chatter?: ReturnType<Recordings['loop']>
  private nextCry = 0
  private squadActiveUntil = 0
  private sampleSquadAt = 0
  private shout(cry: ReturnType<typeof battleCry>) {
    if (!cry || !this.ctx || !this.playing || !this.volume || this.ctx.currentTime < this.nextCry) return
    this.nextCry = this.ctx.currentTime + 8
    void this.recordings.charge(this.ctx, this.bus, cry.gain, cry.pan)
  }
  settlement(people: Iterable<Person>, listener: Listener, indoor: number, night: number) {
    if (!this.ctx) return
    const { position: p, rotation: r } = listener
    const checkCharge = this.ctx.currentTime >= this.sampleSquadAt
    if (checkCharge) this.sampleSquadAt = this.ctx.currentTime + 0.12
    let squad: Person[] | undefined
    // Wide, diffuse voices between occupied stalls. The centre shifts to
    // the busy side of the market as the listener walks down the avenue.
    let total = 0,
      pan = 0
    if (this.playing && this.volume)
      for (const person of people) {
        if (person.hp <= 0) continue
        const dx = person.x - p.x,
          dz = person.z - p.z
        const distance = Math.hypot(dx, dz, (person.y + 1.5 - p.y) * 2)
        if (checkCharge && distance < 165 && person.charging) (squad ??= []).push(person)
        const beat = Math.floor(person.stride)
        const { landed } = person.footing
        let previous = this.footfalls.get(person)
        if (!previous) {
          previous = { beat, landed }
          this.footfalls.set(person, previous)
        }
        const struck = landed && !previous.landed
        const moved = beat !== previous.beat
        previous.beat = beat
        previous.landed = landed
        if ((moved || struck) && distance < 17 && this.stepLevel) {
          const role = person.post.role
          const hard = indoor > 0.5 || role === 'artisan' || role === 'marshal'
          const pan = (dx * Math.cos(r.y) - dz * Math.sin(r.y)) / Math.max(1.5, distance)
          const decay = (1 - smooth(clamp(distance / 17))) / (1 + distance * 0.32)
          const power = (person.local ? 0.31 : 0.56) + person.running * 0.24
          if (struck) this.tumble(person.footing.side, pan * 0.91, decay * 0.85)
          else
            this.shoe(
              this.ctx,
              pan * 0.91,
              this.stepLevel * power * decay,
              hard,
              person.local && !hard && person.running < 0.25,
            )
        }
        if (!person.local || distance > 77) continue
        const contribution = smooth(clamp((77 - distance) / 68))
        pan += (contribution * (dx * Math.cos(r.y) - dz * Math.sin(r.y))) / Math.max(7, distance)
        total += contribution
      }
    if (squad && squad.length >= 3) {
      const center = squadCenter(squad)
      if (center) {
        if (this.ctx.currentTime >= this.squadActiveUntil) this.shout(battleCry(center, listener, 165))
        this.squadActiveUntil = this.ctx.currentTime + 2
      }
    }
    const activity = smooth(clamp((total - 1.86) / 4))
    if (!activity) {
      this.chatter?.stop()
      this.chatter = undefined
      return
    }
    this.chatter ??= this.recordings.loop(this.ctx, 'court', this.bus)
    this.chatter.set(
      activity * (0.182 - 0.05 * indoor) * (1 - 0.5 * night * (1 - indoor)),
      0.949 - 0.056 * indoor,
      430 + 716 * activity - 180 * indoor,
      (pan * 0.75) / total,
    )
  }
  private strain?: ReturnType<Recordings['loop']>
  rigging(cables: ReturnType<typeof rigging>[], listener: Listener, wind: number, gust: number) {
    if (!this.ctx) return
    const { position: p, rotation: r } = listener
    let near,
      d = 146
    if (this.playing && this.volume && wind > 0)
      for (const cable of cables) {
        const distance = Math.hypot(cable.x - p.x, cable.z - p.z, cable.y - p.y)
        if (distance < d) {
          near = cable
          d = distance
        }
      }
    if (!near) {
      this.strain?.stop()
      this.strain = undefined
      return
    }
    const pan = ((near.x - p.x) * Math.cos(r.y) - (near.z - p.z) * Math.sin(r.y)) / Math.max(d, 16)
    const place = smooth(clamp((146 - d) / 105))
    const load = clamp(wind * gust, 0, 1.6)
    this.strain ??= this.recordings.loop(this.ctx, 'rigging', this.windBus)
    this.strain.set(
      0.255 * place * (0.26 + 0.74 * load) * clamp(wind * 3),
      near.pitch * (0.91 + 0.115 * load),
      425 + 1660 * place,
      0.83 * pan,
    )
  }
  private industrial = new Map<EngineSound, ReturnType<Soundscape['machine']>>()
  engines(sources: EngineSound[], listener: Listener) {
    if (!this.ctx) return
    const { position: p, rotation: r } = listener
    const locate = (x: number, y: number, z: number, size: number) => {
      const dx = x - p.x,
        dz = z - p.z
      const d = Math.hypot(dx, dz, y - p.y)
      const pan = (dx * Math.cos(r.y) - dz * Math.sin(r.y)) / Math.max(d, size)
      const gain = smooth(clamp((660 - d) / 340)) / (1 + (d / size) ** 1.69)
      return { pan, gain }
    }
    const hold = new Set<EngineSound>()
    if (this.playing && this.volume)
      for (const m of sources) {
        // A 120-m track is an extended source. Stand beside the cutter
        // and it should still sound close, even with the centre sixty metres back.
        const dx = p.x - m.x,
          dz = p.z - m.z
        const nearest = clamp(dx * m.site.cos + dz * m.site.sin, -44, 44)
        const load = locate(m.x + nearest * m.site.cos, m.y, m.z + nearest * m.site.sin, 52)
        const lift = locate(m.carrierX, m.carrierY, m.carrierZ, 101)
        if (m.stopped) load.gain = 0
        if (m.grounded) lift.gain = 0
        if (load.gain + lift.gain < 0.001) continue
        hold.add(m)
        let group = this.industrial.get(m)
        if (!group) {
          group = this.machine()
          this.industrial.set(m, group)
        }
        group.run(m.cut, load.gain, load.pan, lift.gain, lift.pan)
      }
    for (const [m, group] of this.industrial)
      if (!hold.has(m)) {
        group.release()
        this.industrial.delete(m)
      }
  }
  private machine() {
    const ctx = this.ctx!
    const tracks = this.recordings.loop(ctx, 'crawler', this.bus)
    const clatter = this.layer(926, 1.3, this.bus, this.grainBed())
    const fan = this.layer(96, 1.09)
    const rotor = this.layer(287, 0.72)
    const tones = [34.3, 68.8, 122.4, 137.55].map((hz) => {
      const o = ctx.createOscillator(),
        tone = ctx.createGain(),
        pan = ctx.createStereoPanner()
      o.frequency.value = hz
      tone.gain.value = 0
      o.connect(tone).connect(pan).connect(this.bus)
      o.start()
      return { o, tone, pan, hz }
    })
    const run = (cut: number, gain: number, pan: number, air: number, bearing: number) => {
      const t = ctx.currentTime
      const power = 0.5 + cut * 0.5
      const pulse = 0.85 + 0.13 * Math.sin(18.3 * t) + 0.09 * Math.cos(29.2 * t + Math.sin(2.2 * t))
      tracks.set(0.93 * gain * power, 0.83 + 0.2 * cut, 253 + 2850 * gain, pan)
      clatter.amp.gain.setTargetAtTime(gain * cut * (0.172 + 0.085 * Math.sin(t * 11.8)), t, 0.031)
      clatter.pan.pan.setTargetAtTime(pan, t, 0.07)
      for (const [band, scale] of [
        [fan, 1.79],
        [rotor, 0.44],
      ] as const) {
        band.amp.gain.setTargetAtTime(scale * air * pulse, t, 0.017)
        band.pan.pan.setTargetAtTime(bearing, t, 0.08)
      }
      for (const [i, b] of tones.entries()) {
        b.tone.gain.setTargetAtTime([0.058, 0.037, 0.013, 0.009][i] * air * pulse, t, 0.039)
        b.o.frequency.setTargetAtTime(
          b.hz * (1 + 0.015 * Math.sin(t * 0.46 + i * 1.3) + 0.043 * air),
          t,
          0.17,
        )
        b.pan.pan.setTargetAtTime(bearing, t, 0.08)
      }
    }
    const release = () => {
      const t = ctx.currentTime
      tracks.stop()
      for (const band of [clatter, fan, rotor]) {
        band.amp.gain.setTargetAtTime(0, t, 0.036)
        band.source.stop(t + 0.33)
      }
      for (const b of tones) {
        b.tone.gain.setTargetAtTime(0, t, 0.036)
        b.o.stop(t + 0.33)
      }
    }
    return { release, run }
  }

  thump(targets: ReadonlyMap<Charge, { x: number; z: number; beat: number }>, player: Player) {
    if (!this.ctx || !this.playing || !this.volume || !targets.size) return
    // Identical pistons firing on the same frame add coherently. Limit their
    // shared peak without changing the relative bearings or distances.
    let sum = 0
    const strikes = []
    for (const [charge, target] of targets) {
      if (this.lastBeat.get(charge) === target.beat) continue
      this.lastBeat.set(charge, target.beat)
      const x = target.x - player.x,
        z = target.z - player.z
      const distance = Math.hypot(x, z)
      if (distance > 200) continue
      const gain = 1 / (1 + distance * 0.083)
      const bearing = (x * Math.cos(player.yaw) - z * Math.sin(player.yaw)) / Math.max(2, distance)
      strikes.push({ gain, bearing })
      sum += gain
    }
    for (const { gain, bearing } of strikes) this.piston(bearing, (0.56 * gain) / Math.max(1, sum))
  }

  private rotorPair?: [ReturnType<Soundscape['wingBank']>, ReturnType<Soundscape['wingBank']>]
  private wingBank() {
    const c = this.ctx!
    const output = c.createGain(),
      pan = c.createStereoPanner()
    output.gain.value = 0
    output.connect(pan).connect(this.bus)
    const motor = c.createOscillator(),
      gear = c.createOscillator()
    const level = c.createGain(),
      pulse = c.createGain()
    level.gain.value = 0.034
    pulse.gain.value = 0.019
    motor.connect(level).connect(output)
    gear.connect(pulse).connect(output)
    motor.start()
    gear.start()
    // The downstroke from each pair of spars hits a little before
    // the wash. Run the beat on the audio clock, even at a low FPS.
    const banks = [
      [92, 1.19, 0.62],
      [525, 0.64, 0.238],
      [1730, 1.4, 0.058],
    ].map(([hz, q, depth], i) => {
      const bed = this.layer(hz, q, output)
      const lfo = c.createOscillator(),
        gain = c.createGain()
      lfo.type = i === 0 ? 'triangle' : 'sine'
      gain.gain.value = depth
      bed.amp.gain.value = depth * 1.12
      lfo.connect(gain).connect(bed.amp.gain)
      lfo.start()
      return { lfo, bed, hz }
    })
    return (power: number, location: number, rpm: number) => {
      const t = c.currentTime
      output.gain.setTargetAtTime(power, t, 0.126)
      pan.pan.setTargetAtTime(location, t, 0.071)
      motor.frequency.setTargetAtTime(49.7 * rpm, t, 0.19)
      gear.frequency.setTargetAtTime(147.3 * rpm, t, 0.24)
      for (const [i, l] of banks.entries()) {
        l.lfo.frequency.setTargetAtTime((i === 1 ? 16.803 : 8.402) * rpm, t, 0.083)
        l.bed.filter.frequency.setTargetAtTime(l.hz * (0.53 + 0.72 * rpm), t, 0.21)
      }
    }
  }
  wings(flight: Flight, listener: Listener, fleet: Flight[] = [flight]) {
    if (!this.ctx || !this.playing || !this.volume) return
    const s = fleet[0].sentry,
      { position, rotation } = listener
    const dx = s.x - position.x,
      dz = s.z - position.z
    const d = Math.max(6, Math.hypot(dx, dz, s.y - position.y))
    let nearest: Flight | undefined,
      range = 470
    if (!flight.active)
      for (const f of fleet) {
        if (!f.ship.piloted || !f.blades) continue
        const dist = Math.hypot(f.ship.x - position.x, f.ship.y - position.y, f.ship.z - position.z)
        if (dist < range) {
          nearest = f
          range = dist
        }
      }
    if (!this.rotorPair && !flight.active && !nearest && (!s.live || d > 470)) return
    const [local, other] = (this.rotorPair ??= [this.wingBank(), this.wingBank()])
    const heading = (dx * Math.cos(rotation.y) - dz * Math.sin(rotation.y)) / d
    const close = -(dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / d
    const power = flight.active
      ? flight.blades * (0.44 + 0.218 * flight.power + 0.064 * Math.abs(flight.climb / 20))
      : 0
    if (nearest) {
      const x = nearest.ship.x - position.x,
        z = nearest.ship.z - position.z
      const pan = (x * Math.cos(rotation.y) - z * Math.sin(rotation.y)) / Math.max(5, range)
      const gain =
        (nearest.blades * (0.45 + 0.32 * nearest.power) * smooth(clamp(1 - range / 470))) /
        (1 + (range / 83) ** 1.74)
      local(gain, pan, 0.74 + 0.26 * nearest.blades + 0.24 * nearest.power)
    } else local(power, flight.bank * 0.5, 0.64 + 0.36 * flight.blades + 0.27 * flight.power)
    other(
      s.live ? (1.23 * smooth(clamp(1 - d / 520))) / (1 + (d / 92) ** 1.72) : 0,
      heading,
      1.03 + 0.11 * close,
    )
  }
  private reflections?: GainNode
  private nextDrop = 0
  private interior(indoor: number) {
    const c = this.ctx!
    if (!this.reflections) {
      if (!indoor) return
      const send = (this.reflections = c.createGain())
      send.gain.value = 0
      this.stepBus.connect(send)
      for (const a of [-1, 1]) {
        const delay = c.createDelay(),
          pan = c.createStereoPanner()
        delay.delayTime.value = a === 1 ? 0.151 : 0.197
        const stone = c.createBiquadFilter(),
          back = c.createGain()
        back.gain.value = 0.425
        pan.pan.value = a * 0.56
        stone.frequency.value = 1860
        send.connect(delay).connect(stone).connect(pan).connect(this.bus)
        stone.connect(back).connect(delay)
      }
    }
    const t = c.currentTime
    this.reflections.gain.setTargetAtTime(0.23 * indoor, t, 0.22)
    if (t < this.nextDrop || indoor < 0.86) return
    this.nextDrop = t + 2.88 + Math.random() * 8
    const tone = c.createOscillator(),
      env = c.createGain()
    const hz = 580 + Math.random() * 467
    tone.frequency.setValueAtTime(hz, t)
    tone.frequency.exponentialRampToValueAtTime(1.97 * hz, t + 0.032)
    env.gain.value = 0
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(0.023, t + 0.005)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.163)
    tone.connect(env)
    env.connect(this.reflections)
    env.connect(this.bus)
    tone.start(t)
    tone.stop(t + 0.2)
  }
  // A close dart is audible even behind the listener. Mix the nearest
  // one only and give the operator a quiet return over the link.
  private buzz?: ReturnType<Soundscape['dartMotor']>
  private dartMotor() {
    const c = this.ctx!,
      rotor = c.createOscillator(),
      low = c.createBiquadFilter()
    const pan = c.createStereoPanner(),
      gain = c.createGain()
    gain.gain.value = 0
    low.type = 'lowpass'
    low.Q.value = 1
    rotor.type = 'sawtooth'
    rotor.connect(low).connect(gain).connect(pan).connect(this.bus)
    const hiss = this.layer(1550, 3, pan)
    rotor.start()
    return { rotor, low, pan, gain, hiss }
  }
  seekers(p: Player, link?: Seeker, others?: readonly PublicSeeker[]) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    let level = link ? 0.014 : 0,
      balance = 0,
      dart = !!link?.dash
    if (others)
      for (const other of others) {
        const dx = other.x - p.x,
          dz = other.z - p.z
        const d = Math.hypot(dx, other.y - p.y - p.eye, dz)
        const volume = 0.068 * clamp(1 - d / 16) ** 2
        if (volume <= level) continue
        level = volume
        dart = !!other.strike
        balance = (0.86 * (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw))) / Math.max(0.5, d)
      }
    if (!this.playing || !this.volume || level <= 0) {
      if (this.buzz) {
        const { gain, rotor, hiss } = this.buzz
        gain.gain.setTargetAtTime(0, t, 0.022)
        hiss.amp.gain.setTargetAtTime(0, t, 0.022)
        rotor.stop(t + 0.14)
        hiss.source.stop(t + 0.14)
        this.buzz = undefined
      }
      return
    }
    const { rotor, low, gain, pan, hiss } = (this.buzz ??= this.dartMotor())
    const flutter = 0.92 + 0.08 * Math.sin(t * 74)
    rotor.frequency.setTargetAtTime(
      (dart ? 370 : 178) + 8 * Math.sin(t * 12) + 3 * Math.cos(t * 39),
      t,
      0.019,
    )
    low.frequency.setTargetAtTime(dart ? 2350 : 860 + 140 * Math.sin(t * 8), t, 0.03)
    gain.gain.setTargetAtTime(level * flutter, t, 0.022)
    hiss.amp.gain.setTargetAtTime(level * (dart ? 1.2 : 0.35), t, 0.022)
    pan.pan.setTargetAtTime(balance, t, 0.032)
  }
  pickup(kind: 'flask' | 'clasp') {
    if (this.ctx && this.playing) void this.recordings.pickup(this.ctx, this.bus, kind)
  }

  // A breath of grit opens out across the stereo field and recedes.
  // Route through the effects bus, leaving the current score uninterrupted.
  vision() {
    const ctx = this.ctx
    if (!ctx || !this.playing || !this.volume) return
    const t = ctx.currentTime
    for (const side of [-1, 1]) {
      const dust = ctx.createBufferSource()
      dust.buffer = this.buffer
      dust.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 3.6
      filter.frequency.setValueAtTime(1800 + 270 * side, t)
      filter.frequency.exponentialRampToValueAtTime(230 + 20 * side, t + 1.5)
      filter.frequency.exponentialRampToValueAtTime(610, t + 5.3)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.41, t + 0.67)
      gain.gain.exponentialRampToValueAtTime(0.06, t + 2.9)
      gain.gain.linearRampToValueAtTime(0.19, t + 4.6)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 5.8)
      const pan = ctx.createStereoPanner()
      pan.pan.setValueAtTime(0, t)
      pan.pan.linearRampToValueAtTime(side * 0.93, t + 1.45)
      pan.pan.linearRampToValueAtTime(0, t + 5.6)
      dust.connect(filter).connect(gain).connect(pan).connect(this.bus)
      dust.start(t, side > 0 ? 0.91 : 0)
      dust.stop(t + 5.8)
    }
  }
  // A short double chirp from the receiver, once per transmission.
  beacon() {
    const ctx = this.ctx
    if (!ctx || !this.playing || !this.volume) return
    for (const delay of [0, 0.17]) {
      const at = ctx.currentTime + delay
      const radio = ctx.createOscillator(),
        level = ctx.createGain()
      radio.frequency.setValueAtTime(690, at)
      radio.frequency.exponentialRampToValueAtTime(1070, at + 0.08)
      level.gain.setValueAtTime(0, at)
      level.gain.linearRampToValueAtTime(0.072, at + 0.009)
      level.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
      radio.connect(level).connect(this.bus)
      radio.start(at)
      radio.stop(at + 0.17)
    }
  }
  alarm(count: number, flash: boolean) {
    const ctx = this.ctx
    if (!ctx || !this.playing || !this.volume) return
    const t = ctx.currentTime
    const ring = ctx.createOscillator(),
      gain = ctx.createGain()
    ring.type = 'sine'
    ring.frequency.setValueAtTime(flash ? 2490 : count < 4 ? 880 : 545, t)
    ring.frequency.exponentialRampToValueAtTime(flash ? 1930 : 430, t + (flash ? 2 : 0.15))
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(flash ? 0.045 : 0.1, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (flash ? 3.3 : 0.28))
    ring.connect(gain).connect(this.bus)
    ring.start(t)
    ring.stop(t + (flash ? 3.4 : 0.29))
  }
  // A short antiphonal horn call travels along the line. Notes share a
  // fundamental, but their pitch scoops and brass overtones differ.
  private signal(won: boolean) {
    const ctx = this.ctx!
    const real = new Float32Array(12)
    const partials = new Float32Array([
      0, 0.31, 0.67, 0.39, 0.263, 0.201, 0.183, 0.116, 0.082, 0.061, 0.03, 0.019,
    ])
    const wave = ctx.createPeriodicWave(real, partials)
    const notes = won
      ? [
          [0, 55, 4.12],
          [0.22, 110, 2.67],
          [1.22, 82.41, 3.4],
          [1.82, 164.82, 2.19],
        ]
      : [
          [0, 65.41, 1.31],
          [0.25, 98, 1.04],
        ]
    for (const [i, [lag, hz, duration]] of notes.entries()) {
      const at = ctx.currentTime + lag
      const osc = ctx.createOscillator(),
        filter = ctx.createBiquadFilter()
      const env = ctx.createGain(),
        pan = ctx.createStereoPanner()
      pan.pan.value = i % 2 ? 0.48 : -0.42
      osc.setPeriodicWave(wave)
      osc.frequency.setValueAtTime(hz * 0.93, at)
      osc.frequency.exponentialRampToValueAtTime(hz * (1 + 0.003 * i), at + 0.162)
      osc.frequency.exponentialRampToValueAtTime(hz * 0.991, at + duration * 0.89)
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(213, at)
      filter.frequency.linearRampToValueAtTime(1236 - i * 127, at + 0.218)
      filter.frequency.exponentialRampToValueAtTime(236, at + duration)
      env.gain.setValueAtTime(0, at)
      env.gain.linearRampToValueAtTime(i % 2 ? 0.11 : 0.16, at + 0.27)
      env.gain.linearRampToValueAtTime(0.071, at + 0.68 * duration)
      env.gain.exponentialRampToValueAtTime(0.0001, at + duration + 0.391)
      osc.connect(filter).connect(env).connect(pan).connect(this.bus)
      if (this.reflections) pan.connect(this.reflections)
      osc.start(at)
      osc.stop(at + duration + 0.42)
    }
  }
  private din?: ReturnType<Soundscape['bedOfBattle']>
  private sampledAt = -Infinity
  private lastNoise = -Infinity
  private launchHeight = 0
  private bedOfBattle() {
    const base = this.layer(51, 0.85),
      wash = this.layer(128, 1.22)
    const roar = this.layer(361, 1.37),
      blade = this.layer(2230, 2.24)
    const coil = this.layer(105, 21),
      thrust = this.layer(452, 2.96)
    const ion = this.layer(387, 9.87)
    return { base, wash, roar, blade, coil, thrust, ion }
  }
  campaign(j: Journey, listener: Listener, time: number, p: Player, lift: number) {
    if (!j.war || !this.ctx || !this.playing || !this.volume) return
    const t = this.ctx.currentTime
    if (time >= this.sampledAt && time - this.sampledAt < 0.028) return
    const { power, pan, metal, beam, pass, pitch, effect } = fieldSound(
      j,
      j.war,
      listener,
      time,
      this.sampledAt,
    )
    this.shout(columnCry(j.war, listener, time, this.sampledAt))
    const latest = j.war.conquest ?? j.war.orders.at(-1) ?? j.war.rallyAt
    if (latest !== undefined && latest > this.sampledAt && latest <= time && time - latest < 0.6) {
      this.signal(j.war.victory !== undefined || j.war.conquest !== undefined)
    }
    this.sampledAt = time
    const strike = lift <= 0.028 && this.launchHeight > 0.028
    this.launchHeight = lift
    const thruster = Number(p.floating)
    if (!this.din && !(power || metal || beam || effect || thruster || strike || lift)) return
    const { base, wash, roar, blade, coil, thrust, ion } = (this.din ??= this.bedOfBattle())
    const velocity = Math.hypot(p.vx, p.vz, p.vy) / 28
    const speed = clamp(velocity)
    const pull = clamp(lift * 0.62)
    const motor =
      0.77 + 0.109 * Math.sin(time * 1.633) + 0.14 * Math.cos(time * 0.93) + 0.08 * Math.cos(time * 6.28)
    const swell = power * motor
    for (const [n, balance, level, freq] of [
      [base, 0.55 * pan, 1.63 * swell + 0.46 * pull, (48 + 12 * motor) * pitch],
      [wash, pan, 1.06 * swell + 0.31 * pull, (113 + 36 * motor) * pitch],
      [
        roar,
        0.78 * pan,
        0.217 * power * (0.614 + motor) + 0.46 * pass * (1 + 0.23 * Math.cos(40.8 * time)),
        (294 + 147 * motor + 189 * pass) * pitch,
      ],
      [blade, 0.39 * Math.cos(time * 4.8), 0.13 * metal, 2044 + 714 * Math.sin(t * 23)],
      [coil, 0, (0.265 + 0.49 * speed) * thruster, 91 + 37 * speed + 7 * Math.cos(t * 5.1)],
      [thrust, p.roll * 4, thruster * (0.017 + 0.139 * speed) + 0.21 * pull, 402 + 466 * speed],
      [ion, pan, 1.42 * beam, 267 + 63 * motor + 84 * Math.sin(t * 7.14)],
    ] as const) {
      n.amp.gain.setTargetAtTime(level, t, 0.119)
      n.filter.frequency.setTargetAtTime(freq, t, 0.093)
      n.pan.pan.setTargetAtTime(clamp(balance, -1, 1), t, 0.116)
    }
    const cue = strike ? { kind: 'blast' as const, at: p, power: 0.69 } : effect
    if (cue && (strike || t - this.lastNoise > 0.089)) {
      this.lastNoise = t
      this.weapon(
        { kind: cue.kind, from: cue.at, to: cue.at, mine: false, remaining: 1, duration: 1 },
        cue.power,
      )
    }
  }
  weapon(f: Flash, power = 1) {
    const ctx = this.ctx
    if (!ctx || !this.playing || !this.volume) return
    const p = this.traveller
    const x = f.from.x - (p?.x ?? 0),
      z = f.from.z - (p?.z ?? 0)
    const distance = f.mine ? 0 : Math.hypot(x, z, f.from.y - (p?.y ?? 0))
    const bearing = Math.atan2(x, z) - (p?.yaw ?? 0)
    const k = f.kind
    // On the avenue this is triggered by the wave reaching the player.
    const arrived = k === 'atomic' && !f.mine
    const t = ctx.currentTime + (arrived ? 0 : Math.min(0.34, distance / 338))
    const blast = k === 'crash' || k === 'blast' || k === 'atomic' || k === 'collapse'
    const blade = k === 'sword' || k === 'crysknife'
    const pan = ctx.createStereoPanner()
    pan.pan.value = Math.sin(bearing) * Math.min(0.91, distance * 0.3)
    pan.connect(this.bus)
    const gun = k === 'maula' || k === 'lasgun' || k === 'launcher' || k === 'cutter'
    const gain = arrived
      ? 0.69
      : (f.mine ? (gun ? 1.12 : 0.74) : power) / (1 + distance / (blast ? 72 : gun ? 39 : 25))
    if (gun) this.recordings.discharge(ctx, pan, k, t, distance, gain)
    const band = (
      hz: number,
      to: number,
      q: number,
      a: number,
      span: number,
      pure = false,
      delay = 0,
    ) => {
      const at = t + delay,
        env = ctx.createGain()
      const source = pure ? ctx.createOscillator() : ctx.createBufferSource()
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = q
      const freq = pure ? (source as OscillatorNode).frequency : f.frequency
      freq.setValueAtTime(hz, at)
      freq.exponentialRampToValueAtTime(to, at + span * 0.77)
      env.gain.setValueAtTime(0, at)
      env.gain.linearRampToValueAtTime(a * gain, at + Math.min(0.017, span * 0.072))
      env.gain.exponentialRampToValueAtTime(0.00001, at + span)
      if (pure) {
        source.connect(env)
        source.start(at)
      } else {
        const noise = source as AudioBufferSourceNode
        noise.buffer = this.buffer
        noise.connect(f).connect(env)
        noise.start(at, Math.random() * 4)
      }
      env.connect(pan)
      source.stop(at + span)
    }
    if (k === 'punch') {
      // Short cloth rush, then a muffled contact. No metal ring on a miss.
      band(1050, 380, 0.72, 0.085, 0.106)
      if (f.size) {
        band(175, 69, 0.7, 0.27, 0.109, true, 0.012)
        band(575, 134, 0.65, 0.41, 0.121, false, 0.012)
        band(2800, 1180, 0.98, 0.16, 0.047, false, 0.012)
      }
      return
    }
    if (k === 'atomic') {
      // The camera sees the flash first. The pressure front arrives with
      // the kick in the relay view. Successively darker echoes spread
      // left and right, leaving a bed of tumbling debris under the cloud.
      band(2400, 390, 0.76, 0.49, 0.51)
      band(109, 45, 0.81, 1.23, 3.3)
      const impact = arrived ? 0 : relayImpact
      band(410, 91, 0.92, 0.95, 3.22, false, 0.81)
      band(79, 46, 1.07, 2.41, 4.83, false, 1.03)
      band(1720, 86, 0.59, 1.93, 1.72, false, impact)
      band(267, 41, 0.74, 7.93, 4.14, false, impact)
      band(103, 28, 1, 0.533, 3.1, true, impact)
      band(54, 27, 1, 0.374, 4.2, true, impact + 0.087)
      band(737, 190, 0.66, 0.84, 4.22, false, impact + 0.322)
      for (const side of [-1, 1]) {
        const bubbles = ctx.createStereoPanner()
        bubbles.pan.value = 0.52 * side
        bubbles.connect(this.bus)
        for (const [delay, frequency, end, width, level, duration] of [
          [0, 84, 39, 0.75, 4.56, 10.3],
          [0.12, 231, 70, 0.88, 2.32, 8.43],
          [0.42, 975, 187, 0.71, 0.389, 6.28],
          [1.13, 168, 56, 0.62, 1.68, 9.9],
          [3.42, 101, 36, 0.65, 1.55, 9.84],
          [5.71, 171, 53, 0.96, 0.83, 8.65],
          [6.62, 75, 35, 0.89, 2.21, 17.1],
          [8.89, 136, 64, 0.66, 0.89, 14.28],
          [10.5, 542, 141, 0.69, 0.172, 9.6],
          [12.5, 92, 39, 1.15, 1.39, 13.4],
        ]) {
          const at = t + impact + delay + (side > 0 ? 0.07 : 0) + 0.08 * Math.random()
          const noise = ctx.createBufferSource(),
            filter = ctx.createBiquadFilter(),
            env = ctx.createGain()
          noise.buffer = this.buffer
          noise.loop = true
          noise.playbackRate.value = side < 0 ? 0.79 : 1.16
          filter.type = 'bandpass'
          filter.Q.value = width
          filter.frequency.setValueAtTime(frequency, at)
          filter.frequency.exponentialRampToValueAtTime(end, at + duration)
          const a = gain * level
          env.gain.setValueAtTime(0, at)
          env.gain.linearRampToValueAtTime(a, at + 0.16 + delay * 0.145)
          env.gain.exponentialRampToValueAtTime(a * 0.39, at + duration * 0.34)
          env.gain.exponentialRampToValueAtTime(0.0001, at + duration)
          noise.connect(filter).connect(env).connect(bubbles)
          noise.start(at, Math.random() * 6)
          noise.stop(at + duration)
        }
      }
    } else if (k === 'collapse') {
      const weight = clamp((f.size ?? 5) / 47, 0.17, 1.46)
      const drop = (f.duration - 1.91) / 1.37
      band(610, 103, 0.81, 0.46 * weight, 1.24, false, 0.04)
      band(184, 53, 0.67, 1.8 * weight, 2.27, false, drop * 0.43)
      band(89, 36, 0.75, 2.43 * weight, 2.86, false, drop * 0.62)
      band(421, 171, 0.7, 0.68 * weight, 1.49, false, drop * 0.68)
      for (let i = 0; i < 11; i++) {
        const scale = Math.random()
        band(
          520 + scale * 1880,
          182 + scale * 320,
          2.1,
          (0.09 + 0.21 * scale) * weight,
          0.31 + 0.52 * scale,
          false,
          drop * (0.21 + 0.94 * Math.random()),
        )
      }
    } else if (blast) {
      const size = k === 'crash' ? 1.72 : 1
      band(149, 36, 1, 4.26, 1.6 * size)
      band(92, 28, 1, 0.51, 1.6 * size, true)
      band(1470, 85, 0.81, 0.68, 0.922)
      band(692, 149, 0.98, 0.35, 1.5 * size, false, 0.138)
      // Short reflected crack and debris, still panned to the impact.
      band(85, 43, 0.71, 2.84, 2.39 * size, false, 0.174)
      for (let i = 0; i < (k === 'crash' ? 13 : 6); i++)
        band(
          500 + 2900 * Math.random(),
          241,
          0.83,
          0.11 + 0.21 * Math.random(),
          0.13 + 0.28 * Math.random(),
          false,
          0.15 + (i + Math.random()) * 0.14,
        )
    } else if (k === 'order') {
      for (let n = 0; n < 2; n++) band(657, 487, 1, 0.066, 0.34, true, 0.21 * n)
    } else if (k === 'shield') {
      const large = f.field && 'hull' in f.field
      band(840, 72, 3.7, large ? 3.1 : 1.73, 0.875)
      band(504, 108, 1, large ? 0.24 : 0.118, 0.46, true)
      if (large) {
        // A second, lower ring travels out through the foils.
        band(176, 51, 1, 0.39, 1.17, true)
        band(519, 2270, 3, 1.45, 0.62, false, 0.145)
      }
    } else if (k === 'impact') {
      band(2760, 431, 0.72, 0.49, 0.245)
    } else if (k === 'cutter') {
      // Deep switch-on clack, sustained beating harmonics, then a brief
      // discharge as the emitter goes dark.
      band(254, 68, 1.5, 2.61, 0.52)
      band(1660, 442, 1.25, 0.76, 0.25)
      for (const hz of [68, 70.6, 136, 273, 488]) {
        const osc = ctx.createOscillator(),
          env = ctx.createGain()
        osc.frequency.setValueAtTime(hz * 1.26, t)
        osc.frequency.exponentialRampToValueAtTime(hz, t + 0.11)
        osc.frequency.setValueAtTime(hz, t + 0.815)
        osc.frequency.exponentialRampToValueAtTime(hz * 0.48, t + 1.07)
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime((hz < 100 ? 0.142 : 0.056) * gain, t + 0.067)
        env.gain.linearRampToValueAtTime((hz < 100 ? 0.109 : 0.039) * gain, t + 0.86)
        env.gain.exponentialRampToValueAtTime(0.0001, t + 1.144)
        osc.connect(env).connect(pan)
        osc.start(t)
        osc.stop(t + 1.15)
      }
      band(741, 1880, 3.7, 0.76, 1.45)
      band(596, 86, 1.07, 0.75, 0.49, false, 0.872)
    } else if (blade) {
      band(423, 2310, 1.12, 0.616, 0.47)
      band(2300, 1670, 3, 0.042, 0.22, true, 0.14)
    } else {
      if (k === 'maula') {
        band(255, 88, 0.85, 0.28, 0.18, true)
        band(4500, 1240, 1.5, 0.86, 0.095)
        band(2340, 970, 3.3, 0.5, 0.066, false, 0.092)
      }
      const scale = k === 'maula' ? 0.59 : 1
      band(231, 59, 1.28, 1.65 * scale, 0.53 * scale)
      band(157, 59, 1, 0.161 * scale, 0.55 * scale, true)
      band(2473, 610, 0.83, 0.376, 0.216)
      if (k === 'lasgun') {
        band(1085 / scale, 57, 1, 0.126, 0.43 * scale, true)
        band(1679 / scale, 282, 10, 1.64, 0.71 * scale)
      }
      if (k === 'launcher') band(279, 1013, 0.65, 0.5, 0.78, false, 0.04)
      band(670, 154, 1.12, 0.32 * scale, 0.81, false, 0.133)
    }
  }
  private piston(bearing: number, power: number) {
    const ctx = this.ctx!
    const t = ctx.currentTime
    const pan = ctx.createStereoPanner()
    pan.pan.value = bearing
    pan.connect(this.bus)
    // Clack of the piston over a lower, longer resonance in the bed.
    for (const [hz, end, amplitude, duration] of [
      [97, 44, 1, 0.64],
      [195, 99, 0.48, 0.31],
      [1060, 590, 0.14, 0.058],
    ]) {
      const tone = ctx.createOscillator(),
        env = ctx.createGain()
      tone.frequency.setValueAtTime(hz, t)
      tone.frequency.exponentialRampToValueAtTime(end, t + duration * 0.32)
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(power * amplitude, t + 0.006)
      env.gain.exponentialRampToValueAtTime(0.00001, t + duration)
      tone.connect(env).connect(pan)
      tone.start(t)
      tone.stop(t + duration)
    }
  }
  // Knees first, then the palms skid to a stop. Keep the impact on the
  // foley bus without registering a stride or leaving false boot prints.
  tumble(side: number, pan = 0, gain = 1) {
    if (!this.ctx || !this.playing || !this.volume || !this.stepLevel) return
    const spread = gain * (1 - Math.abs(pan)) * side
    const level = this.stepLevel * gain
    this.shoe(this.ctx, pan + 0.13 * spread, level * 1.28, false, false)
    this.shoe(this.ctx, pan - 0.42 * spread, level * 1.56, false, true, 0.077)
  }
  // Short, inharmonic ring above the shoe impact. A hollow rung rings
  // longer and higher than the heavy plate at the landing.
  steel(side: number, speed: number, rung: boolean) {
    if (!this.ctx || !this.playing || !this.volume || !this.stepLevel) return
    const ctx = this.ctx,
      t = ctx.currentTime
    const gain = this.stepLevel * Math.min(1.2, 0.36 + 0.135 * speed)
    this.shoe(ctx, side * 0.22, gain * (rung ? 0.56 : 0.89), true, false)
    const fundamental = (rung ? 362 : 187) * (0.965 + Math.random() * 0.07)
    for (const [ratio, level] of [
      [1, 0.075],
      [2.58, 0.028],
    ]) {
      const tone = ctx.createOscillator(),
        env = ctx.createGain()
      const end = t + (rung ? 0.29 : 0.19) / Math.sqrt(ratio)
      tone.frequency.value = fundamental * ratio
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(gain * level, t + 0.003)
      env.gain.exponentialRampToValueAtTime(0.00001, end)
      tone.connect(env).connect(this.stepBus)
      tone.start(t)
      tone.stop(end)
    }
  }
  // Different transients for heel, breaking crust, grit and fabric.
  step(side: number, speed: number, worm: number, drum: number, stone = false, sandwalk = false) {
    if (!this.ctx || !this.playing || !this.volume || !this.stepLevel) return
    const ctx = this.ctx,
      gain = this.stepLevel * Math.min(1.24, 0.36 + speed * 0.135)
    const resonance = stone ? 0 : impact(worm, drum, side === 0) * (sandwalk ? 0.075 : 1)
    if (resonance > 0.002) {
      const t = ctx.currentTime
      for (const [pitch, weight, decay] of [
        [81, 1, 0.54 + 0.15 * drum],
        [136, 0.48 + 0.18 * drum, 0.37 + 0.12 * drum],
        [203, 0.16 + 0.16 * drum, 0.29 + 0.07 * drum],
      ]) {
        const tone = ctx.createOscillator(),
          env = ctx.createGain()
        const f = pitch * (0.96 + Math.random() * 0.07)
        tone.frequency.setValueAtTime(f * 1.32, t)
        tone.frequency.exponentialRampToValueAtTime(f, t + 0.073)
        env.gain.setValueAtTime(0, t)
        env.gain.linearRampToValueAtTime(gain * resonance * weight, t + 0.009)
        env.gain.exponentialRampToValueAtTime(0.00001, t + decay)
        tone.connect(env).connect(this.stepBus)
        tone.start(t)
        tone.stop(t + decay)
      }
    }
    this.shoe(ctx, side * 0.22, gain, stone, sandwalk)
  }
  private shoe(
    ctx: AudioContext,
    bearing: number,
    gain: number,
    stone: boolean,
    sandwalk: boolean,
    wait = 0,
  ) {
    if (gain < 0.0001) return
    for (const [frequency, level, delay, tail, q] of stone
      ? [
          [153, 3.64, 0, 0.141, 1.2],
          [710, 0.82, 0.004, 0.068, 1.6],
          [2900, 0.285, 0, 0.043, 0.88],
          [411, 0.47, 0.07, 0.09, 1.41],
          [1810, 0.11, 0.07, 0.088, 1.8],
        ]
      : sandwalk
        ? [
            [127, 0.52, 0, 0.14, 0.84],
            [671, 0.19, 0.02, 0.26, 0.72],
            [3380, 0.069, 0.049, 0.27, 1.05],
            [1670, 0.082, 0.09 + Math.random() * 0.062, 0.32, 0.89],
          ]
        : [
            [116, 2.9, 0, 0.18, 0.6],
            [520, 0.45, 0.017, 0.17, 0.79],
            [3700, 0.12, 0.032, 0.21, 1.2],
            [1450, 0.115, 0.095, 0.26, 1.08],
            [235, 0.21, 0.13, 0.23, 0.88],
          ]) {
      const t = ctx.currentTime + delay + wait
      const s = ctx.createBufferSource(),
        b = ctx.createBiquadFilter(),
        a = ctx.createGain(),
        p = ctx.createStereoPanner()
      s.buffer = this.buffer
      b.type = 'bandpass'
      b.Q.value = q
      const f = frequency * (0.77 + Math.random() * 0.4)
      b.frequency.setValueAtTime(f, t)
      b.frequency.exponentialRampToValueAtTime(f * 0.58, t + tail)
      a.gain.setValueAtTime(0, t)
      a.gain.linearRampToValueAtTime(level * gain, t + 0.013 + delay * 0.26)
      a.gain.exponentialRampToValueAtTime(0.0001, t + tail)
      p.pan.value = bearing
      s.connect(b).connect(a).connect(p).connect(this.stepBus)
      s.start(t, Math.random() * 8)
      s.stop(t + tail)
    }
  }
  update(
    dt: number,
    wind: number,
    player: Player,
    windGust: number,
    night = 0,
    stress = 0,
    critical = 0,
    { wind: storm, rumble } = { wind: 0, rumble: 0 },
    indoor = 0,
  ) {
    const { yaw, sprint, exposure } = player
    if (!this.ctx || !this.playing || !this.volume) return
    const time = this.ctx.currentTime
    this.interior(indoor)
    wind *= (1 - indoor * 0.97) * (player.mounted ? 0.41 : 1)
    storm *= 1 - indoor * 0.996
    rumble *= 1 - indoor * 0.87
    const gust = (windGust + 0.48 * storm) * exposure
    const intensity = wind * gust * (1 - 0.42 * night) + storm * 0.62
    this.stormRoar(time, yaw, rumble, storm)
    const pan = Math.cos(yaw + 0.25)
    // Fine grains sweep across the listener only in exposed gusts.
    const spray = clamp((intensity - 0.28) * 1.6)
    this.sand.amp.gain.setTargetAtTime((0.044 + 0.026 * night) * spray * spray, time, 0.14)
    this.sand.pan.pan.setTargetAtTime(0.8 * pan * Math.sin(time * 1.8), time, 0.2)
    this.sand.filter.frequency.setTargetAtTime(4200 + 1800 * spray, time, 0.18)
    const stride = Math.sin(player.phase * Math.PI)
    const motion = player.airborne ? 0 : clamp(Math.hypot(player.vx, player.vz) / 4)
    const rustle = motion * (0.008 + 0.062 * stride ** 4) + 0.024 * spray
    this.cloth.amp.gain.setTargetAtTime(player.free || player.mounted ? 0 : rustle, time, 0.046)
    this.cloth.pan.pan.setTargetAtTime(0.38 * stride * motion, time, 0.055)
    if (this.traveller !== player) {
      this.traveller = player
      this.song = new DuneSong()
    }
    const boom = this.song.update(dt, player.mounted ? 0 : sandDescent(player))
    this.resonance.gain.setTargetAtTime(0.045 * boom, time, 0.12)
    const levels = [
      0.95 + storm * 0.25,
      0.32 + storm * 0.15,
      0.095 + storm * 0.08,
      0.034 + storm * 0.034,
    ]
    for (let i = 0; i < 4; i++) {
      const layer = this.winds[i]
      layer.amp.gain.setTargetAtTime(levels[i] * Math.min(1.65 + storm * 0.82, intensity), time, 0.18)
      layer.pan.pan.setTargetAtTime((i % 2 ? 1 : -1) * 0.55 * pan, time, 0.1)
    }
    const swell = 0.57 + 0.34 * Math.sin(time * 0.17) + 0.09 * Math.cos(time * 0.48)
    const tones = [0.037, 0.014, 0.012, 0.016, 0.011, 0.006]
    this.harmonics.forEach((amp, i) => {
      const pulse = 0.56 + 0.44 * Math.cos(time * (0.14 + i * 0.047) + i * 2.2)
      amp.gain.setTargetAtTime(tones[i] * pulse * swell * Math.min(1, wind * exposure), time, 0.7)
    })
    this.winds[2].filter.frequency.setTargetAtTime(345 + gust * 235, time, 0.55)
    this.exertion +=
      ((player.mounted ? 0 : sprint) - this.exertion) * dt * (sprint > this.exertion ? 0.65 : 0.16)
    this.breathing += dt * (1.15 + this.exertion * 2.22 + 1.34 * stress)
    const wave = Math.sin(this.breathing)
    this.breath.gain.setTargetAtTime(
      (0.029 + 0.13 * this.exertion + 0.092 * stress + 0.008 * night) * wave * wave,
      time,
      0.06,
    )
    this.rasp.frequency.setTargetAtTime(760 + 370 * wave + 340 * stress, time, 0.14)
    const beat = time % 0.65
    const thud =
      Math.exp(-(((beat - 0.08) / 0.04) ** 2)) + 0.59 * Math.exp(-(((beat - 0.235) / 0.046) ** 2))
    // Let the heartbeat in the recordings take over. Keep the original
    // warning when music is off, missing, still fading in or interrupted.
    const heartbeat = clamp((this.soundtrack?.heartbeat ?? 0) * 2)
    this.pulse.gain.setTargetAtTime(0.124 * critical * thud * (1 - heartbeat), time, 0.018)
    // A long, rolling resonance in deep open sand. The sound falls away
    // on the rock shelf or when the listener rises off the ground.
    const deep = player.free || player.mounted ? 0 : player.ground.conditions(player.x, player.z).worm
    const strength = smooth(clamp((deep - 0.4) / 0.45))
    this.bed.gain.setTargetAtTime(0.81 * strength, time, 0.35)
    this.distant -= dt * strength * (1 + 0.7 * night)
    if (this.distant < 0) {
      this.distant = 33 + Math.random() * 48
      this.low.gain.setValueAtTime(0, time)
      this.low.gain.linearRampToValueAtTime(1.24, time + 2.3)
      this.low.gain.exponentialRampToValueAtTime(0.001, time + 7.5)
    }
  }
}
