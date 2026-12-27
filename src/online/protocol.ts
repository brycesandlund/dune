import type { Lesson } from '../people/lessons.ts'
import type { Weapon } from '../arms.ts'
import type { Charge } from '../worm.ts'
import type { Airframe } from '../flight.ts'
import type { Defeat, HandTool, HandItem } from '../journey.ts'
import type { Flash, Missile } from '../combat.ts'
import type { Target } from '../strikes.ts'
import type { Direction } from '../cycle.ts'

// Units on the wire are metres, radians, and seconds. Grace and revival
// use the server wall clock in milliseconds, never the desert calendar.
export const STEP_SECONDS = 1 / 25
export const FRAME_TICKS = 2
export const PLAYBACK_DELAY = 0.113
export const HOLD_MS = 350
export const CAPACITY = 16
export const GRACE_MS = 30_000
export const REVIVE_MS = 30 * 60_000
export const HEARING = 45
export const REACH = 3
export const RESUPPLY = 300
export const BEACON_SECONDS = 90
export const MAX_SEED = 0xffffffff
export const controls = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'ShiftLeft', 'KeyX', 'Space'] as const
export function buttons(keys: Set<string>) {
  let mask = 0
  for (const [i, key] of controls.entries()) if (keys.has(key)) mask |= 1 << i
  if (keys.has('ControlLeft')) mask |= 16
  if (keys.has('ShiftRight')) mask |= 32
  return mask
}
export function unpack(mask: number) {
  const keys = new Set<string>()
  for (const [i, key] of controls.entries()) if (mask & (1 << i)) keys.add(key)
  return keys
}
export const rackId = (p: { x: number; z: number }) => 's' + Math.round(p.x) + ',' + Math.round(p.z)
export type Sex = 'man' | 'woman'
export type Identity = { id: string; name: string; sex: Sex; outfit: number }
export type Appearance = { outfit: number } & (
  { name: string; nameCode?: never } | { nameCode: number; name?: never }
)
export type Entry = Identity & { seed: number; down: boolean; left: number }
export type Profile = { current: number; worlds: Entry[]; stage?: 'gathering' | 'live' }
export const meetings = ['nima', 'elya', 'hadir', 'varro', 'sura', 'ordan'] as const
export type Meeting = (typeof meetings)[number]
// A previous tab can reconnect after a host restart. Check before loading
// a life so players always have the matching resource HUD and controls.
// Bump when changing generated locations too. Pickup IDs can survive a map change.
export const PROTOCOL = 15
export type Join = {
  type: 'join'
  protocol: typeof PROTOCOL
  visit?: Meeting
  seed: number
  sex: Sex
  appearance?: Appearance
  confirmLook?: boolean
  session?: string
  resume?: string
}
export type Action =
  | {
      kind:
        | 'jump'
        | 'rise'
        | 'mount'
        | 'shield'
        | 'refill'
        | 'drink'
        | 'float'
        | 'burner'
        | 'beacon'
        | 'seeker'
        | 'sting'
        | 'recall'
        | 'signal'
    }
  | { kind: 'buy'; id: string; item: import('../market.ts').Ware }
  | { kind: 'share'; id: string; gift: 'water' | 'flask' }
  | { kind: 'pin'; scene: import('../spice.ts').Glimpse }
  | { kind: 'cycle' }
  | { kind: 'punch' }
  | { kind: 'drop'; item: HandItem }
  | { kind: 'thumper'; diameter: number }
  | { kind: 'reload'; rocket?: boolean }
  | { kind: 'fire'; stab?: boolean; rocket?: boolean }
  | { kind: 'revive' | 'take' | 'extract' | 'eat'; id: string }
  | { kind: 'silence'; turn: number }
  | { kind: 'talk'; id: string; line: string; turn: number }
  | { kind: 'strike'; target: Target }
  | { kind: 'say'; line: string }
export type Input = {
  type: 'input'
  seq: number
  // A mount can rotate underneath the player. While aboard, transmit only
  // changes in look relative to that motion. On foot angles are absolute.
  remote?: boolean
  aboard?: boolean
  arena?: boolean
  mask: number
  yaw: number
  pitch: number
  actions?: Action[]
}
export type Cause = Defeat | 'worm' | 'thirst'
export type Down = { cause: Cause; left: number }
export type Pose = Direction & {
  yaw: number
  pitch: number
  vx: number
  vz: number
  phase: number
  stance: number
  airborne: boolean
  mounted: boolean
}
export type Self = Pose & {
  seeker?: import('../seeker.ts').Seeker
  linkReady?: number
  trial?: import('../trial/duel.ts').Trial
  ack: number
  rescue?: string
  share?: { id: string; name: string; water: number; flasks: number }[]
  meal?: import('../spice.ts').Meal
  sight?: import('../campaign/state.ts').Sight
  floating?: boolean
  fuel?: number
  reloading?: import('../stores.ts').Reload
  ordnance?: import('../stores.ts').Armory
  vy: number
  climbing?: boolean
  footing?: object
  water: number
  rate: number
  sunlight: number
  injury: number
  cooldown: number
  attack: number
  stab: boolean
  punching?: boolean
  hit: number
  shield: boolean
  equipped?: Weapon
  tool?: HandTool
  hooks?: boolean
  down?: Down
  engulf?: { worm: number; at: number; duration: number }
  riding?: number
}
export type Other = Pose & {
  climbing?: boolean
  id: string
  name: string
  sex: Sex
  outfit: number
  suited: boolean
  hooks?: boolean
  shield: boolean
  equipped?: Weapon
  tool?: HandTool
  down: boolean
  slip?: object
  firing: number
  punching?: boolean
}
export type Ship = Airframe & {
  driver?: string
  crew?: (string | null)[]
  waypoint?: Direction & { until: number }
  serviceAt?: number
  bank: number
  pitch: number
  above: number
  power: number
  blades: number
  climb: number
  threat: number
}
export type Approach = Charge & { id: number }
export type Actor = [
  id: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  speed: number,
  stride: number,
  gaze: number,
  pitch: number,
  aiming: number,
  hp: number,
  fall: number,
  hurt: number,
  // Bits 0–3 mean disarmed, charging, hostile to this observer and blade drawn.
  // The upper nibble carries the remaining strike animation (0–15).
  combatFlags: number,
  footing?: object,
]
export type Effects = Flash & { id: number }
export type Journal = {
  sights?: import('../visionMap.ts').Sight[]
  solari?: number
  alarms?: import('../people/alarm.ts').Alarms
  ammo?: import('../stores.ts').Armory
  flasks?: number
  marks: string[]
  found: string[]
  hookPair?: boolean
}
export type Beacon = Pick<Identity, 'id' | 'name'> & Direction
export type BeaconSignal = Beacon & { until: number }
export type Ledger = {
  beacons: Beacon[]
  signals: BeaconSignal[]
  war: import('../campaign/state.ts').War
  marks: string[]
  damage: Record<string, number>
  releasedAt?: number
  fieldLife: import('../campaign/fieldLife.ts').FieldState
  provisions: number
  drops: import('../drops.ts').Drop[]
  spent: string[]
}
export type SharedScore = {
  scene: import('../music/cues.ts').Scene
  index: number
  serial: number
  position: number
  lead?: number
}
export type Frame = {
  travelRate?: number
  paused?: boolean
  menuPaused?: boolean
  canPause?: boolean
  score?: SharedScore
  type: 'frame'
  time: number
  nextSeed?: number
  self: Self
  players: Other[]
  seekers?: import('../seeker.ts').PublicSeeker[]
  actors: Actor[]
  worms: Approach[]
  scour: number[]
  pressure: number
  plane: Ship
  airfield: Ship[]
  flashes: Effects[]
  rockets: Missile[]
  // Ordered changes to the world ledger and private inventory are sent
  // only when needed. Joining always includes both and the complete route.
  ledger?: Ledger
  inventory?: Journal
  visits?: number[]
}
// A number in either roster reuses that row from the preceding delivered
// frame. The full roster order still goes on the wire, so departures and
// changes of visibility need no separate messages. A new socket always
// starts with complete rows.
export type PackedOther = [
  id: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  vx: number,
  vz: number,
  phase: number,
  stance: number,
  firing: number,
  flags: number,
  outfit: number,
  name: string,
  equipped?: Weapon | null,
  slip?: object,
]
export type PackedApproach = [
  id: number,
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  speed: number,
  age: number,
  remaining: number,
  dive: number,
  flags: number,
  runout: number,
  hooks?: Charge['hooks'],
]
export type WireFrame = Omit<Frame, 'players' | 'actors' | 'worms'> & {
  worms: PackedApproach[]
  players: (PackedOther | number)[]
  actors: (Actor | number)[]
}
const q = (n: number) => Math.round(n * 1000) / 1000
export function packOther(p: Other): PackedOther {
  const flags =
    +(p.sex === 'woman') |
    (+p.suited << 1) |
    (+p.shield << 2) |
    (+!!p.hooks << 3) |
    (+p.down << 4) |
    (+p.mounted << 5) |
    (+p.airborne << 6) |
    (+(p.tool === 'extractor') << 7) |
    (+(p.tool === 'burner') << 8) |
    (+(p.tool === 'scope') << 9) |
    (+(p.tool === 'thumper') << 10) |
    (+(p.tool === 'beacon') << 11) |
    (+(p.tool === 'seeker') << 12) |
    (+!!p.punching << 13) |
    (+!!p.climbing << 14)
  const row: PackedOther = [
    p.id,
    q(p.x),
    q(p.y),
    q(p.z),
    q(p.yaw),
    q(p.pitch),
    q(p.vx),
    q(p.vz),
    q(p.phase),
    q(p.stance),
    q(p.firing),
    flags,
    p.outfit,
    p.name,
  ]
  if (p.equipped || p.slip) row.push(p.equipped ?? null)
  if (p.slip) row.push(p.slip)
  return row
}
function unpackOther(row: PackedOther): Other {
  const [id, x, y, z, yaw, pitch, vx, vz, phase, stance, firing, f, outfit, name, equipped, slip] = row
  return {
    id,
    name,
    x,
    y,
    z,
    yaw,
    pitch,
    vx,
    vz,
    phase,
    stance,
    firing,
    punching: !!(f & 8192),
    climbing: !!(f & 16384),
    outfit,
    equipped: equipped ?? undefined,
    slip,
    sex: f & 1 ? 'woman' : 'man',
    suited: !!(f & 2),
    shield: !!(f & 4),
    hooks: !!(f & 8),
    tool:
      f & 128
        ? 'extractor'
        : f & 256
          ? 'burner'
          : f & 512
            ? 'scope'
            : f & 1024
              ? 'thumper'
              : f & 2048
                ? 'beacon'
                : f & 4096
                  ? 'seeker'
                  : undefined,
    down: !!(f & 16),
    mounted: !!(f & 32),
    airborne: !!(f & 64),
  }
}
// Steering schedules stay on the host. Preserve bearing to seven decimal
// places so the predicted rim doesn't slide metres at long range.
export function packApproach(w: Charge, id: number): PackedApproach {
  const flags = +w.locked | (+!!w.below << 1) | (+!!w.thumper << 2) | (+!!w.harvest << 3)
  const row: PackedApproach = [
    id,
    q(w.x),
    q(w.z),
    Math.round(w.dx * 1e7) / 1e7,
    Math.round(w.dz * 1e7) / 1e7,
    q(w.radius),
    q(w.speed),
    q(w.age),
    q(w.remaining),
    q(w.dive),
    flags,
    q(w.runout ?? 0),
  ]
  if (w.hooks) row.push({ ...w.hooks })
  return row
}
function unpackApproach(row: PackedApproach): Approach {
  const [id, x, z, dx, dz, radius, speed, age, remaining, dive, flags, runout, hooks] = row
  return {
    id,
    x,
    z,
    dx,
    dz,
    radius,
    speed,
    age,
    remaining,
    dive,
    runout,
    hooks,
    locked: !!(flags & 1),
    below: !!(flags & 2),
    thumper: !!(flags & 4),
    harvest: !!(flags & 8),
  }
}

export function decodeFrame(frame: WireFrame, previous?: Frame): Frame {
  return {
    ...frame,
    worms: frame.worms.map(unpackApproach),
    players: frame.players.map((p) => (typeof p === 'number' ? previous!.players[p] : unpackOther(p))),
    actors: frame.actors.map((a) => (typeof a === 'number' ? previous!.actors[a] : a)),
  }
}

export type Welcome = {
  type: 'joined'
  seed: number
  identity: Identity
  calendar: number
  frame: WireFrame
  dialogue?: boolean
  provider?: string
  conversations?: [string, [string, string][]][]
}
export type Notice =
  | { type: 'vision'; vision: import('../spice.ts').Vision }
  | { type: 'reply'; turn: number; response: Lesson }
  | { type: 'note'; text: string }
  | { type: 'chat'; name: string; text: string }
  | { type: 'relay'; target: Target }
  | { type: 'pickup'; water: boolean }
  | { type: 'expired'; trial?: boolean; nextSeed?: number }
  | { type: 'error'; message: string }
export type Gathering = { type: 'gathering'; count: number; host: boolean }
export type Packet =
  | Welcome
  | { type: 'respawned'; life?: Welcome }
  | WireFrame
  | Notice
  | Gathering
  | { type: 'launch' }
  | { type: 'regroup'; nextSeed: number; fresh?: boolean }
