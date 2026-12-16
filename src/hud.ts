import type { Survival } from './cycle.ts'
import type { Player } from './player.ts'

const water = document.getElementById('water')!
const level = document.getElementById('level')!
const fatigue = document.getElementById('fatigue')!
const reading = document.getElementById('reading')!
export function hud(life: Survival, player: Player, hasThermometer: boolean, motion: number) {
  const { time, water: fill, critical } = life
  const y = 123 - 120 * fill
  const tilt =
    motion * (Math.sin(time * 2.4) * 0.48 + Math.sin(player.phase * Math.PI) * player.strideWeight * 1.7)
  const ripple = motion * Math.cos(time * 3) * 0.85
  level.setAttribute('d', `M0 ${y + tilt} Q14 ${y - ripple} 27 ${y} T54 ${y - tilt} V130 H0Z`)
  water.setAttribute('aria-valuenow', String(Math.round(100 * fill)))
  level.style.opacity = String(1 - critical * (0.19 + 0.16 * Math.sin(time * 6)))
  fatigue.style.opacity = String(critical * (0.68 + 0.11 * motion * Math.sin(time * 6)))
  reading.hidden = !hasThermometer
  if (hasThermometer) {
    const temperature = life.air.toFixed(1) + '°C'
    if (reading.textContent !== temperature) reading.textContent = temperature
  }
}
