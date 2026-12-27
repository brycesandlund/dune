import { Person, yawDelta, type Point } from './people/patrol.ts'
import { burrows, city } from './landmarks.ts'
import { cover, distance, toward, type Battle, type Walker } from './combat.ts'
import type { Direction } from './cycle.ts'
import { award } from './journey.ts'
import { clamp } from './geography.ts'

// Optional field visits. A battle never starts in a saved run.
export const fronts = {
  gate: { x: city.x + 447, z: city.z, yaw: Math.PI / 2, pitch: 0.096, name: 'East gate' },
  pass: { x: burrows[0].x, z: burrows[0].z - 117, yaw: Math.PI, pitch: 0.098, name: 'Canyon mouth' },
}
export type Front = keyof typeof fronts
export class Defence {
  readonly front: Front
  readonly air: Point & { active: boolean }
  readonly battle: Battle
  readonly allies: Person[] = []
  readonly attackers: Person[] = []
  private wave = 0
  private salvo = 0
  private clock = 0
  private contest = 0
  private count = 0
  joined = false
  state: 'waiting' | 'holding' | 'won' | 'overrun' = 'waiting'
  constructor(front: Front, battle: Battle) {
    this.front = front
    this.battle = battle
    this.air = { ...this.point(174, 13), active: false }
    this.recruit(0, 0.3, 2.62)
    this.recruit(1, -2.74, 5.18)
    this.recruit(2, 2.72, 6.19)
    const { j } = battle
    for (const w of ['lasgun', 'sword', 'launcher', 'shield']) award(j, w)
    j.equipped = 'lasgun'
  }
  private get canyon() {
    return this.front === 'pass'
  }
  private point(forward: number, side: number) {
    const { x, z } = fronts[this.front]
    return this.canyon ? { x: x - side, z: z - forward } : { x: x + forward, z: z - side }
  }
  private spawn(id: string, variant: number, position: Point, enemy: boolean) {
    const post = {
      id,
      ...position,
      variant,
      yaw: fronts[this.front].yaw + Math.PI,
      role: enemy ? ('guard' as const) : ('scout' as const),
      weapon: enemy && variant === 1 ? ('maula' as const) : ('lasgun' as const),
      route: [],
    }
    const p = new Person(post)
    p.duty = { pace: enemy ? 3.21 + variant * 0.41 : 2.89 }
    p.cooldown = 0.62 + (++this.count % 5) * 0.306
    p.y = this.battle.world.sample(p.x, p.z) - 0.03
    this.battle.world.people.set(id, p)
    return p
  }
  private recruit(i: number, side: number, forward: number) {
    this.allies.push(this.spawn('watch/' + i, i, this.point(forward, side), false))
  }
  enlist(person: Person, line: string) {
    if (!this.allies.includes(person) || this.state !== 'waiting') return
    if (
      !/\b(stand|join|hold|fight|defend|protect|help|recruit|support|with me|aid|rally|yes|battle|let.s go|cover)\b/i.test(
        line,
      ) ||
      /\b(no|don.t|never|not)\b/i.test(line)
    )
      return 'Our families are beyond this line. Ask us to hold it with you.'
    this.begin(true)
    return 'We stand together. I will take the centre. Watch the flanks and keep them clear of the lights.'
  }
  begin(withWatch: boolean) {
    if (this.state !== 'waiting') return
    this.state = 'holding'
    this.joined = withWatch
    this.air.active = true
    for (const [i, p] of this.allies.entries()) {
      const side = [-1, 1, 1][i] * [2.79, 2.58, 1.26][i]
      p.duty!.destination = withWatch ? this.point([8, 14, 4][i], side) : this.point(-32, side)
      p.duty!.pace = 4
    }
    this.advance()
  }
  private advance() {
    // Stagger the column so each soldier gets a clear sightline as they
    // emerge from behind the rampart or climb over the outer lip.
    const offset = this.wave++ === 0 ? -1 : 1
    const lanes = this.canyon ? [-2.31, 0.73, 2.51, -0.89] : [-13, 4, 14, -5]
    for (const [i, lane] of lanes.entries()) {
      const approach = (this.canyon ? 74 : 82) + i * 7
      const p = this.spawn(
        'assault/' + this.wave + '/' + i,
        (this.wave + i) % 2,
        this.point(approach, offset * lane),
        true,
      )
      p.duty!.destination = this.point(0, offset * lane * 0.47)
      this.attackers.push(p)
    }
  }
  private defend(p: Person, targets: Direction[], dt: number) {
    const job = p.duty!
    if (p.hp <= 0 || p.footing.down) return
    const from = { x: p.x, y: p.y + 1.472, z: p.z }
    const reach = p.local ? (this.canyon ? 60 : 52) : p.post.weapon === 'lasgun' ? 72 : 38
    let nearest = reach
    let target: Direction | undefined
    let aim = from
    for (const other of targets) {
      if (other instanceof Person && other.hp <= 0) continue
      const d = distance(p, other)
      if (d >= nearest) continue
      const chest =
        other instanceof Person
          ? other.target(1.22)
          : {
              x: other.x,
              y: other.y + ('eye' in other ? (other as Walker).eye * 0.69 : 1.22),
              z: other.z,
            }
      const span = distance(from, chest)
      if (cover(this.battle.world, from, toward(from, chest), span) < span - 0.12) continue
      target = other
      aim = chest
      nearest = d
    }
    job.aim = target
    // The optional gate exercise uses scripted lanes. Override the lane
    // only while pursuing a traveller whose shield has deflected a shot.
    const shielded = target && !(target instanceof Person) && this.battle.j.shield
    if (p.drewBlade && !shielded && nearest > 2.05) p.drewBlade = false
    job.intercept = p.drewBlade && shielded && !p.disarmed && !p.order ? target : undefined
    if (job.intercept && nearest >= 2.05) return
    p.aiming += (Number(!!target) - p.aiming) * (1 - Math.exp(-dt * 6))
    if (!target || p.stunned > 0 || p.cooldown > 0 || p.order || p.disarmed) return
    const turn = yawDelta(Math.atan2(target.x - p.x, target.z - p.z), p.yaw)
    if (Math.abs(turn) > 1.16) return
    const close = nearest < 2.05
    const phase = ++this.salvo * 14.24 + p.post.x * 1.51
    const hit = close || Math.sin(phase) < (p.local ? 0.64 : 0.57) - nearest * 0.009
    p.cooldown = 1.21 + 0.17 * Math.cos(phase)
    if (close) {
      p.drewBlade = true
      p.strike = 1
    }
    const lateral = hit ? 0 : Math.sin(phase * 1.6) * 2.49
    const to = {
      x: aim.x + lateral * Math.cos(p.yaw),
      y: hit ? aim.y : target.y + 0.19,
      z: aim.z - lateral * Math.sin(p.yaw),
    }
    if (this.battle.incoming(p.held, from, to, 0.185, hit)) {
      if (target instanceof Person) {
        target.hp -= close ? 0.61 : p.local ? 0.32 : 0.24
        if (target.hp <= 0) this.battle.world.loot?.(target)
        target.hurt = 0.3
      } else {
        this.battle.wound(close ? 0.37 : 0.139, target, close, this.battle.j.shield, from)
        if (shielded && !p.dropped) p.drewBlade = true
      }
    }
  }
  step(dt: number, player: Walker) {
    if (dt <= 0 || this.state !== 'holding' || this.battle.j.defeat) return
    this.clock += dt
    if (this.wave === 1 && this.clock > 17) this.advance()
    const foes = this.attackers.filter((p) => p.hp > 0 && !p.disarmed)
    const friends = this.joined ? this.allies.filter((p) => p.hp > 0) : []
    const targets: Direction[] = [...friends, player]
    for (const p of foes) this.defend(p, targets, dt)
    for (const p of friends) this.defend(p, foes, dt)
    const line = fronts[this.front]
    const realThreat = foes.some(
      (p) => p.hp > 0 && !p.order && !p.disarmed && Math.hypot(p.x - line.x, p.z - line.z) < 9,
    )
    this.contest = clamp(this.contest + dt * (realThreat ? 1 : -1.65), 0, 7)
    if (this.contest >= 7) this.state = 'overrun'
    else if (!foes.length && this.wave === 2) this.state = 'won'
    if (this.state !== 'holding') {
      this.air.active = false
      for (const p of [...this.attackers, ...this.allies]) {
        p.aiming = 0
        p.duty!.aim = undefined
        p.duty!.intercept = undefined
        p.duty!.destination = undefined
      }
    }
  }
  status() {
    const name = fronts[this.front].name
    if (this.state === 'waiting') return 'E  ·  Rally the watch    /    R  ·  Fight alone'
    if (this.state === 'won') return name + ' held    /    R  ·  Replay'
    if (this.state === 'overrun') return name + ' lost    /    R  ·  Retry'
    if (this.contest > 0.05) return 'Clear the line    ·    ' + Math.ceil(7 - this.contest) + ' s'
    const alive = this.attackers.filter((p) => p.hp > 0 && !p.disarmed).length
    return (
      name +
      '    /    ' +
      (alive ? alive + ' approaching' : 'Reinforcements inbound') +
      (this.joined ? '   ·   ' + this.allies.filter((p) => p.hp > 0).length + ' allies' : '')
    )
  }
}
