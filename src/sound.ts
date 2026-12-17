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
  private tremors: ReturnType<Soundscape['layer']>[] = []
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
    this.bus.connect(limiter).connect(ctx.destination)
    this.buffer = ctx.createBuffer(1, ctx.sampleRate * 9, ctx.sampleRate)
    const data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    for (const [freq, q] of [
      [115, 0.72],
      [285, 1.2],
      [670, 3.8],
      [3050, 0.55],
    ]) {
      this.winds.push(this.layer(freq, q))
    }
    this.sand = this.layer(5450, 0.92)
    this.cloth = this.layer(1120, 0.86)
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
      oscillator.connect(level).connect(spread).connect(this.bus)
      oscillator.start()
      this.harmonics.push(level)
    }
  }
  private layer(freq: number, q: number) {
    const c = this.ctx!
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter()
    const amp = c.createGain(),
      pan = c.createStereoPanner()
    amp.gain.value = 0
    source.buffer = this.buffer
    source.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = freq
    filter.Q.value = q
    source.connect(filter).connect(amp).connect(pan).connect(this.bus)
    source.start(0, Math.random() * 8)
    return { amp, filter, pan }
  }
  // The ground conducts the low pulses long before the higher, directional
  // sound of air and gravel escapes. Build this bank only on first use.
  quake(view: WormView | undefined, pressure: number, engulfed: number) {
    if (!this.ctx || !this.playing || !this.volume) return
    const ctx = this.ctx,
      t = ctx.currentTime
    const warning = smooth(clamp((pressure - 0.55) / 0.45))
    // Send the final fade to silence once, then stop scheduling automation.
    const active = !!view || warning > 0
    if (!active && !this.rumbling) return
    this.rumbling = active
    if (!this.tremors.length) {
      for (const [hz, q] of [
        [64, 0.85],
        [148, 1.3],
        [480, 1.7],
        [1900, 0.52],
      ])
        this.tremors.push(this.layer(hz, q))
      // A falling, rough-edged call rides above the sub-bass. Its upper
      // partials keep the breach audible on small speakers.
      this.bellow = ctx.createOscillator()
      const partials = new Float32Array([
        0, 0.24, 0.41, 0.52, 0.31, 0.48, 0.17, 0.06, 0.25, 0.07, 0.04, 0.02,
      ])
      this.bellow.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(partials.length), partials))
      this.throat = ctx.createBiquadFilter()
      this.throat.type = 'lowpass'
      this.throat.Q.value = 3.5
      this.voice = ctx.createGain()
      this.voice.gain.value = 0
      this.bellow.connect(this.throat).connect(this.voice).connect(this.bus)
      this.bellow.start()
      for (const hz of [38, 76, 114]) {
        const osc = ctx.createOscillator(),
          amp = ctx.createGain()
        osc.frequency.value = hz
        amp.gain.value = 0
        osc.connect(amp).connect(this.bus)
        osc.start()
        this.rumble.push({ osc, amp })
      }
    }
    const age = view ? view.age + engulfed : t
    const lift = view?.lift ?? 0
    const pulse = 0.5 + 0.5 * Math.cos(5.7 * age + 0.57 * Math.sin(3.1 * age))
    const crush = Math.exp(-engulfed * 5.4) * Number(engulfed > 0)
    const fade = 1 - smooth(clamp(engulfed / 1.1))
    const mass = view ? view.r / 19 : 1
    const volume =
      fade *
      (view
        ? view.fade * (0.16 + 0.47 * clamp(1 - view.range / 375)) + 0.48 * view.shake
        : 0.09 * warning)
    const crack = view?.impact ?? 0
    const roll = volume * (0.47 + 0.76 * pulse ** 4) + 0.5 * crack
    const roar = volume * lift * (0.9 + 0.1 * Math.sin(age * 23))
    const treble = 1 - smooth(clamp(engulfed / 0.25))
    const grit = 0.83 + 0.17 * Math.sin(59 * age + 2.4 * Math.cos(17 * age))
    const amps = [
      roll * 2.6 + crush * 3,
      volume * 0.57 + roar * 1.16 + 1.6 * crack,
      treble * grit * (0.21 * volume + 0.42 * roar + 1.12 * crack),
      treble * grit * (0.027 * volume + 0.14 * roar + 0.26 * crack),
    ]
    const pitch =
      (1.07 - 0.13 * mass) *
      (0.96 + 0.09 * pulse + 0.06 * Math.sin(2.18 * age) + lift * 0.15 - 0.38 * (1 - treble))
    const call = (32 + 21 * crack + 6 * pulse + 1.6 * Math.sin(age * 21)) * (1.17 - mass * 0.18)
    this.bellow.frequency.setTargetAtTime(call * (0.67 + 0.33 * treble), t, 0.025)
    this.throat.frequency.setTargetAtTime(165 + 144 * crack + 94 * lift + 45 * pulse, t, 0.034)
    this.voice.gain.setTargetAtTime(
      (0.04 * roll + 0.19 * roar + 0.15 * crack + 0.3 * crush) * grit,
      t,
      0.036,
    )
    this.tremors.forEach(({ amp, pan, filter }, i) => {
      amp.gain.setTargetAtTime(amps[i], t, 0.046)
      pan.pan.setTargetAtTime((view?.pan ?? 0) * (0.14 + i * 0.24) * treble, t, 0.12)
      filter.frequency.setTargetAtTime([64, 153, 420 + 190 * pulse, 2050][i] * pitch, t, 0.08)
    })
    this.rumble.forEach(({ osc, amp }, i) => {
      osc.frequency.setTargetAtTime([39, 78.8, 116][i] * pitch, t, 0.047)
      amp.gain.setTargetAtTime((roll + crush) * [0.14, 0.072, 0.035][i], t, 0.04)
    })
  }
  // Different transients for heel, breaking crust, grit and fabric.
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
        tone.connect(env).connect(this.bus)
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
      s.connect(b).connect(a).connect(p).connect(this.bus)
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
  ) {
    const { yaw, sprint, exposure } = player
    if (!this.ctx || !this.playing || !this.volume) return
    const time = this.ctx.currentTime
    const gust = windGust * exposure
    const intensity = wind * gust * (1 - 0.42 * night)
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
    const levels = [0.95, 0.32, 0.095, 0.034]
    for (let i = 0; i < 4; i++) {
      const layer = this.winds[i]
      layer.amp.gain.setTargetAtTime(levels[i] * Math.min(1.65, intensity), time, 0.18)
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
