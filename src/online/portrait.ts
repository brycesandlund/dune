import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Person } from '../people/patrol.ts'
import { rig } from '../people/rig.ts'
import type { Sex } from './protocol.ts'

// Dress the actual multiplayer model in a small, transparent scene. The
// preview exists only while choosing clothes, before loading the desert.
export function portrait(canvas: HTMLCanvasElement) {
  const engine = new Engine(canvas, true, { alpha: true, stencil: false })
  const scene = new Scene(engine)
  scene.clearColor = new Color4(0, 0, 0, 0)
  const camera = new FreeCamera('portrait', new Vector3(0, 1.05, 3.8), scene)
  camera.setTarget(new Vector3(0, 0.895, 0))
  camera.minZ = 0.1
  camera.fov = 0.6
  const fabric = new ShaderMaterial(
    'linen',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 world, worldViewProjection;
      varying vec3 n,c,pos;
      void main(){
        gl_Position=worldViewProjection*vec4(position,1.);
        n=mat3(world)*normal;
        pos=(world*vec4(position,1.)).xyz;
        c=color.rgb;
      }`,
      fragmentSource: `
      precision highp float;
      varying vec3 n,c,pos;
      void main(){
        vec3 N=normalize(n);
        float key=max(0.,dot(N,normalize(vec3(-.8,.78,.68))));
        float rim=max(0.,dot(N,normalize(vec3(.96,.41,-.38))));
        vec3 light=vec3(.41,.4,.41)+key*vec3(1.,.86,.69)+vec3(.11)*N.y;
        float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(1.7,93.7)))*3813.24);
        vec3 colour=c*light+vec3(.58,.4,.205)*rim*rim;
        colour*=.72+.28*smoothstep(0.,1.5,pos.y);
        gl_FragColor=vec4(pow(max(colour,vec3(.001)),vec3(.76))+.021*(grain-.5),1.);
      }`,
    },
    { attributes: ['position', 'normal', 'color'], uniforms: ['world', 'worldViewProjection'] },
  )
  fabric.backFaceCulling = false
  const model = new Person({
    id: 'traveller',
    x: 0,
    z: 0,
    yaw: -0.35,
    role: 'scout',
    variant: 0,
    weapon: 'maula',
    route: [],
  })
  model.y = 0
  model.disarmed = true
  let body: ReturnType<typeof rig> | undefined
  function dress(sex: Sex, outfit: number) {
    body?.dispose()
    model.post.variant = outfit % 4
    model.traveller = {
      name: '',
      outfit,
      woman: sex === 'woman',
      suited: false,
      crouch: 0,
      shield: false,
      riding: false,
      hooks: false,
      airborne: false,
    }
    body = rig(model, {
      instance: (name, make) => make().mesh(scene, fabric, name),
      floor: () => 0,
      ladder: () => undefined,
    })
    draw()
  }
  let last = 0
  function draw() {
    body?.move(performance.now() * 0.001)
    scene.render()
    last = performance.now()
  }
  const observer = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const factor = Math.min(2, window.devicePixelRatio)
    engine.setSize(Math.round(canvas.clientWidth * factor), Math.round(canvas.clientHeight * factor))
    draw()
  })
  observer.observe(canvas)
  let drag = 0
  canvas.onpointerdown = (e) => {
    drag = e.clientX
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    model.yaw -= (e.clientX - drag) * 0.018
    drag = e.clientX
    draw()
  }
  canvas.onkeydown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    model.yaw += e.key === 'ArrowLeft' ? 0.28 : -0.28
    draw()
  }
  engine.runRenderLoop(() => {
    if (performance.now() - last > 45 && !document.hidden) draw()
  })
  return {
    dress,
    dispose() {
      observer.disconnect()
      canvas.onpointerdown = canvas.onpointermove = canvas.onkeydown = null
      engine.stopRenderLoop()
      scene.dispose()
      engine.dispose()
    },
  }
}
