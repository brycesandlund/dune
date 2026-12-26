import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

const digest = (text) => createHash('sha256').update(text).digest('hex')
const fresh = () => randomBytes(32).toString('hex')
const normalize = (key) => key.replace(/[\s-]/g, '').toUpperCase()

export class WorldBusy extends Error {
  constructor() {
    super('World already active on another host')
  }
}

// Browser cookies and recovery codes are independent bearer credentials.
// A world seed or an avatar ID never grants access to someone else's life.
export function openStore(path = process.env.ERG_DB || join(homedir(), '.sirocco-worlds.sqlite')) {
  const db = new DatabaseSync(path)
  const host = randomUUID()
  db.exec(`
    PRAGMA busy_timeout=1500;
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS local_world (slot INTEGER PRIMARY KEY, seed INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS travellers (owner TEXT PRIMARY KEY, recovery TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS devices (digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES travellers(owner));
    CREATE TABLE IF NOT EXISTS worlds (seed INTEGER PRIMARY KEY, state TEXT, host TEXT, lease INTEGER);
    CREATE TABLE IF NOT EXISTS lives (
      seed INTEGER NOT NULL REFERENCES worlds(seed), owner TEXT NOT NULL REFERENCES travellers(owner),
      name TEXT NOT NULL, state TEXT NOT NULL, touched INTEGER NOT NULL,
      PRIMARY KEY(seed,owner)
    );
    CREATE INDEX IF NOT EXISTS life_index ON lives(owner,touched DESC);
  `)
  const sql = (statement) => db.prepare(statement)
  function transaction(body) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const out = body()
      db.exec('COMMIT')
      return out
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function device(owner) {
    const token = fresh()
    sql('INSERT INTO devices VALUES(?,?)').run(digest(token), owner)
    return { owner, token }
  }
  const findDevice = sql('SELECT owner FROM devices WHERE digest=?')
  const created = sql('SELECT 1 FROM worlds WHERE seed=? AND state IS NOT NULL')
  const acquire = sql(`INSERT INTO worlds (seed,host,lease) VALUES (?,?,?)
    ON CONFLICT(seed) DO UPDATE SET host=excluded.host,lease=excluded.lease
    WHERE worlds.host IS NULL OR worlds.lease<=? OR worlds.host=excluded.host RETURNING state`)
  const update = sql('UPDATE worlds SET state=?, host=?, lease=? WHERE seed=? AND host=?')
  const put = sql(`INSERT INTO lives(seed,owner,name,state,touched) VALUES(?,?,?,?,?)
    ON CONFLICT(seed,owner) DO UPDATE SET name=excluded.name,state=excluded.state,touched=excluded.touched`)
  const retire = sql('DELETE FROM lives WHERE seed=? AND owner=?')
  return {
    currentWorld(fallback) {
      sql('INSERT OR IGNORE INTO local_world VALUES(1,?)').run(fallback)
      return sql('SELECT seed FROM local_world WHERE slot=1').get().seed
    },
    destination(seed) {
      return sql("SELECT json_extract(state,'$.nextSeed') AS dest FROM worlds WHERE seed=?").get(seed)
        ?.dest
    },
    replaceWorld(seed) {
      sql('UPDATE local_world SET seed=? WHERE slot=1').run(seed)
    },
    owner(token) {
      return token && findDevice.get(digest(token))?.owner
    },
    create() {
      return transaction(() => {
        const id = randomUUID()
        sql('INSERT INTO travellers(owner) VALUES(?)').run(id)
        return device(id)
      })
    },
    key(owner) {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      const key = Array.from(randomBytes(30), (n) => alphabet[n % 32]).join('')
      sql('UPDATE travellers SET recovery=? WHERE owner=?').run(digest(key), owner)
      return key.match(/.{5}/g).join('-')
    },
    recover(key) {
      const row = sql('SELECT owner FROM travellers WHERE recovery=?').get(digest(normalize(key)))
      return row && device(row.owner)
    },
    list(owner) {
      return sql(`SELECT seed, json_extract(state,'$.identity') AS identity, json_extract(state,'$.down.left') AS remaining
        FROM lives WHERE owner=? ORDER BY touched DESC`)
        .all(owner)
        .map((row) => ({
          ...JSON.parse(row.identity),
          seed: row.seed,
          down: row.remaining !== null,
          left: row.remaining ?? 0,
        }))
    },
    character(seed, owner) {
      const row = sql('SELECT state FROM lives WHERE seed=? AND owner=?').get(seed, owner)
      return row ? JSON.parse(row.state) : undefined
    },
    names(seed) {
      return new Set(
        sql('SELECT name FROM lives WHERE seed=?')
          .all(seed)
          .map((row) => row.name),
      )
    },
    // A second process may serve different seeds using this file, but it
    // must never simulate the same one or overwrite the active host.
    exists(seed) {
      return !!created.get(seed)
    },
    acquire(seed, now) {
      const row = acquire.get(seed, host, now + 8000, now)
      if (!row) throw new WorldBusy()
      return row.state ? JSON.parse(row.state) : undefined
    },
    commit(room, now, release = false) {
      const state = JSON.stringify(room.save())
      const records = new Map(room.departures)
      for (const [id, t] of room.party) records.set(id, t.save())
      transaction(() => {
        if (!update.run(state, release ? null : host, release ? 0 : now + 8000, room.seed, host).changes)
          throw new Error('World is owned by another host')
        for (const [id, life] of records) {
          if (life) put.run(room.seed, id, life.identity.name, JSON.stringify(life), now)
          else retire.run(room.seed, id)
        }
      })
      room.departures.clear()
      room.dirty = false
    },
    close() {
      sql('UPDATE worlds SET host=NULL, lease=0 WHERE host=?').run(host)
      db.close()
    },
  }
}
