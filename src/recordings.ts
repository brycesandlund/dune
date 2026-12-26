// Decode each stem once, sharing immutable sample data across independent
// playheads. Synthesis continues if a file cannot be decoded or is offline.
export class Recordings {
  private readonly clips = new Map<string, Promise<AudioBuffer | undefined>>()

  private load(ctx: AudioContext, name: string) {
    let clip = this.clips.get(name)
    if (!clip) {
      clip = fetch('/audio/' + name + '.wav')
        .then(async (r) => (r.ok ? ctx.decodeAudioData(await r.arrayBuffer()) : undefined))
        .catch(() => undefined)
      this.clips.set(name, clip)
    }
    return clip
  }

  private shots = new Map<string, AudioBuffer>()
  prepareShots(ctx: AudioContext) {
    if (typeof ctx.decodeAudioData !== 'function') return
    for (const gun of ['maula', 'lasgun', 'launcher', 'cutter']) {
      void this.load(ctx, gun).then((buffer) => {
        if (buffer) this.shots.set(gun, buffer)
      })
    }
  }
  // Schedule on the same sample clock as the mechanical and electrical
  // transients. A late fetch never fires a second shot after the fact.
  discharge(ctx: AudioContext, out: AudioNode, gun: string, at: number, distance: number, gain: number) {
    const clip = this.shots.get(gun)
    if (!clip || gain < 0.017) return
    const source = ctx.createBufferSource()
    source.buffer = clip
    source.playbackRate.value = (gun === 'maula' ? 0.93 : 1) * (0.94 + Math.random() * 0.105)
    const air = ctx.createBiquadFilter()
    air.type = 'lowpass'
    air.frequency.value = 940 + 16200 / (1 + distance / 58)
    air.Q.value = -1
    const level = ctx.createGain()
    level.gain.value = gain * (gun === 'maula' ? 1.58 : gun === 'lasgun' ? 1.23 : 1.04)
    source.connect(air).connect(level).connect(out)
    source.start(at)
    // Short canyon return on near shots, kept out of distant barrages.
    if (distance < 46) {
      const bounce = ctx.createBufferSource()
      bounce.buffer = clip
      bounce.playbackRate.value = source.playbackRate.value * 0.87
      const echo = ctx.createBiquadFilter()
      echo.type = 'lowpass'
      echo.frequency.value = 980
      const hush = ctx.createGain()
      hush.gain.value = gain * 0.19
      bounce.connect(echo).connect(hush).connect(out)
      bounce.start(at + 0.125 + 0.07 * Math.random())
    }
  }
  async pickup(ctx: AudioContext, out: AudioNode, name: 'flask' | 'clasp') {
    const start = ctx.currentTime
    const clip = await this.load(ctx, name)
    // A late response shouldn't make an unrelated action sound like a pickup.
    if (!clip || ctx.currentTime - start > 0.32) return
    const src = ctx.createBufferSource()
    src.buffer = clip
    src.playbackRate.value = 0.965 + Math.random() * 0.07
    const level = ctx.createGain()
    level.gain.value = name === 'flask' ? 0.58 : 0.47
    src.connect(level).connect(out)
    src.start(ctx.currentTime)
  }

  async charge(ctx: AudioContext, out: AudioNode, gain: number, bearing: number) {
    const start = ctx.currentTime
    const buffer = await this.load(ctx, 'charge')
    if (!buffer || ctx.currentTime - start > 0.75) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = 0.9 + Math.random() * 0.15
    const level = ctx.createGain()
    level.gain.value = 2.1 * gain
    const direction = ctx.createStereoPanner()
    direction.pan.value = bearing
    const air = ctx.createBiquadFilter()
    air.type = 'lowpass'
    air.frequency.value = 1000 + 5900 * gain
    source.connect(air).connect(level).connect(direction).connect(out)
    source.start()
  }
  async applause(ctx: AudioContext, out: AudioNode, power: number) {
    const start = ctx.currentTime
    const buffer = await this.load(ctx, 'acclaim')
    if (!buffer || ctx.currentTime - start > 0.5) return
    const s = ctx.createBufferSource()
    s.buffer = buffer
    s.playbackRate.value = 0.91 + Math.random() * 0.1
    const level = ctx.createGain()
    level.gain.value = power
    s.connect(level).connect(out)
    s.start()
  }
  loop(
    ctx: AudioContext,
    name: 'shear' | 'front' | 'crawler' | 'court' | 'rigging' | 'terraces',
    out: AudioNode,
  ) {
    const level = ctx.createGain()
    const pan = ctx.createStereoPanner()
    const low = ctx.createBiquadFilter()
    level.gain.value = 0
    low.type = 'lowpass'
    low.Q.value = -3
    low.connect(level).connect(pan).connect(out)
    let source: AudioBufferSourceNode | undefined
    let released = false
    let speed = 1
    if (typeof ctx.decodeAudioData === 'function') {
      void this.load(ctx, name).then((buffer) => {
        if (!buffer || released) return
        source = ctx.createBufferSource()
        source.buffer = buffer
        source.loop = true
        source.playbackRate.value = speed
        const onset = ctx.createGain()
        onset.gain.value = 0
        onset.gain.setTargetAtTime(1, ctx.currentTime, 0.17)
        source.connect(onset).connect(low)
        source.start(ctx.currentTime, Math.random() * buffer.duration)
      })
    }
    return {
      set(gain: number, rate: number, cutoff: number, bearing = 0) {
        const t = ctx.currentTime
        speed = rate
        source?.playbackRate.setTargetAtTime(speed, t, 0.09)
        level.gain.setTargetAtTime(gain, t, 0.075)
        pan.pan.setTargetAtTime(bearing, t, 0.06)
        low.frequency.setTargetAtTime(cutoff, t, 0.09)
      },
      stop() {
        released = true
        const t = ctx.currentTime
        level.gain.setTargetAtTime(0, t, 0.04)
        source?.stop(t + 0.36)
      },
    }
  }
}
