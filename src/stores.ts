import type { Journey } from './journey.ts'
import { reserve } from './sites.ts'

// A full flask is never rounded off against the water cap. Retain the
// fraction lost in the tick that crossed the threshold.
export const maxFlasks = 3
// Never give away the last ten percent or waste an overflow at the receiver.
export const shareAmount = (from: number, to: number) => Math.max(0, Math.min(0.2, from - 0.1, 1 - to))
type Water = { water: number }
export function drinkStored(j: Journey, life: Water) {
  let used = 0
  while (j.flasks && life.water <= 1 - reserve) {
    life.water += reserve
    j.flasks--
    used++
  }
  return used
}
export function packFlask(j: Journey, life: Water) {
  if ((j.flasks ?? 0) >= maxFlasks) return
  j.flasks = (j.flasks ?? 0) + 1
  return drinkStored(j, life) ? 'Drank a flask' : 'Flask packed'
}
export function fillAtWell(j: Journey, life: Water) {
  life.water = 1
  j.flasks = maxFlasks
}
export function flaskCount(j: Journey) {
  return (j.flasks ?? 0) + '/' + maxFlasks + ' flasks'
}

export const magazines = {
  maula: { size: 12, spare: 48, seconds: 1.25 },
  lasgun: { size: 18, spare: 54, seconds: 1.8 },
  cutter: { size: 5, spare: 15, seconds: 2.7 },
  launcher: { size: 1, spare: 5, seconds: 2 },
}
const mounted = {
  lasgun: { size: 36, spare: 108, seconds: 2.2 },
  launcher: { size: 6, spare: 12, seconds: 3.4 },
}
export type Gun = keyof typeof magazines
export type Ammo = { loaded: number; spare: number }
export type Armory = Partial<Record<Gun, Ammo>>
export type Reload = { gun: Gun; air: boolean; left: number }
export function isGun(item?: string): item is Gun {
  return !!item && Object.hasOwn(magazines, item)
}
export function magazine(gun: Gun, air = false) {
  return air && (gun === 'launcher' || gun === 'lasgun') ? mounted[gun] : magazines[gun]
}
// An untouched weapon (including one granted by a lesson or a test kit)
// comes loaded. An explicit empty magazine stays empty across transfers.
export function ammunition(stock: Armory | undefined, gun: Gun, air = false): Ammo {
  const { size, spare } = magazine(gun, air)
  return stock?.[gun] ?? { loaded: size, spare }
}
export function loadRounds(rounds: Ammo, size: number) {
  const n = Math.min(rounds.spare, size - rounds.loaded)
  rounds.loaded += n
  rounds.spare -= n
}

// The same rack has a separately restocked bin of consumables. Servicing
// equipment must never take a weapon or harness intended for another player.
export function needsRefit(j: Journey, item: string) {
  if (item === 'suspensor') return (j.fuel ?? 1) < 1
  return isGun(item) && ammunition(j.ammo, item).spare < magazines[item].spare
}
export function refit(j: Journey, item: string) {
  if (item === 'suspensor') j.fuel = 1
  else if (isGun(item)) {
    const rounds = ammunition(j.ammo, item)
    rounds.spare = magazines[item].spare
    ;(j.ammo ??= {})[item] = rounds
  }
}
export const refitId = (rack: string) => 'refit/' + rack

// Keep hovering costly even with no input. A powered climb draws extra
// thrust, and engaging boost trades range for speed.
export function burnFuel(j: Journey, keys: ReadonlySet<string>, dt: number) {
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight')
  const climb = keys.has('Space') && !keys.has('KeyC') && !keys.has('ControlLeft')
  const rate = (boost ? 2.6 : 1) + (climb ? 0.6 : 0)
  const fuel = (j.fuel ?? 1) - (dt * rate) / 240
  j.fuel = fuel > 1e-9 ? fuel : 0
  return j.fuel
}
