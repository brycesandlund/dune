export const weapons = {
  crysknife: { title: 'Crysknife', range: 2.05, power: 0.61, period: 0.4 },
  maula: { title: 'Maula pistol', range: 40, power: 0.39, period: 0.26 },
  lasgun: { title: 'Scoped lasgun', range: 610, power: 0.66, period: 0.4 },
  sword: { title: 'Long blade', range: 2.77, power: 0.83, period: 0.62 },
  cutter: { title: 'Siege laser', range: 920, power: 1.75, period: 1.42 },
  launcher: { title: 'Rocket tube', range: 570, power: 1.04, period: 1.96 },
}
export type Weapon = keyof typeof weapons
export const slots = Object.keys(weapons) as Weapon[]
export function blade(w: Weapon) {
  return w === 'crysknife' || w === 'sword'
}
