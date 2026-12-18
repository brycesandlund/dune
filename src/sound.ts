import { type Listener, wormSound, wormSource } from './wormSound.ts'
import type { WormView } from './worm.ts'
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

// Layered air, cloth and sand sounds. All noise is generated locally.
export class Soundscape {
  stepLevel = 0.5
  private ctx?: AudioContext
  private bus!: GainNode
  private buffer!: AudioBuffer
  private windBus!: GainNode
  private stepBus!: GainNode
  private winds: { amp: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode }[] = []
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
  private rumbling = false
  private lastView?: WormView
  private tremors: ReturnType<Soundscape['layer']>[] = []
  private grinding!: ReturnType<Soundscape['layer']>
  private grains!: ReturnType<Soundscape['layer']>
  private wormBus!: GainNode
  private wormPan!: StereoPannerNode
  private wormFilter!: BiquadFilterNode
  private wormPresence!: BiquadFilterNode
  private bellow!: OscillatorNode
  private throat!: BiquadFilterNode
  private voice!: GainNode
  private rumble: { osc: OscillatorNode; amp: GainNode }[] = []
  private song = new DuneSong()
  private traveller?: Player

  start() {
    if (!this.ctx) this.build()
    void this.ctx!.resume()
    this.playing = true
    this.level(this.volume)
  }
  pause() {
    if (!this.ctx) return
    this.playing = false
    this.level(this.volume)
  }
  level(v: number) {
    this.volume = v
    if (this.ctx) this.bus.gain.setTargetAtTime(this.playing ? v : 0, this.ctx.currentTime, 0.13)
  }
  private build() {
    const ctx = (this.ctx = new AudioContext())
    this.bus = ctx.createGain()
    this.bus.gain.value = 0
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
    this.bus.connect(limiter).connect(trim).connect(ceiling).connect(ctx.destination)
    this.buffer = ctx.createBuffer(1, ctx.sampleRate * 9, ctx.sampleRate)
    const data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.windBus = ctx.createGain()
    this.windBus.connect(this.bus)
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
  private layer(freq: number, q: number, output = this.bus, buffer = this.buffer) {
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
    return buffer
  }
  // A quick initial fracture, then a lower pressure front and stereo
  // reflections. Schedule on the audio clock so low FPS cannot smear the hit.
  private rupture(view: WormView, slam: boolean) {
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
      env.connect(pan).connect(this.wormBus)
      const duration = 1.07 + 1.78 * weight
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(impact * gain, t + (delay ? 0.106 : 0.025))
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
        osc.frequency.exponentialRampToValueAtTime(hz * pitch, t + 0.19)
        osc.frequency.exponentialRampToValueAtTime(hz * pitch * 0.82, t + duration)
        osc.connect(amp).connect(env)
        osc.start(t)
        osc.stop(t + duration)
      }
      const debris = ctx.createBufferSource()
      debris.buffer = this.buffer
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(delay ? 440 : slam ? 2130 : 1290, t)
      filter.frequency.exponentialRampToValueAtTime(115, t + 0.52)
      const grit = ctx.createGain()
      grit.gain.value = slam ? 2.2 : 1.65
      debris.connect(filter).connect(grit).connect(env)
      debris.start(t, Math.random() * 6, duration)
    }
  }

  // The ground conducts the low pulses long before the higher, directional
  // sound of air and gravel escapes. Build this bank only on first use.
  quake(view: WormView | undefined, pressure: number, engulfed: number, listener: Listener) {
    if (!this.ctx || !this.playing || !this.volume) return
    const ctx = this.ctx,
      t = ctx.currentTime
    const warning = smooth(clamp((pressure - 0.55) / 0.45))
    // Send the final fade to silence once, then stop scheduling automation.
    const active = !!view || warning > 0
    if (!active && !this.rumbling) return
    this.rumbling = active
    const prev = this.lastView
    this.lastView = view
    if (!this.tremors.length) {
      // Move the entire mix together, including the tails of sounds
      // already playing when the listener turns or the head passes by.
      this.wormBus = ctx.createGain()
      this.wormBus.gain.value = 0
      this.wormPan = ctx.createStereoPanner()
      this.wormFilter = ctx.createBiquadFilter()
      this.wormFilter.type = 'lowpass'
      this.wormFilter.Q.value = -3
      // Bring the existing grit and upper harmonics through on small
      // speakers without driving the sub-bass harder into the limiter.
      this.wormPresence = ctx.createBiquadFilter()
      this.wormPresence.type = 'highshelf'
      this.wormPresence.frequency.value = 180
      this.wormBus
        .connect(this.wormPresence)
        .connect(this.wormFilter)
        .connect(this.wormPan)
        .connect(this.bus)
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
        this.tremors.push(this.layer(hz, q, this.wormBus))
      this.grinding = this.layer(275, 1.45, this.wormBus)
      this.grains = this.layer(1500, 0.85, this.wormBus, this.grainBed())
      // A falling, rough-edged call rides above the sub-bass. Its upper
      // partials keep the breach audible on small speakers.
      this.bellow = ctx.createOscillator()
      const partials = new Float32Array([
        0, 0.32, 0.55, 0.56, 0.31, 0.42, 0.17, 0.06, 0.25, 0.07, 0.04, 0.02,
      ])
      this.bellow.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length), partials))
      this.throat = ctx.createBiquadFilter()
      this.throat.type = 'lowpass'
      this.throat.Q.value = 3.5
      this.voice = ctx.createGain()
      this.voice.gain.value = 0
      this.bellow.connect(this.throat).connect(this.voice).connect(this.wormBus)
      this.bellow.start()
      for (const hz of [31, 32, 62, 93, 124, 186, 43, 86]) {
        const osc = ctx.createOscillator(),
          amp = ctx.createGain()
        osc.frequency.value = hz
        amp.gain.value = 0
        osc.connect(amp).connect(this.wormBus)
        osc.start()
        this.rumble.push({ osc, amp })
      }
    }
    const source = view && wormSource(view, listener, engulfed)
    const doppler = source?.doppler ?? 1
    this.wormPan.pan.setTargetAtTime(source?.pan ?? 0, t, 0.025)
    this.wormFilter.frequency.setTargetAtTime(source?.cutoff ?? 1600, t, 0.04)
    if (view && prev && view.age > prev.age) {
      if (prev.lift < 0.33 && view.lift >= 0.33) this.rupture(view, false)
      if (prev.impact < 0.72 && view.impact >= 0.72) this.rupture(view, true)
    }
    const {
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
    } = wormSound(view, warning, engulfed, t, source?.distance)
    this.wormBus.gain.setTargetAtTime(source ? source.gain * breachGain : active ? 1 : 0, t, 0.033)
    this.wormPresence.gain.setTargetAtTime(presenceDb, t, 0.045)
    this.stepBus.gain.setTargetAtTime(stepGain, t, active ? 0.06 : 0.25)
    this.windBus.gain.setTargetAtTime(windGain, t, active ? 0.16 : 0.55)
    this.bellow.frequency.setTargetAtTime(call * doppler, t, 0.03)
    this.throat.frequency.setTargetAtTime((170 + 140 * crack + 86 * lift + 40 * pulse) * pitch, t, 0.04)
    this.voice.gain.setTargetAtTime(voice, t, 0.035)
    this.grinding.amp.gain.setTargetAtTime(grind, t, 0.026)
    this.grinding.filter.frequency.setTargetAtTime((146 + 167 * scrape) * doppler, t, 0.055)
    // The same impacts become a much deeper crunch under a moving jaw.
    const rate = grainRate * doppler
    this.grains.source.playbackRate.setTargetAtTime(rate, t, 0.05)
    this.grains.filter.frequency.setTargetAtTime(1580 * rate, t, 0.05)
    this.grains.amp.gain.setTargetAtTime(0.68 * rattle + 0.84 * gravel, t, 0.019)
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
    this.tremors.forEach(({ amp, pan, filter }, i) => {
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
    this.rumble.forEach(({ osc, amp }, i) => {
      osc.frequency.setTargetAtTime(tones[i], t, i < 2 ? 0.052 : 0.016)
      amp.gain.setTargetAtTime(bass[i], t, i < 2 ? 0.036 : 0.012)
    })
  }
  // Different transients for heel, breaking crust, grit and fabric.
  private lastBeat = -1
  thump(target: { x: number; z: number; beat: number } | undefined, player: Player) {
    const beat = target?.beat ?? -1
    if (beat === this.lastBeat) return
    this.lastBeat = beat
    const ctx = this.ctx
    if (!target || !ctx || !this.playing || !this.volume) return
    const x = target.x - player.x,
      z = target.z - player.z
    const distance = Math.hypot(x, z)
    if (distance > 200) return
    const t = ctx.currentTime
    const pan = ctx.createStereoPanner()
    pan.pan.value = (x * Math.cos(player.yaw) - z * Math.sin(player.yaw)) / Math.max(2, distance)
    pan.connect(this.bus)
    const power = 0.56 / (1 + distance * 0.083)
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
  step(side: number, speed: number, worm: number, drum: number) {
    if (!this.ctx || !this.playing || !this.volume || !this.stepLevel) return
    const ctx = this.ctx,
      gain = this.stepLevel * Math.min(1.24, 0.36 + speed * 0.135)
    const resonance = impact(worm, drum, side === 0)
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
    for (const [frequency, level, delay, tail, q] of [
      [116, 2.9, 0, 0.18, 0.6],
      [520, 0.45, 0.017, 0.17, 0.79],
      [3700, 0.12, 0.032, 0.21, 1.2],
      [1450, 0.115, 0.095, 0.26, 1.08],
      [235, 0.21, 0.13, 0.23, 0.88],
    ]) {
      const t = ctx.currentTime + delay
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
      p.pan.value = side * 0.22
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
    storm = 0,
  ) {
    const { yaw, sprint, exposure } = player
    if (!this.ctx || !this.playing || !this.volume) return
    const time = this.ctx.currentTime
    const gust = windGust * exposure
    const intensity = wind * gust * (1 - 0.42 * night) + storm * 0.62
    const pan = Math.cos(yaw + 0.25)
    // Fine grains sweep across the listener only in exposed gusts.
    const spray = clamp((intensity - 0.28) * 1.6)
    this.sand.amp.gain.setTargetAtTime((0.058 + 0.034 * night) * spray * spray, time, 0.14)
    this.sand.pan.pan.setTargetAtTime(0.8 * pan * Math.sin(time * 1.8), time, 0.2)
    this.sand.filter.frequency.setTargetAtTime(4200 + 1800 * spray, time, 0.18)
    const stride = Math.sin(player.phase * Math.PI)
    const motion = player.airborne ? 0 : clamp(Math.hypot(player.vx, player.vz) / 4)
    const rustle = motion * (0.008 + 0.062 * stride ** 4) + 0.024 * spray
    this.cloth.amp.gain.setTargetAtTime(player.free ? 0 : rustle, time, 0.046)
    this.cloth.pan.pan.setTargetAtTime(0.38 * stride * motion, time, 0.055)
    if (this.traveller !== player) {
      this.traveller = player
      this.song = new DuneSong()
    }
    const boom = this.song.update(dt, sandDescent(player))
    this.resonance.gain.setTargetAtTime(0.061 * boom, time, 0.12)
    const levels = [0.95 + storm * 0.92, 0.32 + storm * 0.3, 0.095 + storm * 0.08, 0.034 + storm * 0.034]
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
    this.exertion += (sprint - this.exertion) * dt * (sprint > this.exertion ? 0.65 : 0.16)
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
    this.pulse.gain.setTargetAtTime(0.124 * critical * thud, time, 0.018)
    // A long, rolling resonance in deep open sand. The sound falls away
    // on the rock shelf or when the listener rises off the ground.
    const deep = player.free ? 0 : player.ground.conditions(player.x, player.z).worm
    const strength = smooth(clamp((deep - 0.4) / 0.45))
    this.bed.gain.setTargetAtTime(strength, time, 0.35)
    this.distant -= dt * strength * (1 + 0.7 * night)
    if (this.distant < 0) {
      this.distant = 33 + Math.random() * 48
      this.low.gain.setValueAtTime(0, time)
      this.low.gain.linearRampToValueAtTime(1.24, time + 2.3)
      this.low.gain.exponentialRampToValueAtTime(0.001, time + 7.5)
    }
  }
}
