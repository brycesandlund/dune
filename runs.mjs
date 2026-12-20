import { validAirframe } from './src/flight.ts'
import { newJourney, verifyJourney, validDamage, hooksDrawn } from './src/journey.ts'
import { openRidge } from './src/terrain.ts'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomInt } from 'node:crypto'
import { validVisit } from './src/exploration.ts'
import { district, equipment, station, reserve } from './src/sites.ts'
import { validWorm } from './src/worm.ts'
import { START } from './src/cycle.ts'

const token = () => randomBytes(24).toString('hex')
function ridgeSeed() {
  for (let n = 0; n < 64; n++) {
    const seed = randomInt(1, 2147483647)
    if (openRidge(seed, station(seed, 0, 0))) return seed
  }
  return 7109
}
const fresh = () => ({
  id: token(),
  seed: ridgeSeed(),
  seq: 0,
  calendar: randomInt(353),
  time: START,
  // Leave room for the full first ration at the flag on the ridge.
  water: 2 / 3,
  x: -1,
  z: 101,
  yaw: 0.04,
  pitch: -0.19,
  found: [],
  explored: [],
})

// Each anonymous key addresses only the latest state. A retired run ID
// cannot write into its successor, even from an old tab or a late beacon.
export function runStore(path) {
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE IF NOT EXISTS runs (session TEXT PRIMARY KEY, state TEXT NOT NULL)')
  const read = db.prepare('SELECT state FROM runs WHERE session=?')
  const write = db.prepare('INSERT OR REPLACE INTO runs VALUES (?, ?)')
  function update(session, change) {
    const row = read.get(session)
    let run = row ? JSON.parse(row.state) : fresh()
    run.explored ??= []
    if (change) {
      if (!row || change.id !== run.id) return null
      if (change.restart) {
        if (run.water !== 0 && !run.swallowed && !run.journey?.defeat) return null
        run = fresh()
      } else {
        const { seq, x, z, yaw, pitch, time, water, found, visits = [], receipt } = change
        // A successful write may have lost its reply. Only re-acknowledge
        // its receipt, never reapply the delta or revive a retired run.
        if (receipt !== undefined) {
          if (typeof receipt !== 'string' || !/^[a-f0-9]{32}$/.test(receipt)) return null
          if (seq === run.seq && run.receipt === receipt) return run
          if (seq !== run.seq + 1) return null
          run.receipt = receipt
        }
        if (
          !Number.isSafeInteger(seq) ||
          seq <= run.seq ||
          run.water === 0 ||
          run.swallowed ||
          run.journey?.defeat ||
          (change.worm !== undefined && !validWorm(change.worm, equipment(run.found).thumper)) ||
          (change.swallowed !== undefined && typeof change.swallowed !== 'boolean') ||
          ![x, z, yaw, pitch, time, water].every(Number.isFinite) ||
          Math.abs(x) > 1e6 ||
          Math.abs(z) > 1e6 ||
          Math.abs(pitch) > 1.55 ||
          time < run.time ||
          time > 1e9 ||
          water < 0 ||
          water > 1 ||
          !Array.isArray(visits) ||
          visits.length > 512 ||
          !Array.isArray(found) ||
          found.length < run.found.length ||
          found.length > run.found.length + 1 ||
          run.found.some((key, i) => found[i] !== key)
        )
          return null
        let extra = 0
        if (found.length > run.found.length) {
          const site = district(run.seed, Math.round(x / 440), Math.round(z / 440)).find(
            ({ id }) => id === found.at(-1),
          )
          if (
            !site ||
            run.found.includes(site.id) ||
            (site.item && equipment(run.found)[site.item]) ||
            Math.hypot(x - site.x, z - site.z) > 3.5
          )
            return null
          if (!site.item) extra = reserve
        }
        const mount = (w) => w?.charges?.find?.((c) => c.hooks)?.radius ?? 0
        const radius = Math.max(mount(run.worm), mount(change.worm))
        const transit = !!radius || run.journey?.flight?.piloted || change.journey?.flight?.piloted
        if (run.journey && !change.journey) return null
        if (change.impacts !== undefined) {
          if (
            !change.journey ||
            typeof change.journey !== 'object' ||
            change.journey.damage !== undefined ||
            !validDamage(undefined, change.impacts)
          )
            return null
          change.journey = { ...change.journey, damage: { ...run.journey?.damage, ...change.impacts } }
        }
        if (change.journey === null) return null
        if (change.journey !== undefined) {
          if (!validAirframe(run.journey?.flight, change.journey?.flight, { x, z }, time - run.time))
            return null
          const when = change.journey.releasedAt
          if (when !== run.journey?.releasedAt && (when > time || when < run.time)) return null
          const credit = verifyJourney(run.journey ?? newJourney(), change.journey, run.seed, { x, z })
          if (credit === null) return null
          run.journey = change.journey
          extra += credit
        }
        if (
          mount(change.worm) &&
          (!run.journey || !hooksDrawn(run.journey) || run.journey.flight?.piloted)
        )
          return null
        if (water > run.water + extra + 1e-10) return null
        // Overlapping keepalive requests may repeat unacknowledged cells.
        if (visits.length) {
          const known = new Set(run.explored)
          for (const key of visits) {
            if (known.has(key)) continue
            if (!validVisit(key, x, z, time - run.time, transit, radius)) return null
            known.add(key)
          }
          run.explored = [...known]
        }
        if (change.worm) run.worm = change.worm
        if (change.swallowed) run.swallowed = true
        Object.assign(run, { seq, x, z, yaw, pitch, time, water, found })
      }
    }
    if (!row || change) write.run(session, JSON.stringify(run))
    return run
  }
  return { update, close: () => db.close() }
}

export function api(store) {
  return async (req, res, next) => {
    if (req.url !== '/api/run') return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    const fail = (code) => {
      res.statusCode = code
      res.end('{}')
    }
    if (!['GET', 'POST'].includes(req.method)) return fail(405)
    if (req.headers['sec-fetch-site'] === 'cross-site') return fail(403)
    const session = req.headers.cookie?.match(/(?:^|; *)erg=([a-f0-9]{48})(?:;|$)/)?.[1]
    try {
      let change
      if (req.method === 'POST') {
        if (!session || req.headers['content-type'] !== 'application/json') return fail(403)
        let raw = ''
        for await (const part of req) {
          raw += part
          if (raw.length > 32768) return fail(413)
        }
        change = JSON.parse(raw)
        if (!change || typeof change !== 'object') return fail(400)
      }
      const key = session ?? token()
      const state = store.update(key, change)
      if (!state) return fail(409)
      if (!session)
        res.setHeader(
          'Set-Cookie',
          'erg=' +
            key +
            '; Max-Age=31536000; Path=/api; HttpOnly; SameSite=Strict' +
            (req.socket.encrypted ? '; Secure' : ''),
        )
      // A checkpoint acknowledges the delta. Only a load needs the whole map.
      // The receipt is only needed by the writer on retry.
      const { receipt: _, ...visible } = state
      res.end(JSON.stringify(change && !change.restart ? { seq: state.seq } : visible))
    } catch (error) {
      if (error instanceof SyntaxError) return fail(400)
      console.error(error)
      fail(500)
    }
  }
}
