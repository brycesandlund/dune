import formation from '../shaders/formation.glsl?raw'
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Camera } from '@babylonjs/core/Cameras/camera'
import type { Scene } from '@babylonjs/core/scene'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'

export const castUniforms = ['localLight', 'wideLight']
export const castMaps = ['localDepth', 'wideDepth']

// Light-space depth is stored in two 8-bit channels. This works on the
// WebGL path without requiring floating-point render-target extensions.
const vertexSource =
  formation +
  `
precision highp float;
attribute vec3 position;
#ifdef INSTANCES
attribute vec4 color;
#endif
uniform mat4 world;
uniform mat4 beam;
varying float depth;
void main(){
#ifdef INSTANCES
  vec3 clip=(beam*vec4(formation(position,floor((color.a+.01)/16.)),1.)).xyz;
#else
  vec3 clip=(beam*world*vec4(position,1.)).xyz;
#endif
  depth=clip.z;
  gl_Position=vec4(clip.xy*2.-1.,depth,1.);
#ifdef USE_REVERSE_DEPTHBUFFER
  // Only reverse the hardware test. Receivers still compare distance
  // along the light ray against the forward depth in the colour map.
  gl_Position.z=1.-depth;
#endif
}`
const fragmentSource = `
precision highp float;
varying float depth;
void main(){
  float v=clamp(depth,0.,1.)*255.;
  gl_FragColor=vec4(floor(v)/255.,fract(v),0.,1.);
}`

// Snap each projection to whole texels in light space to keep the shading
// from swimming as the player walks.
function shadowPasses(scene: Scene, receivers: ShaderMaterial[]) {
  // Geometry posed on the GPU has a unit-space bounding box. Keep a
  // world-space bound for culling and run its own vertex shader in depth.
  const moving: { mesh: Mesh; center: Vector3; radius: number; passes: ShaderMaterial[] }[] = []
  function cascade(i: number, width: number, res: number) {
    const depth = new RenderTargetTexture(castMaps[i], res, scene, {
      generateMipMaps: false,
      generateDepthBuffer: true,
      samplingMode: Texture.NEAREST_SAMPLINGMODE,
    })
    depth.clearColor = new Color4(1, 1, 1, 1)
    depth.wrapU = depth.wrapV = Texture.CLAMP_ADDRESSMODE
    depth.renderList = []
    depth.ignoreCameraViewport = true
    const lens = new FreeCamera(castMaps[i], Vector3.Zero(), scene)
    lens.mode = Camera.ORTHOGRAPHIC_CAMERA
    lens.orthoLeft = lens.orthoBottom = -width * 0.5
    lens.orthoRight = lens.orthoTop = width * 0.5
    lens.minZ = 0.1
    lens.maxZ = 2400
    depth.activeCamera = lens
    scene.customRenderTargets.push(depth)
    const caster = new ShaderMaterial(
      'cast ' + i,
      scene,
      { vertexSource, fragmentSource },
      { attributes: ['position', 'color'], uniforms: ['world', 'beam'] },
    )
    caster.backFaceCulling = false
    const beam = new Matrix()
    const assigned = new WeakSet<Mesh>()
    for (const mat of receivers) mat.setTexture(castMaps[i], depth)
    function attach(mesh: Mesh, receiver: ShaderMaterial, source: string, uniforms: string[]) {
      receiver.setTexture(castMaps[i], depth)
      const pass = new ShaderMaterial(
        'cast ' + mesh.name + i,
        scene,
        { vertexSource: source, fragmentSource },
        {
          attributes: ['position', 'color'],
          uniforms: ['beam', ...uniforms],
          defines: ['#define CAST_DEPTH'],
        },
      )
      pass.backFaceCulling = false
      depth.setMaterialForRendering(mesh, pass)
      return pass
    }
    function draw(meshes: Mesh[], eye: Vector3, sun: Vector3) {
      const axis = Vector3.Cross(sun, Vector3.Up()).normalize()
      const up = Vector3.Cross(axis, sun).normalize()
      const base = Vector3.Dot(eye, sun)
      const snap = (a: Vector3) => 0.5 - Math.round((Vector3.Dot(eye, a) * res) / width) / res
      const x = snap(axis),
        y = snap(up)
      lens.position.copyFrom(eye).addInPlace(sun.scale(1200))
      lens.setTarget(eye)
      Matrix.FromValuesToRef(
        axis.x / width,
        up.x / width,
        -sun.x / 2400,
        0,
        axis.y / width,
        up.y / width,
        -sun.y / 2400,
        0,
        axis.z / width,
        up.z / width,
        -sun.z / 2400,
        0,
        x,
        y,
        0.5 + base / 2400,
        1,
        beam,
      )
      caster.setMatrix('beam', beam)
      for (const mat of receivers) mat.setMatrix(castUniforms[i], beam)
      const list = depth.renderList!
      list.length = 0
      const outside = (pos: Vector3, r: number) =>
        Math.abs(Vector3.Dot(pos, sun) - base) > 1190 + r ||
        Math.abs(Vector3.Dot(pos, axis) + (x - 0.5) * width) > width * 0.5 + r ||
        Math.abs(Vector3.Dot(pos, up) + (y - 0.5) * width) > width * 0.5 + r
      for (const { mesh, center, radius, passes } of moving) {
        if (!mesh.isEnabled() || !radius || outside(center, radius)) continue
        passes[i].setMatrix('beam', beam)
        list.push(mesh)
      }
      for (const mesh of meshes) {
        if (!mesh.isEnabled() || !mesh.isVisible) continue
        mesh.computeWorldMatrix()
        const b = mesh.getBoundingInfo().boundingSphere
        if (!mesh.hasThinInstances && outside(b.centerWorld, b.radiusWorld)) continue
        if (!assigned.has(mesh)) {
          depth.setMaterialForRendering(mesh, caster)
          assigned.add(mesh)
        }
        list.push(mesh)
      }
    }
    return { attach, draw, depth }
  }
  return { cascade, moving }
}

// One fixed sun and stationary architecture. Cache the silhouette, even
// while the spectator camera travels or switches to the arena floor.
export function castFixedShadow(
  scene: Scene,
  receiver: ShaderMaterial,
  mesh: Mesh,
  center: Vector3,
  sun: Vector3,
  width: number,
) {
  const { cascade } = shadowPasses(scene, [receiver])
  const pass = cascade(1, width, 2048)
  pass.depth.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE
  pass.draw([mesh], center, sun)
}

// The terrain worker handles mountains. Dynamic props, creatures and
// buildings enter these two passes.
export function castShadows(scene: Scene, receivers: ShaderMaterial[]) {
  const { cascade, moving } = shadowPasses(scene, receivers)
  const near = cascade(0, 54, 1024),
    wide = cascade(1, 780, 2048)
  function attach(mesh: Mesh, receiver: ShaderMaterial, source: string, uniforms: string[]) {
    const passes = [near, wide].map((c) => c.attach(mesh, receiver, source, uniforms))
    const caster = { mesh, passes, center: Vector3.Zero(), radius: 0 }
    receivers.push(receiver)
    moving.push(caster)
    return caster
  }
  // Keep the near pass responsive. Only refresh the distant map together
  // with its projection, so the previous texture stays anchored in space.
  let interval = 1,
    frame = 0
  function cadence(frames: number) {
    interval = frames
    frame = 0
    wide.depth.refreshRate = frames === 1 ? 1 : 0
  }
  const origin = new Vector3()
  function draw(meshes: Mesh[], eye: Vector3, sun: Vector3) {
    if (frame === 0 || Vector3.DistanceSquared(origin, eye) > 36) {
      origin.copyFrom(eye)
      wide.draw(meshes, eye, sun)
      if (interval > 1) wide.depth.resetRefreshCounter()
      frame = interval
    }
    frame--
    near.draw(meshes, eye, sun)
  }
  return { attach, draw, cadence }
}
