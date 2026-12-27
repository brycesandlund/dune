const opening = '/api/music/lobby'
const now = () => performance.now() / 1000
const overlap = 0.02

type Part = { from: number; to: number; skip: number }
type Loop = { duration: number; stride: number; parts: Part[] }
type Block = { at: number; end: number; part: Part; last: boolean }
type Job = { end: number; abort: AbortController; source?: AudioBufferSourceNode }

// All clients decode the same byte ranges. Starting inside a decoded block
// avoids approximating a time as a byte offset in a variable-rate MP3.
export function blockAt(loop: Loop, elapsed: number): Block {
  const { duration, stride, parts } = loop
  const cycle = Math.floor(elapsed / duration) * duration
  const i = Math.min(parts.length - 1, Math.floor(Math.max(0, elapsed - cycle) / stride))
  const last = i === parts.length - 1
  return {
    at: cycle + i * stride,
    end: cycle + (last ? duration : (i + 1) * stride),
    part: parts[i],
    last,
  }
}

// Express the host's loop origin on the audio output clock. A phone and
// a desktop need not have matching system clocks or output latency.
function outputOffset(ctx: AudioContext) {
  const stamp = ctx.getOutputTimestamp?.()
  if (
    stamp?.contextTime &&
    stamp.performanceTime &&
    Math.abs(now() - stamp.performanceTime / 1000) < 0.1
  )
    return stamp.contextTime - stamp.performanceTime / 1000
}
function audioOrigin(ctx: AudioContext, origin: number) {
  const offset =
    outputOffset(ctx) ?? ctx.currentTime - now() - (ctx.outputLatency || 0) - (ctx.baseLatency || 0)
  return origin + offset
}

export function lobbyMusic(button: HTMLButtonElement, level: number) {
  const events = new AbortController()
  const opts = { signal: events.signal }
  const label = button.querySelector('span')!
  let enabled = level > 0
  let ctx: AudioContext | undefined
  let master: GainNode | undefined
  let loop: Loop | undefined
  let origin = 0
  let epoch: number | undefined
  let checking = false
  const jobs = new Map<number, Job>()
  const audible = () => enabled && !events.signal.aborted && !document.hidden
  const running = () => audible() && ctx?.state === 'running'
  function reflect() {
    const active = running()
    button.ariaLabel = active ? 'Mute lobby music' : 'Play lobby music'
    button.setAttribute('aria-pressed', String(active))
    label.textContent = active ? 'Music on' : 'Play music'
  }

  // At most the current block and its successor are needed. Let a slow
  // fetch finish before calculating where in the audio to start.
  async function queue({ at, end, part, last }: Block, audio: AudioContext, bus: GainNode) {
    if (jobs.has(at)) return
    const job: Job = { end, abort: new AbortController() }
    jobs.set(at, job)
    try {
      const reply = await fetch(opening, {
        headers: { Range: 'bytes=' + part.from + '-' + part.to },
        signal: AbortSignal.any([job.abort.signal, AbortSignal.timeout(8000)]),
      })
      if (reply.status !== 206) throw Error('No music range')
      const buffer = await audio.decodeAudioData(await reply.arrayBuffer())
      // Some devices report zero output latency until the first few
      // render callbacks. Use a live timestamp to anchor the whole loop.
      if (epoch === undefined && typeof audio.getOutputTimestamp === 'function') {
        const until = now() + 0.18
        while (
          !job.abort.signal.aborted &&
          running() &&
          now() < until &&
          outputOffset(audio) === undefined
        )
          await new Promise((resolve) => window.setTimeout(resolve, 15))
      }
      if (job.abort.signal.aborted || !running()) return
      epoch ??= audioOrigin(audio, origin)
      const start = epoch + at
      const when = Math.max(start, audio.currentTime + 0.025)
      const until = epoch + end
      if (until - when < 2 * overlap) return
      const envelope = audio.createGain()
      // Consecutive ranges overlap on the same samples. Fade the end of
      // the title to silence instead when returning to the first bar.
      envelope.gain.setValueAtTime(0, when)
      envelope.gain.linearRampToValueAtTime(1, when + overlap)
      envelope.gain.setValueAtTime(1, last ? until - overlap : until)
      const stop = last ? until : until + overlap
      envelope.gain.linearRampToValueAtTime(0, stop)
      const source = audio.createBufferSource()
      source.buffer = buffer
      source.connect(envelope).connect(bus)
      source.start(when, part.skip + when - start, stop - when)
      job.source = source
    } catch {
      // A transient interruption shouldn't prevent joining or leave a
      // stale block queued after the network recovers.
      if (!job.abort.signal.aborted) jobs.delete(at)
    }
  }
  function clear() {
    for (const job of jobs.values()) {
      job.abort.abort()
      job.source?.stop()
    }
    jobs.clear()
    epoch = undefined
  }
  function pump() {
    if (!ctx || !master || !loop || !running()) return
    if (epoch !== undefined && Math.abs(epoch - audioOrigin(ctx, origin)) > 0.09) clear()
    const elapsed = now() - origin
    for (const [at, job] of jobs) {
      if (job.end + 0.2 < elapsed) {
        job.abort.abort()
        jobs.delete(at)
      }
    }
    const block = blockAt(loop, elapsed + 0.07)
    void queue(block, ctx, master)
    if (block.end - elapsed < 2.5) void queue(blockAt(loop, block.end + 0.001), ctx, master)
  }
  function attempt() {
    if (!audible() || button.hidden) return
    if (!ctx) {
      try {
        ctx = new AudioContext()
      } catch {
        button.hidden = true
        return
      }
      master = ctx.createGain()
      master.gain.value = level || 0.32
      master.connect(ctx.destination)
      ctx.addEventListener(
        'statechange',
        () => {
          if (!running()) clear()
          reflect()
          pump()
        },
        opts,
      )
    }
    if (!loop) void calibrate()
    if (ctx.state !== 'running') void ctx.resume().catch(reflect)
    reflect()
    pump()
  }
  function pause() {
    clear()
    if (ctx?.state === 'running')
      void ctx.suspend().then(() => {
        if (audible()) attempt()
      }, reflect)
    reflect()
  }
  async function calibrate() {
    if (checking || events.signal.aborted || document.hidden) return
    checking = true
    const sent = now()
    try {
      const res = await fetch(opening, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.any([events.signal, AbortSignal.timeout(4000)]),
      })
      if (!res.ok || !res.headers.get('content-type')?.startsWith('application/json')) {
        void res.body?.cancel()
        if (!loop && (res.ok || res.status === 404 || res.status === 416)) {
          enabled = false
          button.hidden = true
          pause()
        }
        return
      }
      const data: Loop & { elapsed: number; processing: number } = await res.json()
      const received = now()
      // Timestamp at the response, excluding time spent indexing the
      // title on a cold host. An occasional slow probe can be ignored.
      const transit = Math.max(0, received - sent - data.processing)
      if (events.signal.aborted || (loop && transit > 0.2)) return
      origin = received - transit / 2 - data.elapsed
      loop = data
      attempt()
    } catch {
      // Music is optional. A later clock probe retries the connection.
    } finally {
      checking = false
    }
  }

  button.hidden = false
  button.addEventListener(
    'click',
    () => {
      enabled = !running()
      if (enabled) {
        attempt()
        void calibrate()
      } else pause()
    },
    opts,
  )
  const unlock = (e: Event) => {
    if (!button.contains(e.target as Node) && !running()) attempt()
  }
  for (const type of ['pointerdown', 'keydown', 'click']) document.addEventListener(type, unlock, opts)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause()
      else if (enabled) {
        attempt()
        void calibrate()
      }
    },
    opts,
  )
  const schedule = window.setInterval(pump, 500)
  const refresh = window.setInterval(() => {
    if (enabled && !button.hidden) void calibrate()
  }, 30000)
  void calibrate()
  return {
    stop() {
      events.abort()
      window.clearInterval(schedule)
      window.clearInterval(refresh)
      for (const job of jobs.values()) job.abort.abort()
      const audio = ctx
      if (!audio) return
      if (audio.state === 'running' && master) {
        master.gain.setValueAtTime(master.gain.value, audio.currentTime)
        master.gain.linearRampToValueAtTime(0, audio.currentTime + 1.3)
        window.setTimeout(() => void audio.close(), 1350)
      } else void audio.close()
    },
  }
}
