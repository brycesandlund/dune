import test from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../server/room.ts'
import { Snapshot } from '../server/snapshot.ts'
import { act, validInput, canShare } from '../server/commands.ts'
import { city, buriedLoot, burrows, chamber, crewCamp, localBasins } from '../src/landmarks.ts'
import { equipment, reserve } from '../src/sites.ts'
import { rackId } from '../src/online/protocol.ts'
import { purse, salvagePay, wares } from '../src/market.ts'
import { award, has } from '../src/journey.ts'
import { rackSupply } from '../src/provisions.ts'
import { magazines } from '../src/stores.ts'

function place(room, t, x, z, yaw = 0) {
  Object.assign(t.p, { x, z, y: room.field.floor(x, z), yaw, airborne: false, vx: 0, vz: 0, vy: 0 })
  t.syncTarget()
}
function stand(room, t, i = 5, s = 1) {
  place(room, t, city.x + 93.5 + 49 * i + 0.61 * s, city.z + 38.9 * s, s > 0 ? 0 : Math.PI)
  room.tick(40)
  return 'stall/' + s + '/' + i
}
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' vs ' + y)
const copy = (value) => JSON.parse(JSON.stringify(value))

test('all twelve traders can take a purchase over a counter without sharing wallets', () => {
  const room = new Room(7109)
  const t = room.join('one', 'woman', 0),
    other = room.join('two', 'man', 0)
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const id = stand(room, t, i, s)
      assert.ok(room.people.has(id))
      t.j.solari = purse
      t.j.flasks = 0
      act(room, t, { kind: 'buy', id, item: 'water', cost: -100 })
      assert.equal(t.j.solari, purse - wares.water.cost)
      assert.equal(t.j.flasks, 1)
    }
  assert.equal(other.j.solari, purse)
  assert.equal(other.j.flasks ?? 0, 0)
})
test('market stock applies to the same equipment and save as found supplies', () => {
  const r = new Room(7109),
    t = r.join('one', 'woman', 0)
  const id = stand(r, t)
  const buy = (item) => act(r, t, { kind: 'buy', item, id })
  const wallet = new Snapshot()
  assert.equal(wallet.frame(r, t).inventory.solari, 100)
  buy('stillsuit')
  assert.ok(t.life.stillsuit && has(t.j, 'stillsuit'))
  buy('stillsuit')
  buy('maula')
  assert.ok(!has(t.j, 'maula'))
  buy('hydration')
  buy('hydration')
  buy('water')
  assert.ok(equipment(t.found).hydration)
  const balance = purse - wares.stillsuit.cost - wares.hydration.cost - wares.water.cost
  assert.equal(t.j.solari, balance)
  assert.equal(wallet.frame(r, t).inventory.solari, balance)
  const saved = copy(t.save())
  const back = new Room(r.seed, copy(r.save())).join('one', 'woman', 100, saved)
  assert.equal(back.j.solari, balance)
  assert.equal(back.j.flasks, 1)
  assert.ok(back.life.stillsuit)
  assert.ok(equipment(back.found).hydration)
})
test('traders serve only nearby travellers and charge only for a usable item', () => {
  const r = new Room(7109),
    t = r.join('one', 'woman', 0)
  const id = stand(r, t)
  const buy = (item, to = id) => act(r, t, { kind: 'buy', item, id: to })
  buy('fuel')
  buy('ammo')
  buy('scope', 'buyer/1/5')
  buy('scope', 'stall/1/0')
  buy('burner')
  buy('cutter')
  assert.equal(t.j.solari, purse)
  award(t.j, 'suspensor')
  t.j.fuel = 0.05
  buy('fuel')
  buy('fuel')
  assert.equal(t.j.fuel, 1)
  buy('maula')
  assert.equal(t.j.equipped, 'maula')
  t.j.ammo = { maula: { loaded: 3, spare: 0 } }
  buy('ammo')
  buy('ammo')
  assert.equal(t.j.ammo.maula.spare, magazines.maula.spare)
  assert.equal(t.j.ammo.maula.loaded, 3)
  assert.equal(t.j.solari, purse - wares.maula.cost - wares.fuel.cost - wares.ammo.cost)
  r.people.get(id).hp = 0
  buy('water')
  assert.equal(t.j.flasks ?? 0, 0)
})
test('water sharing conserves water, never gives away the last 10%, and packs flasks separately', () => {
  const r = new Room(7109),
    a = r.join('one', 'woman', 0),
    b = r.join('two', 'man', 0)
  place(r, a, 0, 100)
  place(r, b, 0, 101)
  a.life.water = 0.39
  b.life.water = 0.5
  a.j.flasks = 0
  const send = (gift) => act(r, a, { kind: 'share', gift, id: b.identity.id })
  const frame = new Snapshot().frame(r, a)
  assert.deepEqual(frame.self.share, [
    { id: b.identity.id, name: b.identity.name, water: 50, flasks: 0 },
  ])
  send('water')
  near(a.life.water, 0.19)
  near(b.life.water, 0.7)
  send('water')
  send('water')
  near(a.life.water, 0.1)
  near(b.life.water, 0.79)
  a.life.water = 1
  b.life.water = 0.93
  send('water')
  near(a.life.water, 0.93)
  near(b.life.water, 1)
  a.j.flasks = 2
  b.j.flasks = 2
  send('flask')
  send('flask')
  assert.equal(b.j.flasks, 3)
  assert.equal(a.j.flasks, 1)
  b.j.flasks = 0
  b.life.water = 0.2
  send('flask')
  send('flask')
  near(b.life.water, 0.2 + reserve)
  assert.equal(a.j.flasks, 0)
  assert.equal(b.j.flasks, 0)
})
test('water transfer rechecks both players and the line of sight when the action arrives', () => {
  const r = new Room(7109),
    a = r.join('one', 'woman', 0),
    b = r.join('two', 'man', 0)
  place(r, a, 0, 100)
  place(r, b, 0, 102)
  a.j.flasks = 2
  const give = { kind: 'share', gift: 'flask', id: b.identity.id }
  assert.equal(canShare(a, b), true)
  assert.equal(canShare(a, a), false)
  const trace = a.battle.world.trace
  a.battle.world.trace = () => 0.2
  act(r, a, give)
  a.battle.world.trace = trace
  place(r, b, 0, 104)
  act(r, a, give)
  place(r, b, 0, 101)
  r.down(b, 'combat', 100)
  act(r, a, give)
  assert.equal(new Snapshot().frame(r, a).self.share, undefined)
  b.revive()
  r.leave('two', 120)
  act(r, a, give)
  assert.equal(a.j.flasks, 2)
  assert.equal(b.j.flasks ?? 0, 0)
})
test('a field journal is personal loot with one shared copy, persistent until a new life', () => {
  const r = new Room(7109)
  const a = r.join('one', 'woman', 0),
    b = r.join('two', 'man', 0)
  const journals = buriedLoot().filter((q) => q.id === 'notes')
  assert.equal(journals.length, 1)
  const item = journals[0],
    id = rackId(item)
  assert.equal(chamber(item.x, item.z), burrows[1])
  assert.ok(!has(a.j, 'notes') && !has(b.j, 'notes'))
  place(r, a, item.x, item.z + 2, Math.PI)
  place(r, b, item.x + 1.5, item.z + 1.5, Math.PI)
  r.tick(40)
  assert.equal(rackSupply(r, id, 'notes').count, 1)
  for (const person of [a, b]) act(r, person, { kind: 'take', id })
  assert.equal(rackSupply(r, id, 'notes').count, 0)
  assert.ok(has(a.j, 'notes') && !has(b.j, 'notes'))
  assert.ok(has(new Snapshot().frame(r, a).inventory, 'notes'))
  assert.ok(!has(new Snapshot().frame(r, b).inventory, 'notes'))
  const saved = new Room(r.seed, copy(r.save()))
  const back = saved.join('one', 'woman', 50, copy(a.save()))
  assert.ok(has(back.j, 'notes'))
  assert.equal(rackSupply(saved, id, 'notes').count, 0)
  saved.down(back, 'combat', 100)
  const fresh = saved.respawn('one', back.identity.id, 150)
  assert.ok(!has(fresh.j, 'notes'))
})

test('special weapons are reachable in their halls, with a single burner and no copies at harvesters', () => {
  const items = buriedLoot()
  assert.equal(items.filter((q) => q.id === 'burner').length, 1)
  assert.equal(items.filter((q) => q.id === 'cutter').length, burrows.filter((b) => !b.vault).length)
  for (const item of items.filter((q) => q.id === 'burner' || q.id === 'cutter')) {
    const r = new Room(7109),
      t = r.join('one', 'woman', 0)
    const b = chamber(item.x, item.z)
    const id = rackId(item)
    assert.equal(b.vault, item.id === 'burner')
    place(r, t, item.x - 1.45 * Math.sign(item.x - b.x), item.z)
    r.tick(40)
    const take = { kind: 'take', id }
    assert.equal(rackSupply({ provisions: 16, spent: r.spent }, id, item.id).count, 1)
    act(r, t, take)
    assert.ok(has(t.j, item.id), b.name)
    assert.equal(t.j.solari, purse + salvagePay)
    assert.ok(copy(t.save()).salvaged.includes(id))
    act(r, t, take)
    assert.equal(t.j.solari, purse + salvagePay)
  }
  const fields = localBasins(7109, -173, 274)
  assert.ok(fields.some((b) => b.rich))
  for (const b of fields) {
    const items = crewCamp(b, 16).map((q) => q.id)
    assert.ok(!items.includes('cutter') && !items.includes('burner'))
    if (b.rich) assert.ok(items.includes('maula') && items.includes('lasgun'))
  }
})
test('wire commands validate the gift and allow only public market stock', () => {
  const ok = (action) =>
    validInput({ type: 'input', mask: 0, seq: 1, yaw: 0, pitch: 0, actions: [action] })
  for (const item of Object.keys(wares)) assert.ok(ok({ kind: 'buy', id: 'stall/1/5', item }))
  for (const item of ['constructor', '__proto__', 'cutter', 'burner', 1])
    assert.ok(!ok({ kind: 'buy', id: 'stall/1/5', item }))
  assert.ok(ok({ kind: 'share', id: 'other', gift: 'flask' }))
  assert.ok(!ok({ kind: 'share', id: 'other', gift: 0 }))
})

test('a market beacon is affordable, goes to the hand and cannot be double charged', () => {
  const room = new Room(7109)
  const t = room.join('visitor', 'man', 0)
  const id = stand(room, t)
  const buy = { kind: 'buy', id, item: 'beacon' }
  act(room, t, buy)
  act(room, t, buy)
  assert.equal(t.j.solari, purse - 20)
  assert.ok(has(t.j, 'beacon'))
  assert.equal(t.j.tool, 'beacon')
  act(room, t, { kind: 'beacon' })
  assert.ok(t.beacon)
  const back = new Room(room.seed, copy(room.save())).join('visitor', 'man', 500, copy(t.save()))
  assert.equal(back.j.tool, 'beacon')
  assert.ok(!back.beacon)
})
test('a new traveller can buy and equip one Hunter-Seeker and keep it on rejoin', () => {
  const room = new Room(7109)
  const t = room.join('visitor', 'man', 0)
  const buy = { kind: 'buy', id: stand(room, t), item: 'seeker' }
  act(room, t, buy)
  act(room, t, buy)
  assert.equal(t.j.solari, purse - 80)
  assert.equal(t.j.tool, 'seeker')
  const back = new Room(room.seed, copy(room.save())).join('visitor', 'man', 500, copy(t.save()))
  assert.ok(has(back.j, 'seeker'))
  assert.equal(back.j.tool, 'seeker')
})
