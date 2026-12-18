import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { clamp } from '../geography.ts'
import { northRotation } from '../paracompass.ts'
import { boost, type Flight } from '../flight.ts'
import { Model, iron, rubber, brass, steel, sides, tau, shade, type V } from './model.ts'

const white = '#fff0c9',
  amber = '#ffa04a',
  ice = '#86e9ec',
  dim = '#789a99'
const radius = 0.107,
  side = 0.489,
  face = 0.731,
  height = 3.007
export const deck: V = [0, 0.012, 0.136]
const dial = (a: number) => tau * (0.75 * a - 0.375)

// The bezels are part of the physical cockpit, so they tilt with the
// aircraft and naturally disappear if the pilot looks up or to the side.
export function bezels(m: Model) {
  m.box(iron, 0, 3.002, 0.891, 0.567, 0.181, 0.25, 0.028)
  m.box(rubber, 0, height, 0.789, 0.491, 0.157, 0.096, 0.013)
  m.box(steel, 0, 3.093, 0.819, 0.507, 0.009, 0.166, 0.004)
  for (const s of sides) {
    const x = s * side
    m.box(iron, x, 2.957, 0.876, 0.403, 0.41, 0.29, 0.041)
    m.box(rubber, x, 2.976, 0.761, 0.355, 0.375, 0.066, 0.021)
    // Blackened rings, a brass lip and four securing screws.
    const cylinder = (paint: typeof steel, r: number, z: number, d: number) =>
      m.rail(paint, [x, height, z + d], [x, height, z], r, 48)
    cylinder(steel, 0.139, 0.702, 0.052)
    cylinder(shade(brass, 0.69), 0.128, 0.698, 0.006)
    cylinder(rubber, 0.121, 0.694, 0.01)
    for (const a of sides)
      for (const b of sides) {
        const u = x + a * 0.132,
          v = height + b * 0.119
        m.rail(steel, [u, v, 0.729], [u, v, 0.72], 0.009)
        m.box(rubber, u, v, 0.719, 0.011, 0.002, 0.002)
      }
    for (let i = 0; i < 5; i++) {
      const u = s * (0.369 + i * 0.06)
      m.rail(steel, [u, 2.837, 0.746], [u, 2.837, 0.71], 0.021, 12, 0.017)
      m.rail(iron, [u, 2.837, 0.706], [u, 2.837, 0.69], 0.016)
    }
  }
}

// One shared atlas and one draw for all the needles and the heading tape.
// Leave the texture unallocated until someone actually boards the craft.
export function instruments(scene: Scene, root: TransformNode) {
  const atlas = new DynamicTexture('Flight instruments', { width: 1024, height: 256 }, scene, false)
  const c = atlas.getContext() as CanvasRenderingContext2D
  const material = new ShaderMaterial(
    'Instrument glass',
    scene,
    {
      vertexSource: `precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 worldViewProjection;
      varying vec2 tile;
      void main(){tile=uv;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;
      varying vec2 tile;
      uniform sampler2D atlas;
      void main(){
        vec2 p=tile*vec2(4.,1.);
        bool dial=p.x<1.||p.x>3.;
        float r=length(vec2(fract(p.x),p.y)-.5)*2.;
        if(dial&&r>.996)discard;
        vec3 reading=texture2D(atlas,tile).rgb;
        float rim=dial?r:abs(tile.y-.5)*2.7;
        vec3 ink=reading*(1.-.46*smoothstep(.69,1.,rim));
        float glint=1.-smoothstep(.02,.34,abs(p.y+.11*p.x-.33));
        gl_FragColor=vec4(ink+vec3(.04,.057,.061)*glint,1.);
      }`,
    },
    { attributes: ['position', 'uv'], uniforms: ['worldViewProjection'], samplers: ['atlas'] },
  )
  material.backFaceCulling = false
  material.setTexture('atlas', atlas)
  const m = new Model()
  function tile(x: number, z: number, w: number, h: number, u: number, span: number, v = 0) {
    const k = m.positions.length / 3
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const p: V = [x + w * (a - 0.5), height + h * (0.5 - b), z]
      m.vertex(p, [0, 0, -1], steel, u + a * span, v + b * (1 - 2 * v))
    }
    m.indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  for (const s of sides) tile(side * s, 0.693, 2 * radius, 2 * radius, s < 0 ? 0 : 0.75, 0.25)
  tile(0, face, 0.457, 0.127, 0.252, 0.496, 0.222)
  const mesh = m.mesh(scene, material, 'Ornithopter dials')
  mesh.parent = root
  mesh.position.set(...deck)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function text(t: string, x: number, y: number, n: number, colour = white) {
    c.fillStyle = colour
    c.font = '600 ' + n + 'px "IBM Plex Mono",monospace'
    c.fillText(t, x, y)
  }
  function rect(colour: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = colour
    c.fillRect(x, y, w, h)
  }
  function gauge(x: number, value: number, unit: string, limit: number, exponent = 1) {
    const level = clamp(value / limit) ** (1 / exponent)
    c.save()
    c.translate(x, 128)
    for (let i = 0; i <= 40; i++) {
      const a = dial(i / 40),
        major = i % 5 === 0
      c.save()
      c.rotate(a)
      rect(i > 37 ? amber : major ? white : dim, major ? -2 : -1, -116, major ? 4 : 2, major ? 18 : 9)
      c.restore()
      if (i % 10 === 0 && (i !== 40 || limit < 1000)) {
        const reading = limit * (i / 40) ** exponent
        text(String(reading), 80 * Math.sin(a), -80 * Math.cos(a), reading >= 1000 ? 14 : 18)
      }
    }
    text(String(Math.round(value)), 0, 46, 32, ice)
    text(unit, 0, 84, 16)
    c.rotate(dial(level))
    rect(amber, -3, -99, 6, 117)
    rect(white, -2, -112, 4, 38)
    c.beginPath()
    c.arc(0, 0, 11, 0, tau)
    c.fillStyle = dim
    c.fill()
    c.restore()
  }
  let last = -1
  return (state: Flight, t: number) => {
    if (Math.abs(t - last) < 1 / 24) return
    last = t
    rect('#0f1517', 0, 0, 1024, 256)
    const speed = Math.round(state.power * boost * 3.6)
    gauge(128, speed, 'KM/H', 320)
    // Expand the first hundred metres where pilots need more precision.
    gauge(896, state.above, 'M AGL', 1280, 2)
    const heading = (((((state.ship.yaw + northRotation) * 360) / tau) % 360) + 360) % 360
    c.save()
    c.beginPath()
    c.rect(263, 58, 498, 137)
    c.clip()
    for (let k = Math.floor(heading / 5) - 9; k < heading / 5 + 10; k++) {
      const x = 512 + (k * 5 - heading) * 6
      const i = (k + 72) % 72
      rect(i % 3 ? dim : white, x - 1.5, 127, 3, i % 3 ? 8 : 18)
      if (i % 3 === 0) text(i % 18 ? String(i * 5) : 'NESW'[i / 18], x, 107, 26, i % 18 ? white : ice)
    }
    rect(amber, 509, 120, 6, 33)
    text(String(Math.round(heading) % 360).padStart(3, '0') + '°', 512, 174, 35, amber)
    const bars = state.blades * 11
    for (const s of sides)
      for (let i = 0; i < 11; i++)
        rect(i < bars ? (i > 8 ? white : ice) : '#243338', 506 + s * (82 + i * 14), 164, 10, 13)
    c.restore()
    atlas.update(false)
  }
}
