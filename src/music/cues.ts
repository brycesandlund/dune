// Local album number × 100 + track. Times in seconds on the original files.
// Trim by passage (short-term loudness, with headroom for peaks), not by
// instantaneous level. Keep the dynamic rise within each cue intact.
function cue(id: number, start: number, end: number, trimDb: number, accent?: number) {
  return { id, start, end, gain: 10 ** (trimDb / 20), accent }
}
export type Cue = ReturnType<typeof cue>
export const cues = {
  desert: [
    cue(102, 150, 248, 7), // Herald of the Change
    cue(122, 26, 137, 8), // My Road Leads into the Desert
    cue(306, 14, 119, 3), // Broken Family
    cue(117, 1, 102, 1), // Sanctuary
    cue(205, 28, 161, 5), // A Time of Quiet Between the Storms
    cue(113, 1, 50, -1), // Stranded
    cue(315, 4, 160, 10), // All Will Find Him
    cue(201, 139, 306, 9), // Beginnings Are Such Delicate Times
    cue(224, 80, 236, 6), // Only I Will Remain
    cue(209, 1, 76, 0), // Each Man Is a Little War
    cue(105, 99, 145, 6), // The One
  ],
  night: [
    cue(205, 19, 152, 3),
    cue(315, 4, 136, 6),
    cue(110, 2, 144, 1), // Night on Arrakis
    cue(103, 55, 180, 6), // Bene Gesserit
    cue(109, 68, 128, 11), // Visions of Chani
    cue(302, 2, 142, 8), // The Ocean
    cue(121, 45, 204, -1), // Stillsuits
    cue(202, 11, 88, 1), // Eclipse
    cue(310, 1, 57, 4), // The Worm Catcher
    cue(110, 164, 290, 0), // Night on Arrakis
  ],
  city: [
    cue(102, 53, 144, -5), // Herald of the Change
    cue(106, 5, 105, -9), // Leaving Caladan
    cue(201, 360, 526, -1), // Beginnings Are Such Delicate Times
    cue(205, 102, 252, -6), // A Time of Quiet Between the Storms
    cue(213, 4, 73, 2), // Never Lose Me
  ],
  occupation: [
    cue(116, 184, 256, 6), // Holy War
    cue(303, 8, 153, -5), // The Conspirators
    cue(118, 5, 160, -5), // Premonition
    cue(308, 0, 73, 4), // A Face Dancer
    cue(304, 61, 144, 1), // The Emperor
    cue(116, 1, 42, 0), // Holy War
    cue(212, 1, 108, -1), // Seduction
  ],
  sietch: [
    cue(203, 3, 152, 2), // The Sietch
    cue(121, 20, 202, -3), // Stillsuits
    cue(103, 1, 133, 5), // Bene Gesserit
    cue(204, 0, 103, 5), // Water of Life
    cue(316, 0, 49, 7), // Desert Chant (from Dune Part Three)
    cue(109, 31, 125, 2), // Visions of Chani
  ],
  vault: [
    cue(311, 135, 218, -8), // Birth of Machines
    cue(118, 97, 205, -10), // Premonition
    cue(304, 15, 130, 1), // The Emperor
  ],
  south: [
    cue(301, 0, 93, -4), // Muad’Dib
    cue(316, 46, 147, -8), // Desert Chant (from Dune Part Three)
    cue(218, 6, 181, 0), // Southern Messiah
    cue(301, 3, 92, -4), // Muad’Dib
    cue(217, 1, 94, -6), // Arrival
    cue(225, 0, 103, -2), // Lisan al Gaib
  ],
  thirst: [
    cue(101, 28.5, 89, 1), // Dream of Arrakis
    cue(305, 48, 109, -2), // A Safe Path Between the Stars
    cue(107, 30, 84, -5), // Arrakeen
  ],
  critical: [
    cue(107, 30, 115, -6), // Arrakeen
    cue(101, 55, 151, -5), // Dream of Arrakis
    cue(305, 24, 116, -2), // A Safe Path Between the Stars
  ],
  combat: [
    cue(221, 27, 114, -7), // Gurney Battle
    cue(308, 85, 136, -8), // A Face Dancer
    cue(112, 182, 237, -10), // Burning Palms
    cue(309, 99, 162, -4), // How to Free the Fremen
    cue(114, 76, 142, -6), // Blood for Blood
    cue(119, 55, 111, -8), // Ornithopter
    cue(312, 5, 87, -8), // Worm Battle
  ],
  patrol: [
    cue(303, 0, 73, 3), // The Conspirators
    cue(303, 72, 170, -5), // The Conspirators
    cue(309, 89, 176, -3), // How to Free the Fremen
    cue(308, 46, 131, -7), // A Face Dancer
  ],
  invasion: [
    cue(111, 23, 232, -9), // Armada
    cue(112, 8, 227, -8), // Burning Palms
    cue(116, 33, 170, -8), // Holy War
  ],
  liberation: [
    cue(220, 44, 206, -7), // Worm Army
    cue(225, 108, 315, -7), // Lisan al Gaib
    cue(221, 7, 131, -6), // Gurney Battle
  ],
  victory: [
    cue(223, 130, 187, -9), // Kiss the Ring
    cue(224, 267, 378, -7), // Only I Will Remain
    cue(213, 16, 72, 2), // Never Lose Me
  ],
  conquest: [
    cue(219, 34, 93, -7), // The Emperor
    cue(304, 281, 370, -5), // The Emperor
    cue(118, 140, 206, -10), // Premonition
  ],
  siege: [
    cue(304, 204, 346, -4, 304.65), // The Emperor
    cue(313, 100, 209, -9, 175.3), // For Our Children
    cue(311, 96, 218, -8, 189.95), // Birth of Machines
  ],
  raid: [
    cue(206, 136, 214, -7, 190.1), // Harvester Attack
    cue(106, 30, 111, -9, 89), // Leaving Caladan
  ],
  burner: [
    cue(307, 363, 434, -9, 417.85), // They Hate Muad’Dib Down There
    cue(308, 63, 134, -8, 101), // A Face Dancer
  ],
  storm: [
    cue(120, 56, 151, -3, 139.9), // Sandstorm
    cue(302, 165, 267, -3, 252.6), // The Ocean
    cue(202, 188, 296, -5, 250), // Eclipse
  ],
  flight: [
    cue(119, 7, 111, -7), // Ornithopter
    cue(112, 1, 121, -6), // Burning Palms
    cue(108, 173, 263, -7), // Ripples in the Sand
    cue(217, 1, 93, -6), // Arrival
  ],
  dogfight: [
    cue(208, 30, 124, -7), // Ornithopter Attack
    cue(112, 160, 238, -10), // Burning Palms
    cue(206, 51, 136, -5), // Harvester Attack
  ],
  ride: [
    cue(207, 2, 132, -10), // Worm Ride
    cue(122, 139, 230, -7), // My Road Leads into the Desert
    cue(225, 8, 149, -2), // Lisan al Gaib
  ],
  crossing: [
    cue(214, 3.4, 67, -6), // Travel South
    cue(218, 189, 316, -7), // Southern Messiah
    cue(302, 172, 291, -3), // The Ocean
  ],
  harvester: [
    cue(206, 130, 214, -7, 190.1), // Harvester Attack
    cue(106, 12, 112, -9, 89), // Leaving Caladan
    cue(313, 121, 208, -8, 175.3), // For Our Children
  ],
  worm: [
    cue(108, 160, 265, -7, 225.35), // Ripples in the Sand
    cue(312, 46, 144, -7, 106.6), // Worm Battle
    cue(302, 187, 271, -4, 252.6), // The Ocean
    cue(108, 0, 76, -7, 50.1), // Ripples in the Sand
  ],
  below: [
    cue(306, 190, 283, 0, 254.15), // Broken Family
    cue(312, 42, 137, -7, 106.6), // Worm Battle
    cue(304, 240, 335, -4, 304.65), // The Emperor
    cue(110, 206, 294, 0, 271), // Night on Arrakis
  ],
  sign: [
    cue(310, 3, 57, 4), // The Worm Catcher
    cue(302, 135, 216, 3), // The Ocean
    cue(309, 3, 83, -3), // How to Free the Fremen
    cue(308, 12, 76, 4), // A Face Dancer
  ],
  ritual: [
    cue(212, 55, 119, -2), // Seduction
    cue(103, 132, 218, 1), // Bene Gesserit
  ],
  vision: [
    cue(104, 45, 119, 2), // Gom Jabbar
    cue(204, 119.5, 174, -8, 124), // Water of Life
    cue(215, 53, 91, -5, 58.6), // Paul Drinks
    cue(104, 102, 117, -1, 108), // Gom Jabbar
  ],
  spice: [
    cue(201, 140, 271, 6),
    cue(211, 2, 36, -4), // Spice
    cue(109, 149, 204, -1), // Visions of Chani
  ],
  arena: [
    cue(210, 3, 168, -4), // Harkonnen Arena
    cue(210, 187, 313, -5), // Harkonnen Arena
  ],
  finalist: [
    cue(221, 56, 112, -7), // Gurney Battle
    cue(222, 32, 94, -8), // You Fought Well
  ],
  awaken: [
    cue(216, 0, 51, -4), // Resurrection
    cue(215, 42, 91, -4), // Paul Drinks
  ],
  atomic: [
    cue(311, 153, 217, -8, 189.95), // Birth of Machines
    cue(304, 281, 360, -5, 304.65), // The Emperor
  ],
  loss: [
    cue(314, 2, 76, 4), // The Last Temptation (I Am the Enemy)
    cue(115, 0, 39, -1), // The Fall
    cue(314, 334, 380, 6), // The Last Temptation (I Am the Enemy)
    cue(313, 220, 345, 6), // For Our Children
    cue(215, 25, 104, -4), // Paul Drinks
    cue(306, 149, 251, 5), // Broken Family
    cue(314, 218, 330, 4), // The Last Temptation (I Am the Enemy)
    cue(224, 81, 241, 5), // Only I Will Remain
  ],
}
export type Scene = keyof typeof cues

export const quiet = new Set<Scene>([
  'desert',
  'night',
  'south',
  'city',
  'occupation',
  'vault',
  'sietch',
  'spice',
])

// Each range gets its own rotation. Missing albums must never block a cue
// when another album has an alternative for the same moment.
export class Rotation {
  private next = new Map<Scene, number>()
  private last?: number
  pick(scene: Scene, library: ReadonlyMap<number, string>, random = Math.random) {
    const list = cues[scene]
    const start =
      this.next.get(scene) ??
      (scene === 'desert' || scene === 'night' ? Math.floor(random() * list.length) : 0)
    let choice = -1
    for (let i = 0; i < list.length; i++) {
      const at = (start + i) % list.length
      if (!library.has(list[at].id)) continue
      if (choice === -1) choice = at
      if (list[at].id !== this.last) {
        choice = at
        break
      }
    }
    if (choice < 0) return
    this.next.set(scene, (choice + 1) % list.length)
    this.last = list[choice].id
    return list[choice]
  }
}
