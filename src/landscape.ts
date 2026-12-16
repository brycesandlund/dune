import type { Light } from './shadow.ts'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Tracks } from './tracks.ts'
import { Terrain } from './terrain.ts'
import { type Batch, type Request, type TileData, GUARD, nextCenter } from './stream.ts'

export async function openTerrain(scene: Scene, seed: number, cx: number, cz: number, light: Light) {
  const worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' })
  scene.onDisposeObservable.addOnce(() => worker.terminate())
  const initial = await new Promise<Batch>((resolve, reject) => {
    worker.onmessage = (e) => resolve(e.data)
    worker.onerror = reject
    worker.postMessage({ seed, cx, cz, light } satisfies Request)
  })
  const terrain = new Terrain(seed, initial.field)
  return { worker, terrain, tiles: initial.added }
}

export function landscape(
  scene: Scene,
  source: Awaited<ReturnType<typeof openTerrain>>,
  sand: ShaderMaterial,
  drift: ShaderMaterial,
  tracks: Tracks,
  commit: (batch: Batch) => void,
  relit: (light: Light, shadows: Uint8Array) => void,
) {
  const { worker, terrain } = source
  const dust = new Map<string, Mesh>()
  let busy = false,
    pending: Batch | undefined
  let started = 0,
    duration = 0,
    shifts = 0,
    failed = false
  const staged: Mesh[] = []
  function upload({ id, base, dust: wisps }: TileData) {
    const mesh = new Mesh('erg', scene)
    const data = new VertexData()
    Object.assign(data, base)
    data.applyToMesh(mesh)
    mesh.material = sand
    mesh.freezeWorldMatrix()
    tracks.register(id, mesh, base)
    if (busy) {
      mesh.setEnabled(false)
      staged.push(mesh)
    }
    if (wisps) {
      const wind = new Mesh('wind', scene)
      const geometry = new VertexData()
      Object.assign(geometry, wisps)
      geometry.applyToMesh(wind)
      wind.material = drift
      wind.freezeWorldMatrix()
      dust.set(id, wind)
      if (busy) {
        wind.setEnabled(false)
        staged.push(wind)
      }
    }
  }
  const count = source.tiles.length
  for (const tile of source.tiles) upload(tile)
  source.tiles.length = 0
  let lighting = false
  let spare = new Uint8Array(terrain.shadows.length)
  worker.onmessage = ({
    data,
  }: MessageEvent<Batch | { light: Light; shadows: Uint8Array<ArrayBuffer> }>) => {
    if ('shadows' in data) {
      lighting = false
      // The reply always precedes a later terrain shift on the same worker.
      spare = terrain.shadows as Uint8Array<ArrayBuffer>
      relit(data.light, data.shadows)
      return
    }
    pending = data
  }
  worker.onerror = () => {
    failed = true
  }

  // One request at a time. Keep drawing the old window while the worker
  // runs, then amortize GPU uploads before switching all terrain consumers.
  function update(x: number, z: number, light: Light, updateLight: boolean) {
    if (pending) {
      const deadline = performance.now() + 2
      do {
        const tile = pending.added.pop()
        if (tile) upload(tile)
      } while (pending.added.length && performance.now() < deadline)
      if (!pending.added.length) {
        for (const id of pending.removed) {
          tracks.unregister(id)
          dust.get(id)?.dispose()
          dust.delete(id)
        }
        for (const mesh of staged) mesh.setEnabled(true)
        staged.length = 0
        commit(pending)
        duration = Math.round(performance.now() - started)
        shifts++
        pending = undefined
        busy = false
      }
    }
    if (failed) return 'error'
    const cx = nextCenter(x, terrain.cx),
      cz = nextCenter(z, terrain.cz)
    if (!busy && (cx !== terrain.cx || cz !== terrain.cz)) {
      started = performance.now()
      busy = true
      worker.postMessage({ seed: terrain.seed, cx, cz, light } satisfies Request)
    } else if (!busy && !lighting && updateLight) {
      lighting = true
      worker.postMessage({ light, shadows: spare }, [spare.buffer])
    }
    // Under severe throttling wait before reaching the visible edge.
    if (Math.max(Math.abs(x - terrain.cx), Math.abs(z - terrain.cz)) >= GUARD) return 'waiting'
    return busy ? 'loading' : 'ready'
  }
  function stats() {
    return `${count} tiles · shift ${shifts} · ${busy ? 'streaming' : shifts ? 'last load ' + duration + ' ms' : 'ready'}`
  }
  return { update, stats }
}
