import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { enlisted, threatens } from './campaign/house.ts'
import { hostileSide } from './campaign/battle.ts'
import type { Journey } from './journey.ts'
import type { Player } from './player.ts'
import type { Frame } from './online/protocol.ts'
import { cellSeconds, linkRadius, stingRange } from './seeker.ts'
import { distance, reticle, traceShot, type Battlefield } from './combat.ts'
import { flyingSeeker } from './works/lockers.ts'
import type { Works } from './works/scene.ts'

const id = (name: string) => document.getElementById(name)!
function write(el: HTMLElement, label: string) {
  if (el.textContent !== label) el.textContent = label
}

export function seekerView(
  works: Works,
  camera: FreeCamera,
  world: Battlefield,
  journey: Journey,
  touch: boolean,
) {
  const root = id('seekerView'),
    radio = id('linkRange'),
    charge = id('linkTime'),
    cue = id('linkCue')
  const needles = new Map<string, Mesh>()
  root.classList.toggle('touch', touch)
  let eye: { x: number; y: number; z: number } | undefined
  let sample = 0
  return (frame: Frame, p: Player, show: boolean, dt: number) => {
    const gain = 1 - Math.exp(-dt * 20)
    for (const [owner, m] of needles) {
      if (!frame.seekers?.some((s) => s.owner === owner)) {
        needles.delete(owner)
        m.dispose()
      }
    }
    for (const d of frame.seekers ?? []) {
      let m = needles.get(d.owner)
      if (!m) {
        m = works.instance('Flying Hunter-Seeker', flyingSeeker)
        needles.set(d.owner, m)
        m.position.set(d.x, d.y, d.z)
      }
      const q = m.position
      q.set(q.x + (d.x - q.x) * gain, q.y + (d.y - q.y) * gain, q.z + (d.z - q.z) * gain)
      m.rotation.set(d.pitch, d.yaw, 0.09 * Math.sin(frame.time * 9))
    }
    const s = frame.self.seeker
    root.hidden = !s || !show
    if (!s) {
      eye = undefined
      return
    }
    if (!eye || s.dash || distance(eye, s) > 2.5) eye = { x: s.x, y: s.y, z: s.z }
    eye.x += (s.x - eye.x) * gain
    eye.y += (s.y - eye.y) * gain
    eye.z += (s.z - eye.z) * gain
    camera.position.set(eye.x, eye.y, eye.z)
    camera.rotation.set(s.dash ? s.pitch : p.pitch, s.dash ? s.yaw : p.yaw, 0)
    camera.minZ = 0.05
    camera.fov = 0.94
    if (!show) return
    const seconds = Math.max(0, s.until - frame.time)
    const d = distance(s, { x: p.x, y: p.y + p.eye, z: p.z })
    write(radio, Math.round(d) + ' / ' + linkRadius + ' m')
    write(charge, Math.ceil(seconds) + ' s')
    root.style.setProperty('--cell', String(seconds / cellSeconds))
    root.classList.toggle('low', seconds <= 8 || d > linkRadius - 10)
    if (sample <= frame.time || s.dash) {
      sample = frame.time + 0.065
      const hit = traceShot(world, s, reticle(p.yaw, p.pitch), stingRange, 0.055, false)
      const { person, quarry } = hit
      let contact = ''
      if (person) {
        const hostile = person.replicaHostile ?? threatens(journey, person)
        contact = person.traveller ? 'Traveller' : hostile ? 'Hostile' : 'Friendly'
      } else if (quarry?.kind === 'human') {
        contact = quarry.team && hostileSide(quarry.team) !== enlisted(journey) ? 'Hostile' : 'Friendly'
      } else if (quarry) contact = 'Wildlife'
      if (root.dataset.contact !== contact) root.dataset.contact = contact
      write(
        cue,
        s.dash
          ? 'Strike'
          : d > linkRadius - 2
            ? 'Range limit'
            : contact
              ? contact + ' · ' + Math.ceil(hit.range) + ' m'
              : '',
      )
    }
  }
}
