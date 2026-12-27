import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { bootOrigin, Pose, sides } from '../src/pose.ts'
import { Robe } from '../src/robe.ts'
import { displayJacket, travelClothes } from '../src/outfit.ts'
import { Player, SPRINT_SPEED } from '../src/player.ts'
import { footfall } from '../src/gait.ts'

const flat = { sample: () => 0 }
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} differs from ${b}`)

for (const suited of [false, true])
  test(
    (suited ? 'stillsuit' : 'travel clothes') + ' have finite attributes and valid joint weights',
    () => {
      const { positions, normals, colors, uvs, uvs2, indices } = travelClothes(suited)
      const count = positions.length / 3
      assert.ok(count > 0 && indices.length > 0 && indices.length % 3 === 0)
      assert.equal(normals.length, positions.length)
      assert.equal(colors.length, count * 4)
      assert.equal(uvs.length, count * 2)
      assert.equal(uvs2.length, count * 2)
      for (const buffer of [positions, normals, colors, uvs, uvs2])
        assert.ok(buffer.every(Number.isFinite))
      assert.ok(indices.every((i) => Number.isInteger(i) && i >= 0 && i < count))
      const joints = new Pose().bones.length
      for (let i = 0; i < uvs2.length; i += 2) {
        const id = uvs2[i],
          weight = uvs2[i + 1]
        assert.ok(Number.isInteger(id) && id >= 0 && id + Math.ceil(weight) < joints)
        assert.ok(weight >= 0 && weight <= 1)
      }
    },
  )

test('the displayed reclamation suit fits its case with both sleeves outside the torso', () => {
  const jacket = displayJacket()
  for (let i = 0; i < jacket.positions.length; i += 3) {
    const x = jacket.positions[i],
      y = jacket.positions[i + 1],
      z = jacket.positions[i + 2]
    assert.ok(Math.abs(x) < 0.5 && Math.abs(z) < 0.3)
    assert.ok(y + 1.04 > 0.87 && y + 1.04 < 1.65)
  }
  for (const { base, sign } of sides) {
    const arm = []
    for (let i = 0; i < jacket.uvs2.length; i += 2) {
      if (jacket.uvs2[i] === base + 3) arm.push(sign * jacket.positions[(3 * i) / 2])
    }
    assert.ok(arm.length > 0 && Math.min(...arm) > 0.1 && Math.max(...arm) > 0.3)
  }
})

test('boots follow inclined ground and the projected toe matches the mesh', () => {
  const p = new Player({ sample: (x, z) => 0.32 * x - 0.21 * z })
  const pose = new Pose()
  for (const yaw of [-1.3, 0, 2.1]) {
    p.yaw = yaw
    pose.update(p, 0, 0)
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    for (const { base, sign } of sides) {
      const boot = pose.bones[base + 2]
      const sole = Vector3.TransformCoordinates(bootOrigin, boot)
      close(
        sole.y + 0.009 + p.y,
        p.ground.sample(p.x + c * sole.x + s * sole.z, p.z - s * sole.x + c * sole.z),
      )
      const ankle = bootOrigin.add(new Vector3(0, 0.088, -0.069))
      close(
        Vector3.Distance(
          Vector3.TransformCoordinates(ankle, boot),
          Vector3.TransformCoordinates(ankle, pose.bones[base + 1]),
        ),
        0,
      )
      const normal = Vector3.TransformNormal(Vector3.Up(), boot)
      close((c * normal.x + s * normal.z) / normal.y, -0.32)
      close((c * normal.z - s * normal.x) / normal.y, 0.21)
      const toe = Vector3.TransformCoordinates(bootOrigin.add(new Vector3(0, 0.05, 0.098)), boot)
      const k = (sign < 0 ? 6 : 13) * 4
      close(pose.joints[k], p.x + c * toe.x + s * toe.z)
      close(pose.joints[k + 1], p.y + toe.y)
      close(pose.joints[k + 2], p.z - s * toe.x + c * toe.z)
    }
  }
})

test('a planted walking foot stays with its imprint across frame rates', () => {
  for (const rate of [24, 60, 120]) {
    const p = new Player(flat)
    p.yaw = 0
    p.phase = 0.97
    p.vz = 3.05
    const hits = []
    for (let i = 0; i < Math.ceil(0.15 * rate); i++) {
      p.move(1 / rate, new Set(['KeyW']), (...args) => hits.push(args), 1)
      if (!hits.length) continue
      const [x, z, yaw, side] = hits[0]
      const foot = footfall(p, side)
      close(foot.lift, 0)
      close(foot.x + p.x, x)
      close(foot.z + p.z, z)
      close(foot.yaw, yaw)
    }
    assert.equal(hits.length, 1)
    assert.equal(hits[0][3], -1)
    assert.ok(footfall(p, 1).lift > 0.05)
  }
})

test('crouch, sprint and jump retain finite poses and lift the boots in the air', () => {
  const p = new Player(flat)
  const pose = new Pose()
  pose.update(p, 0, 0)
  close(pose.lean, 0)
  p.pitch = 1.54
  for (const buttons of [['KeyC'], ['ShiftLeft', 'KeyW'], ['KeyD'], ['KeyS'], []]) {
    const keys = new Set(buttons)
    for (let i = 0; i < 60; i++) {
      p.move(1 / 60, keys, () => {}, 1)
      pose.update(p, i / 60, 0)
      assert.ok(pose.lean > 0.28)
      assert.ok(pose.joints.every(Number.isFinite))
      for (const matrix of pose.bones) assert.ok(matrix.m.every(Number.isFinite))
    }
  }
  p.jump()
  for (let i = 0; i < 20; i++) p.move(1 / 60, new Set(), () => {}, 1)
  pose.update(p, 0, 0)
  for (const { base } of sides)
    assert.ok(Vector3.TransformCoordinates(bootOrigin, pose.bones[base + 2]).y > 0.05)
})

test('the long robe reaches the ankles and its wind response stops in still air', () => {
  const p = new Player(flat)
  const pose = new Pose()
  const robe = new Robe()
  pose.update(p, 0, 0)
  robe.update(pose, p, 0, 0)
  const still = robe.positions.slice()
  const hem = Math.min(...still.filter((_, i) => i % 3 === 1))
  assert.ok(hem > 0.08 && hem < 0.22)
  assert.ok(robe.indices.every((i) => i * 3 < still.length))
  assert.equal(robe.uvs.length, (still.length * 2) / 3)
  robe.update(pose, p, 3, 0)
  assert.deepEqual(robe.positions, still)
  robe.update(pose, p, 3, 1)
  assert.ok(robe.positions.some((value, i) => Math.abs(value - still[i]) > 0.01))
})

test('the drape stays joined through strides and crouches on a slope', () => {
  const p = new Player({ sample: (x, z) => 0.65 * x - 0.22 * z })
  const robe = new Robe(),
    pose = new Pose()
  p.pitch = 1.54
  const seam = []
  for (let i = 0; i < robe.uvs.length; i += 2) {
    if (!i || robe.uvs[i + 1] !== robe.uvs[i - 1]) seam.push(i / 2)
  }
  seam.push(robe.uvs.length / 2)
  for (const [eye, vz, phase] of [
    [1.7, 3.05, 0],
    [1.7, 6.6, 1.25],
    [1.02, 1.55, 0.02],
    [1.02, 0, 0],
  ]) {
    Object.assign(p, { eye, vz, phase })
    pose.update(p, 0, 0)
    robe.update(pose, p, 1, 0.85)
    for (const buffer of [robe.positions, robe.normals]) {
      assert.ok(buffer.every(Number.isFinite))
      for (let j = 1; j < seam.length; j++) {
        for (let k = 0; k < 3; k++) close(buffer[seam[j - 1] * 3 + k], buffer[(seam[j] - 1) * 3 + k])
      }
    }
  }
})

test('walk and sprint keep cadence consistent and move the arms opposite the boots', () => {
  for (const sprint of [false, true]) {
    const keys = new Set(sprint ? ['KeyW', 'ShiftLeft'] : ['KeyW'])
    const speed = sprint ? SPRINT_SPEED : 3.05
    const pose = new Pose()
    for (const rate of [24, 60, 120]) {
      const p = new Player(flat)
      Object.assign(p, { yaw: 0, vz: speed })
      const hits = []
      for (let frame = 0; frame < 2 * rate; frame++) {
        p.move(1 / rate, keys, (...hit) => hits.push(hit), 0)
      }
      close(p.phase, (2 * speed) / (sprint ? 1.9 : 1.13))
      close(p.bob, 0)
      assert.equal(hits.length, Math.floor(p.phase))
      for (let i = 1; i < hits.length; i++) {
        close(hits[i][1] - hits[i - 1][1], sprint ? 1.9 : 1.13)
      }
      for (const phase of [0, 1]) {
        p.phase = phase
        pose.update(p, 0, 0)
        const depth = (joint) => pose.joints[4 * joint + 2]
        const boots = depth(12) - depth(5)
        assert.ok(boots * (depth(14) - depth(7)) < 0)
        assert.ok(boots * (depth(16) - depth(9)) < 0)
      }
    }
  }
})

test('swing is continuous through touchdown and rolls heel to toe on both sides', () => {
  const p = new Player(flat)
  p.yaw = 0
  for (const speed of [3.05, 6.6]) {
    p.vz = speed
    for (const side of [-1, 1]) {
      const contact = side < 0 ? 1 : 2
      const foot = (t) => footfall(p, side, contact + t)
      close(foot(0).lift, 0)
      close(foot(0).pitch, 0)
      assert.ok(foot(-0.35).pitch < 0)
      assert.ok(foot(0.92).pitch > 0)
      const dt = 0.00001
      const incoming = (foot(0).z - foot(-dt).z) / dt
      const planted = (foot(dt).z - foot(0).z) / dt
      assert.ok(Math.abs(incoming - planted) < 0.001)
    }
  }
})

test('an upright trained sandwalk breaks up footfalls without changing crossing speed or drifting the planted boot', () => {
  function walk(hz, trained) {
    const p = new Player(flat),
      keys = new Set(['KeyW', trained ? 'KeyX' : 'KeyC']),
      hits = []
    p.yaw = 0
    for (let frame = 0; frame < hz * 16; frame++) {
      p.move(
        1 / hz,
        keys,
        (x, z, yaw, side) => hits.push({ x, z, yaw, side, time: frame / hz }),
        1,
        1,
        1,
        trained,
      )
      if (frame > hz * 2 && p.phase % 1 < 0.32) {
        const last = hits.at(-1),
          foot = footfall(p, last.side)
        close(p.x + foot.x, last.x)
        close(p.z + foot.z, last.z)
        close(foot.yaw, last.yaw)
        close(foot.lift, 0)
      }
    }
    const spread = (key) => {
      const deltas = hits.slice(5).map((h, i) => h[key] - hits[i + 4][key])
      return Math.max(...deltas) - Math.min(...deltas)
    }
    assert.ok(trained ? p.stance > 1.41 : p.stance < 1.1)
    return { distance: p.z - 101, times: spread('time'), strides: spread('z') }
  }
  for (const hz of [24, 60, 120]) {
    const regular = walk(hz, false),
      broken = walk(hz, true)
    assert.ok(regular.times < 0.05 && regular.strides < 0.001)
    assert.ok(broken.times > 0.52 && broken.strides > 0.35)
    assert.ok(Math.abs(regular.distance - broken.distance) < 0.3)
  }
})

test('trained sprint preserves the irregular gait and nearly full running pace', () => {
  for (const hz of [25, 60, 120]) {
    const p = new Player(flat)
    p.yaw = 0
    const start = p.z
    const keys = new Set(['ShiftLeft', 'KeyX', 'KeyW'])
    for (let i = 0; i < 10 * hz; i++) p.move(1 / hz, keys, () => {}, 1, 1, 1, true)
    assert.ok(p.z - start > 71 && p.z - start < 79)
    assert.ok(p.shuffle > 0.99 && p.phase < 50)
  }
})

test('a latched sandwalk automatically leaves hard ground and resumes on sand', () => {
  const p = new Player({ ...flat, conditions: (x) => ({ rock: x > 0 }) })
  const keys = new Set(['KeyX', 'KeyW', 'ShiftLeft'])
  p.x = -1
  assert.equal(p.canSandwalk(keys), true)
  p.x = 1
  assert.equal(p.canSandwalk(keys), false)
  p.x = -1
  p.y = 3
  assert.equal(p.canSandwalk(keys), false)
  p.y = 0
  keys.add('KeyC')
  assert.equal(p.canSandwalk(keys), false)
  keys.delete('KeyC')
  assert.equal(p.canSandwalk(keys), true)
  keys.delete('KeyX')
  assert.equal(p.canSandwalk(keys), false)
})

test('suspensor thrust favours vertical lift at both speeds', () => {
  for (const boost of [false, true]) {
    const p = new Player(flat)
    p.floating = true
    const keys = new Set(['KeyW', 'Space'])
    if (boost) keys.add('ShiftLeft')
    for (let i = 0; i < 100; i++) p.move(0.04, keys, () => {}, 0)
    const speed = Math.hypot(p.vx, p.vz)
    assert.ok(speed > 4.9 && speed <= 10)
    assert.ok(p.vy > speed * 1.5)
  }
})
