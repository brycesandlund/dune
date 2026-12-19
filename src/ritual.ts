import { award, has, type Journey } from './journey.ts'
import { clamp, smooth } from './geography.ts'
import type { Burrow } from './landmarks.ts'

export type Offering = ReturnType<typeof gesture>
const ease = (t: number, start: number, end: number) => smooth(clamp((t - start) / (end - start)))
// All cues below share one clock, including the stopper coming out of
// the neck. The choice has no time limit. Capturing a second, fresh
// input here matters in a game with permanent death.
export function gesture(intro: number, drink: number, exit: number) {
  const enter = ease(intro, 0, 1.19)
  const lift = ease(intro, 0.38, 1.75)
  const touch = ease(drink, 0.04, 0.82)
  const draw = ease(drink, 0.93, 1.53)
  const aside = ease(drink, 1.34, 2.11)
  const offer = ease(drink, 1.75, 3.12)
  const tip = ease(drink, 2.07, 3.57)
  const vision = ease(drink, 3.4, 4.44)
  return { enter, lift, touch, draw, aside, offer, tip, vision, exit: ease(exit, 0, 1.15) }
}

// The keeper angles the spout to the player's lips, below the eye.
// Swing it past the cheek before closing the last hand's breadth, so
// the neck never points directly through the camera as it tips.
export function pour(raise: number, offer: number, tip: number) {
  const reach = ease(tip, 0.54, 0.97)
  const lift = ease(tip, 0.79, 1)
  return {
    x: -0.113 * raise + 0.0045 * offer,
    y: 1.022 + 0.243 * raise - 0.019 * offer + 0.193 * lift,
    z: 0.326 + 0.064 * raise + 0.126 * offer + 0.132 * reach,
    tilt: 2.03 * tip,
    turn: 0.404 * ease(tip, 0.59, 1),
  }
}

export class Ritual {
  hall?: Burrow
  elapsed = 0
  drink = 0
  withdrawing = 0
  spent = false
  get active() {
    return !!this.hall
  }
  get ready() {
    return this.active && this.elapsed >= 1.75 && !this.drink && !this.withdrawing
  }
  start(hall: Burrow, j: Journey) {
    if (this.active || hall.vault || has(j, 'memory') || j.defeat) return false
    this.hall = hall
    this.elapsed = this.drink = this.withdrawing = 0
    this.spent = false
    return true
  }
  accept() {
    if (this.ready) this.drink = 0.001
  }
  leave() {
    if (this.active && !this.drink && !this.withdrawing) this.withdrawing = 0.001
  }
  sample() {
    return this.active ? gesture(this.elapsed, this.drink, this.withdrawing) : gesture(0, 0, 0)
  }
  step(dt: number, j: Journey) {
    if (!this.active || dt <= 0) return
    if (this.withdrawing) {
      this.withdrawing += dt
      if (this.withdrawing >= 1.15) {
        this.hall = undefined
        return 'left'
      }
    } else if (!this.drink) this.elapsed = Math.min(1.75, this.elapsed + dt)
    else {
      const before = this.drink
      this.drink += dt
      if (this.drink >= 4.47 && !this.spent) {
        this.spent = true
        if (!has(j, 'voice')) {
          j.defeat = 'water of life'
          this.hall = undefined
          return 'poison'
        }
        award(j, 'memory')
        return 'memory'
      }
      if (this.drink >= 5.57) {
        this.hall = undefined
        return 'awaken'
      }
      if (this.drink >= 3.08 && before < 3.08) return 'sip'
      if (this.drink >= 0.99 && before < 0.99) return 'stopper'
    }
  }
}
