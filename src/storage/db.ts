import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
import type { FileStore } from './file-store'

export const DB_FILE = 'atelier.sqlite'
const DEBOUNCE_MS = 300

const MIGRATIONS: string[] = [
  `
  create table project (id text primary key, name text not null, created_at integer not null, updated_at integer not null, deleted_at integer);
  create table asset (
    id text primary key, project_id text not null, type text not null check (type in ('image','video')),
    path text not null, mime text not null, width integer, height integer, duration real,
    origin text not null check (origin in ('import','generation')), created_at integer not null, deleted_at integer);
  create table character (
    id text primary key, project_id text not null, name text not null, infos text not null default '', voice text not null default '',
    portrait_asset_id text, body_asset_id text, favorite integer not null default 0, created_at integer not null, deleted_at integer);
  create table character_image (
    id text primary key, character_id text not null, kind text not null check (kind in ('portrait','body')),
    asset_id text not null, created_at integer not null);
  create table scene (
    id text primary key, project_id text not null, name text not null, description text not null default '',
    asset_id text, created_at integer not null, deleted_at integer);
  create table generation (
    id text primary key, project_id text not null, type text not null check (type in ('image','video')),
    prompt text not null, final_prompt text not null, settings text not null default '{}',
    status text not null, error text, asset_id text, created_at integer not null, started_at integer, finished_at integer,
    gemini_url text, target_character_id text, target_kind text, deleted_at integer);
  create table generation_ingredient (
    generation_id text not null, type text not null check (type in ('character','scene','asset')),
    ref_id text not null, position integer not null);
  create index idx_asset_project on asset(project_id);
  create index idx_gen_project on generation(project_id);
  create index idx_gen_target on generation(target_character_id);
  `,
]

export interface OpenOptions {
  wasmBinary?: ArrayBuffer
  locateFile?: (file: string) => string
  /** Appelée quand une écriture différée (debounce) échoue : les données restent en mémoire et seront réessayées. */
  onError?: (e: Error) => void
}

let sqlPromise: Promise<SqlJsStatic> | null = null
function loadSql(opts: OpenOptions) {
  sqlPromise ??= initSqlJs({ wasmBinary: opts.wasmBinary, locateFile: opts.locateFile } as any)
  return sqlPromise
}

export class AtelierDb {
  private timer: ReturnType<typeof setTimeout> | null = null
  private dirty = false
  private chain: Promise<void> = Promise.resolve()

  private constructor(private db: Database, private store: FileStore, private onError?: (e: Error) => void) {}

  static async open(store: FileStore, opts: OpenOptions = {}): Promise<AtelierDb> {
    const SQL = await loadSql(opts)
    const bytes = await store.read(DB_FILE)
    const inst = new AtelierDb(bytes ? new SQL.Database(bytes) : new SQL.Database(), store, opts.onError)
    const migrated = inst.migrate()
    if (!bytes || migrated) await inst.flush(true)
    return inst
  }

  private migrate(): boolean {
    const v = (this.db.exec('pragma user_version')[0].values[0][0] as number) ?? 0
    if (v >= MIGRATIONS.length) return false
    for (let i = v; i < MIGRATIONS.length; i++) this.db.exec(MIGRATIONS[i])
    this.db.exec(`pragma user_version = ${MIGRATIONS.length}`)
    return true
  }

  run(sql: string, params: unknown[] = []): void {
    this.db.run(sql, params as any)
    this.dirty = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush().catch(e => (this.onError ?? console.error)(e as Error)), DEBOUNCE_MS)
  }

  all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
    const st = this.db.prepare(sql)
    try {
      st.bind(params as any)
      const out: T[] = []
      while (st.step()) out.push(st.getAsObject() as T)
      return out
    } finally {
      st.free()
    }
  }

  /** Force l'écriture atomique ; sérialisée pour ne jamais chevaucher deux écritures. */
  flush(force = false): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    const next = this.chain.then(async () => {
      if (!this.dirty && !force) return
      const data = this.db.export()
      await this.store.writeAtomic(DB_FILE, data)
      this.dirty = false
    })
    this.chain = next.catch(() => {})
    return next
  }

  async close(): Promise<void> {
    await this.flush()
    this.db.close()
  }
}
