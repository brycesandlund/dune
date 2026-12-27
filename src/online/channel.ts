import { practiceProvider, practiceVoice } from './practice.ts'
import type { Journey } from '../journey.ts'
import {
  decodeFrame,
  PROTOCOL,
  meetings,
  type Meeting,
  type WireFrame,
  STEP_SECONDS,
  type Action,
  type Appearance,
  type Frame,
  type Identity,
  type Input,
  type Journal,
  type Join,
  type Gathering,
  type Ledger,
  type Notice,
  type Packet,
  type Sex,
  type Welcome,
} from './protocol.ts'

type Lobby = {
  look(): { sex: Sex; appearance: Appearance }
  waiting(packet: Gathering, start: () => void, leave: () => void): void
  finish(): Promise<void>
}

export class WorldChanged extends Error {}

// The transport consumes reliable deltas immediately, even when assets
// are loading or rendering has been suspended in a background tab.
export class Channel {
  readonly seed: number
  identity!: Identity
  calendar = 0
  latest!: Frame
  inventory!: Journal
  ledger!: Ledger
  visits: number[] = []
  frames: Frame[] = []
  notices: Notice[] = []
  revision = 0
  epoch = 0
  ended = ''
  nextSeed?: number
  online = false
  received = 0
  seq = 0
  private lobby?: Lobby
  moved = false
  private sex: Sex
  private ws?: WebSocket
  // An automatic retry must never replace a newer tab or start a new life.
  private readonly session = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  private closed = false
  private pending: Action[] = []
  respawning = false
  respawn() {
    if (
      !this.online ||
      this.respawning ||
      !this.latest.self.down ||
      this.visit ||
      this.practice ||
      this.ws?.readyState !== WebSocket.OPEN
    )
      return
    this.respawning = true
    this.pending.length = 0
    this.ws.send(JSON.stringify({ type: 'respawn', id: this.identity.id }))
  }
  private sent = -Infinity
  private retry = 0
  private backoff = 350
  private constructor(seed: number, sex: Sex) {
    this.seed = seed
    this.sex = sex
  }
  provider?: string
  dialogue = false
  conversations = new Map<string, [string, string][]>()
  visit?: Meeting
  practice?: ReturnType<typeof import('../campaign/rehearsal.ts').rehearsal>
  static async visit(name: string, params: URLSearchParams) {
    const visit = meetings.find((k) => k === name)
    if (visit) {
      const r = await fetch('/api/traveller', { cache: 'no-store' })
      if (!r.ok) throw Error('Could not enter the visit.')
      const c = new Channel(7109, 'woman')
      c.visit = visit
      await new Promise<void>((resolve, reject) => c.connect(resolve, reject))
      window.addEventListener('pagehide', () => c.close(), { once: true })
      return c
    }
    const { rehearsal } = await import('../campaign/rehearsal.ts')
    const provider = await practiceProvider()
    const trip = rehearsal(name, params, provider ? practiceVoice : undefined)
    const c = new Channel(trip.seed, 'woman')
    c.practice = trip
    c.accept({
      type: 'joined',
      seed: trip.seed,
      identity: trip.identity,
      provider,
      dialogue: !!provider,
      calendar: trip.calendar,
      frame: trip.start,
    })
    return c
  }
  advance(dt: number) {
    if (!this.practice || !this.online) return
    const f = this.practice.advance(dt)
    if (f) this.receive(f)
    else this.received = performance.now()
    this.notices.push(...this.practice.notes.splice(0))
    if (this.practice.lost()) {
      this.ended = 'You fell in the Trial. Reload to practise again.'
      this.close()
    }
  }
  static async open(seed: number, lobby: Lobby) {
    const c = new Channel(seed, lobby.look().sex)
    c.lobby = lobby
    await new Promise<void>((resolve, reject) => c.connect(resolve, reject))
    window.addEventListener('pagehide', () => c.close(), { once: true })
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload()
    })
    return c
  }
  get run() {
    const { time, self, plane } = this.latest
    const { x, z, yaw, pitch, water, equipped, shield, hooks } = self
    const journey: Journey = {
      equipped,
      tool: self.tool,
      hookPair: this.inventory.hookPair,
      ammo: this.inventory.ammo,
      alarms: this.inventory.alarms,
      flasks: this.inventory.flasks,
      solari: this.inventory.solari,
      fuel: self.fuel,
      ordnance: self.ordnance,
      shield,
      hooks,
      war: this.ledger.war,
      marks: [...this.inventory.marks, ...this.ledger.marks],
      damage: { ...this.ledger.damage },
      releasedAt: this.ledger.releasedAt,
      flight: { x: plane.x, y: plane.y, z: plane.z, yaw: plane.yaw, piloted: plane.piloted },
    }
    return {
      seed: this.seed,
      calendar: this.calendar,
      time,
      x,
      z,
      yaw,
      pitch,
      water,
      journey,
      found: this.inventory.found.slice(),
      explored: this.visits.splice(0),
    }
  }
  private receive(raw: WireFrame) {
    const frame = decodeFrame(raw, this.frames.at(-1))
    if (
      !!this.latest?.paused !== !!frame.paused ||
      !!this.latest?.self.trial !== !!frame.self.trial ||
      !!this.latest?.self.seeker !== !!frame.self.seeker
    )
      this.pending.length = 0
    this.received = performance.now()
    this.nextSeed = frame.nextSeed
    this.latest = frame
    if (frame.inventory) this.inventory = frame.inventory
    if (frame.ledger) this.ledger = frame.ledger
    if (frame.inventory || frame.ledger) this.revision++
    if (frame.visits) for (const key of frame.visits) this.visits.push(key)
    this.frames.push(frame)
    if (this.frames.length > 8) this.frames.shift()
  }
  private accept(packet: Welcome) {
    this.respawning = false
    this.epoch++
    this.online = true
    this.identity = packet.identity
    this.sex = packet.identity.sex
    this.calendar = packet.calendar
    this.dialogue = !!packet.dialogue
    this.provider = packet.provider
    this.conversations = new Map(packet.conversations)
    this.seq = 0
    this.sent = -Infinity
    this.backoff = 350
    this.frames.length = 0
    this.notices.length = 0
    this.visits.length = 0
    this.receive(packet.frame)
  }
  private connect(ready?: () => void, failed?: (e: Error) => void) {
    const url = new URL('/api/world', location.href)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = (this.ws = new WebSocket(url))
    // Guests can wait as long as they like. Only the initial handshake and
    // a host's explicit Start request should time out and unlock the form.
    const expire = () => {
      if (this.closed || ws !== this.ws) return
      if (this.identity) return ws.close()
      this.close()
      failed?.(new Error('The world did not respond. Try joining again.'))
    }
    let timeout = window.setTimeout(expire, 10500)
    let starting = false
    ws.onopen = () => {
      const join: Join = {
        type: 'join',
        protocol: PROTOCOL,
        visit: this.visit,
        seed: this.seed,
        sex: this.sex,
        appearance: this.lobby?.look().appearance,
        confirmLook: this.lobby ? true : undefined,
        session: this.session,
        resume: this.identity?.id,
      }
      ws.send(JSON.stringify(join))
    }
    ws.onmessage = (e) => {
      if (this.closed || ws !== this.ws) return
      const packet = JSON.parse(e.data) as Packet
      if (packet.type === 'gathering') {
        if (starting) return
        clearTimeout(timeout)
        this.lobby?.waiting(
          packet,
          () => {
            if (starting || !packet.host || !this.lobby) return
            starting = true
            timeout = window.setTimeout(expire, 10500)
            if (ws.readyState === WebSocket.OPEN)
              ws.send(JSON.stringify({ type: 'start', ...this.lobby.look() }))
          },
          () => {
            this.close()
            failed?.(new Error(''))
          },
        )
      } else if (packet.type === 'launch') {
        if (starting || !this.lobby) return
        starting = true
        clearTimeout(timeout)
        // An open wardrobe owns its draft until Done or Cancel. Let the
        // player decide while the rest of the group enters the world.
        const lobby = this.lobby
        void lobby.finish().then(() => {
          if (this.closed || ws.readyState !== WebSocket.OPEN) return
          timeout = window.setTimeout(expire, 10500)
          ws.send(JSON.stringify({ type: 'ready', ...lobby.look() }))
        })
      } else if (packet.type === 'joined') {
        this.lobby = undefined
        clearTimeout(timeout)
        if (this.identity && this.identity.id !== packet.identity.id) {
          this.ended = 'Your traveller changed. Return to the world list.'
          this.close()
          return
        }
        this.accept(packet)
        ready?.()
      } else if (packet.type === 'respawned') {
        if (!this.respawning) return
        this.respawning = false
        if (packet.life) {
          this.pending.length = 0
          this.accept(packet.life)
        }
      } else if (packet.type === 'frame') this.receive(packet)
      else if (packet.type === 'regroup') {
        if (!this.identity) {
          this.close()
          return failed?.(new WorldChanged('Your party moved to a new world.'))
        }
        this.moved = !!packet.fresh
        this.ended ||= 'Your party is gathering in the new world.'
        this.nextSeed = packet.nextSeed
        this.close()
      } else if (packet.type === 'error' || packet.type === 'expired') {
        const reason =
          packet.type === 'error'
            ? packet.message
            : packet.trial
              ? 'You fell in the Trial. This life has ended.'
              : 'Your revival window ended.'
        this.nextSeed = packet.type === 'expired' ? packet.nextSeed : undefined
        this.ended = reason
        // After an early death the host may still send the party's next seed.
        // Stop sending input or reconnecting, even if the socket stays open.
        this.online = false
        if (packet.type !== 'expired' || this.nextSeed !== undefined) this.close()
        failed?.(new Error(reason))
      } else {
        if (this.notices.length >= 64) this.notices.shift()
        this.notices.push(packet)
      }
    }
    ws.onclose = () => {
      clearTimeout(timeout)
      if (this.closed || this.ended || ws !== this.ws) return
      this.online = false
      this.pending.length = 0
      if (!this.identity) {
        failed?.(new Error('Could not reach the world. Check your connection and allow cookies.'))
        return
      }
      if (this.visit) {
        this.ended = 'Visit ended. Reload to try again.'
        return
      }
      this.retry = window.setTimeout(() => this.connect(), this.backoff)
      this.backoff = Math.min(4000, this.backoff * 1.7)
    }
  }
  close() {
    this.closed = true
    this.online = false
    clearTimeout(this.retry)
    this.ws?.close()
  }
  menu(open: boolean) {
    // Always send the closing edge, even before a pause frame has arrived.
    if (this.online && this.ws?.readyState === WebSocket.OPEN)
      this.ws.send(JSON.stringify({ type: 'menu', open }))
  }
  setPaused(paused: boolean) {
    if (this.online && this.latest.canPause && this.ws?.readyState === WebSocket.OPEN)
      this.ws.send(JSON.stringify({ type: 'pause', paused }))
  }
  act = (action: Action) => {
    if (this.online && !this.latest.paused && this.pending.length < 8) this.pending.push(action)
  }
  input(mask: number, yaw: number, pitch: number, now: number, aboard = false, arena = false) {
    if (this.latest.paused || this.respawning || arena !== !!this.latest.self.trial) return
    const ws = this.ws
    if (
      !this.online ||
      (!this.practice && (ws?.readyState !== WebSocket.OPEN || ws.bufferedAmount > 16384))
    )
      return
    const delay = now - this.sent
    if (delay < STEP_SECONDS * 1000 - 1 && !this.pending.length) return
    const packet: Input = { type: 'input', seq: ++this.seq, mask, yaw, pitch }
    if (this.latest.self.seeker) packet.remote = true
    if (arena) packet.arena = true
    if (aboard) packet.aboard = true
    if (this.pending.length) packet.actions = this.pending.splice(0, 4)
    this.sent = now
    if (this.practice) this.practice.input(packet)
    else ws!.send(JSON.stringify(packet))
    return packet
  }
}
