import { openRidge } from './src/terrain.ts'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, randomInt } from 'node:crypto'
import { station, reserve } from './src/sites.ts'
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
  water: 1,
  x: -1,
  z: 101,
  yaw: 0.04,
  pitch: -0.19,
  found: [],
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
    if (change) {
      if (!row || change.id !== run.id) return null
      if (change.restart) {
        if (run.water !== 0) return null
        run = fresh()
      } else {
        const { seq, x, z, yaw, pitch, time, water, found } = change
        if (
          !Number.isSafeInteger(seq) ||
          seq <= run.seq ||
          run.water === 0 ||
          ![x, z, yaw, pitch, time, water].every(Number.isFinite) ||
          Math.abs(x) > 1e6 ||
          Math.abs(z) > 1e6 ||
          Math.abs(pitch) > 1.55 ||
          time < run.time ||
          time > 1e9 ||
          water < 0 ||
          water > 1 ||
          !Array.isArray(found) ||
          found.length < run.found.length ||
          found.length > run.found.length + 1 ||
          run.found.some((key, i) => found[i] !== key)
        )
          return null
        let extra = 0
        if (found.length > run.found.length) {
          const i = Math.round(x / 440),
            j = Math.round(z / 440),
            key = i + ',' + j
          const site = station(run.seed, i, j)
          if (
            found.at(-1) !== key ||
            run.found.includes(key) ||
            Math.hypot(x - site.x, z - site.z) > 3.5
          )
            return null
          extra = reserve
        }
        if (water > run.water + extra) return null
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
          if (raw.length > 16384) return fail(413)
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
      res.end(JSON.stringify(state))
    } catch (error) {
      if (error instanceof SyntaxError) return fail(400)
      console.error(error)
      fail(500)
    }
  }
}
