import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { clamp, smooth, mix } from '../geography.ts'
import { yawDelta } from '../people/patrol.ts'
import type { Action } from '../online/protocol.ts'
import { interlude, type Trial } from './duel.ts'
import { terraces } from './terraces.ts'
import { fighter, arms } from './fighters.ts'
import vertexSource from './pit.vert.glsl?raw'
import fragmentSource from './pit.frag.glsl?raw'
import './trial.css'

function briefing(send: (a: Action) => void) {
  const coarse = matchMedia('(pointer: coarse)')
  const overlay = document.createElement('section')
  overlay.id = 'crucible'
  overlay.ariaLabel = 'The Trial'
  overlay.innerHTML = `
  <div class="pit-cut"></div>
  <div class="edicts">
    <svg viewBox="0 0 48 55" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M6 3v20l18 18 18-18V3M12 3v17l12 12 12-12V3M24 3v49"/>
      <circle cx="24" cy="15" r="4" fill="currentColor"/>
    </svg>
    <div class="where">Giedi Prime</div>
    <h2>The Trial</h2>
    <p>Three captives. One blade. Lose and you die.<br/>
      Win with your shield to go free. Cast it aside and win to join House Harkonnen.</p>
    <div class="commands"><span><b>WASD</b> Move</span><span><b>LMB</b> Cut</span><span><b>RMB</b> Thrust</span><span><b>Space</b> Parry</span><span><b>H</b> Shed shield</span></div>
    <button data-pit="signal"><b>E</b> Enter the ring <span>⟶</span></button>
  </div>
  <div class="toll" role="status"><small></small><strong></strong></div>
  <div class="combat-stats">
    <div><span class="stance"></span><i></i></div>
    <div class="tally"></div>
    <div><span class="contender"></span><i></i></div>
  </div>
  <div class="telegraph" role="status"></div><span class="pit-bearing">❯</span>
  <div class="pit-taps"><button data-pit="shield">Shed shield</button>
    <button data-pit="jump">Parry</button><button data-pit="cut">Cut</button><button data-pit="thrust">Thrust</button></div>`
  document.body.append(overlay)
  overlay.querySelectorAll<HTMLButtonElement>('button').forEach(
    (btn) =>
      (btn.onclick = () => {
        const kind = btn.dataset.pit
        if (kind === 'signal' || kind === 'jump' || kind === 'shield') send({ kind })
        else send({ kind: 'fire', stab: kind === 'thrust' })
        btn.blur()
      }),
  )
  const el = (name: string) => overlay.querySelector<HTMLElement>(name)!
  const bars = overlay.querySelectorAll<HTMLElement>('.combat-stats i')
  const cut = el('.pit-cut')
  const meter = el('.combat-stats'),
    banner = el('.toll'),
    cue = el('.telegraph'),
    arrow = el('.pit-bearing')
  const hero = el('.stance'),
    enemy = el('.contender'),
    score = el('.tally'),
    prompt = el('.edicts')
  const sub = el('small'),
    title = el('.toll strong'),
    touch = el('.pit-taps'),
    shield = el('[data-pit="shield"]')
  const set = (node: HTMLElement, value: string) => {
    if (node.textContent !== value) node.textContent = value
  }
  function render(m: Trial, yaw: number, fov: number) {
    const entry = m.stage === 'entry',
      fight = m.stage === 'fight',
      end = m.stage === 'won' || m.stage === 'dead',
      elapsed = m.age - m.since,
      f = m.foe
    // Change gates in the dark, leaving the herald visible over the cut.
    const blackout =
      m.stage === 'interlude'
        ? clamp(1 - (interlude - elapsed - 0.14) / 0.35)
        : fight
          ? clamp(1 - elapsed / 0.36)
          : 0
    cut.style.opacity = String(smooth(blackout))
    prompt.hidden = !entry
    meter.hidden = entry || end
    touch.hidden = !fight
    shield.hidden = !!m.dropped
    banner.hidden = entry || fight
    if (!banner.hidden) {
      set(
        sub,
        m.stage === 'dead'
          ? 'Giedi Prime'
          : end
            ? 'The Trial is over'
            : m.round === 0
              ? 'One fallen'
              : 'Two fallen',
      )
      set(
        title,
        m.stage === 'dead'
          ? 'You have fallen'
          : end
            ? m.dropped
              ? 'House Harkonnen'
              : 'You leave free'
            : m.round === 0
              ? 'The second approaches'
              : 'The last is sober',
      )
    }
    set(hero, m.dropped ? 'Unshielded' : 'Shielded')
    set(score, ['I', 'II', 'III'][m.round] + '  /  III')
    set(enemy, m.round === 2 ? 'Veteran' : 'Drugged captive')
    bars[0].style.transform = 'scaleX(' + m.hp + ')'
    bars[1].style.transform = 'scaleX(' + f.hp + ')'
    const shed = m.age - (m.dropped?.at ?? -10)
    set(
      cue,
      !fight
        ? ''
        : f.parried > 0.27
          ? 'Counter'
          : f.wind > 0 && f.wind < 0.52
            ? 'Parry'
            : f.deflect > 0
              ? 'Guarded'
              : m.cue === 'shield' && m.age - m.soundAt < 0.38
                ? 'Shield'
                : shed < 1.72
                  ? 'Shield cast aside   ·   Fight for the House'
                  : elapsed < 2.07 && m.round === 0
                    ? coarse.matches
                      ? 'Tap parry as the blade rises'
                      : 'Space   ·   Parry as the blade rises'
                    : '',
    )
    const a = yawDelta(Math.atan2(f.x - m.x, f.z - m.z), yaw)
    arrow.hidden = !fight || Math.abs(a) < 0.48 * fov
    arrow.style.transform = 'scaleX(' + Math.sign(a) + ')'
    arrow.style.left = a > 0 ? '94%' : '5%'
    const power = m.hurt > 0 ? clamp(m.hurt * 3) : m.flash
    const tint = m.cue === 'shield' ? '175,219,255' : m.hurt > 0 ? '108,12,9' : '255,255,245'
    overlay.style.boxShadow = power > 0 ? 'inset 0 0 14vmax rgba(' + tint + ',' + power + ')' : ''
  }
  return { render, dispose: () => overlay.remove() }
}

// Blend only the picture between server frames. Damage and openings use
// the authoritative clock, and the player's gaze responds immediately.
function motion() {
  let before: Trial | undefined,
    current: Trial | undefined,
    t = 0
  return (m: Trial, dt: number) => {
    if (current !== m) {
      before = current
      current = m
      t = 0
    }
    t += dt
    if (!before || m.round !== before.round || m.stage !== before.stage) return m
    const k = clamp(t / clamp(m.age - before.age, 0.01, 0.1))
    if (k === 1) return m
    const a = before.foe,
      b = m.foe
    const blend = (x: number, y: number) => mix(x, y, k)
    const remaining = (x: number, y: number) => (y > x ? y : blend(x, y))
    return {
      ...m,
      age: blend(before.age, m.age),
      x: blend(before.x, m.x),
      z: blend(before.z, m.z),
      phase: blend(before.phase, m.phase),
      swing: remaining(before.swing, m.swing),
      guard: remaining(before.guard, m.guard),
      foe: {
        ...b,
        x: blend(a.x, b.x),
        z: blend(a.z, b.z),
        yaw: a.yaw + k * yawDelta(b.yaw, a.yaw),
        stride: blend(a.stride, b.stride),
        wind: remaining(a.wind, b.wind),
        swing: remaining(a.swing, b.swing),
      },
    }
  }
}

export function arena(engine: AbstractEngine, send: (a: Action) => void) {
  const scene = new Scene(engine)
  scene.skipPointerMovePicking = true
  const camera = new FreeCamera('the pit', Vector3.Zero(), scene)
  camera.inputs.clear()
  camera.minZ = 0.033
  camera.maxZ = 1390
  const shader = new ShaderMaterial(
    'black sun',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: [
        'world',
        'viewProjection',
        'eye',
        'seconds',
        'cheer',
        'entrant',
        'fighters',
        'barrier',
        'flare',
        'limbSpans',
        'device',
      ],
    },
  )
  shader.backFaceCulling = false
  terraces(scene, shader)
  const players = [0, 1, 2].map((i) => fighter(scene, shader, i))
  const entrant = fighter(scene, shader, 0, true)
  const casts = new Array<number>(32 * players.length).fill(0)
  const anchors = new Array<number>(4 * players.length).fill(0)
  const feet = Vector2.Zero()
  const barrier = Vector3.Zero()
  const hands = arms(scene, shader, camera)
  const info = briefing(send)
  const advance = motion()
  document.body.classList.add('in-trial')
  function draw(state: Trial, dt: number, yaw: number, pitch: number, bob: number) {
    const m = advance(state, dt)
    const time = m.age,
      entry = m.stage === 'entry',
      won = m.stage === 'won',
      dead = m.stage === 'dead'
    const end = smooth(clamp((time - m.since) / 1.14))
    const cheer = time - (m.dropped?.at ?? -12)
    const win = won ? time - m.since : -1
    const pulse = (t: number) => smooth(clamp(t * 2.7)) * (1 - smooth(clamp((t - 2.45) / 3)))
    const excitement = Math.max(
      pulse(cheer),
      pulse(win),
      m.stage === 'interlude' ? 0.55 * pulse(time - m.since) : 0,
    )
    if (entry) {
      camera.position.set(-27 + Math.sin(time * 0.105) * 5, 23.24 + 1.71 * Math.cos(time * 0.153), -52)
      camera.rotation.set(-0.053, 0.214 + 0.039 * Math.sin(time * 0.097), 0)
      camera.fov = 1.392
    } else {
      const speed = clamp(Math.hypot(m.vx, m.vz) * 0.21)
      const heave = (speed * 0.024 * Math.cos(2 * m.phase) + 0.006 * Math.sin(2.7 * time)) * bob
      camera.position.set(m.x, 1.631 + heave - (dead ? 1.397 * end : 0), m.z)
      const recoil = bob * (m.hurt * 0.16 + m.flash * 0.17)
      const look = won ? yaw + yawDelta(0.136, yaw) * end : yaw
      camera.rotation.set(
        won ? mix(pitch, -0.582, end) : pitch - recoil,
        look,
        dead ? 1.25 * end : heave * 0.3 - recoil * 0.45,
      )
      camera.fov = 1.156
    }
    shader.setVector3('eye', camera.position)
    shader.setFloat('seconds', time)
    shader.setFloat('cheer', excitement)
    shader.setFloat('flare', won ? win : cheer < 7 ? cheer : -1)
    shader.setVector2('entrant', feet.set(m.x, m.z))
    // Grey light catching the personal field during a blocked cut. The
    // direction stays in the world when the fighter turns their head.
    shader.setVector3(
      'barrier',
      barrier.set(m.foe.x - m.x, m.foe.z - m.z, m.cue === 'shield' ? time - m.soundAt : -1),
    )
    for (const [i, pose] of players.entries()) {
      const points = pose(m)
      if (points) for (let k = 0; k < points.length; k++) casts[i * 32 + k] = points[k]
      const fallen = m.fallen[i]
      const at = fallen ?? m.foe
      anchors[4 * i] = points ? at.x : -250
      anchors[4 * i + 1] = at.z
      anchors[4 * i + 2] = fallen ? time - fallen.at : -1
      anchors[4 * i + 3] = at.yaw
    }
    shader.setArray4('fighters', anchors)
    shader.setArray4('limbSpans', casts)
    entrant(m)
    hands(m, entry)
    info.render(state, yaw, 2 * Math.atan(Math.tan(camera.fov / 2) * engine.getAspectRatio(camera)))
    scene.render()
  }
  return {
    draw,
    dispose() {
      scene.dispose()
      info.dispose()
      document.body.classList.remove('in-trial')
    },
  }
}
