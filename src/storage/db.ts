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
  `
  delete from generation_ingredient where type='scene';
  drop table scene;
  alter table generation_ingredient rename to generation_ingredient_v1;
  create table generation_ingredient (
    generation_id text not null, type text not null check (type in ('character','asset')),
    ref_id text not null, position integer not null);
  insert into generation_ingredient select * from generation_ingredient_v1;
  drop table generation_ingredient_v1;

  alter table asset rename to asset_v1;
  create table asset (
    id text primary key, project_id text not null, type text not null check (type in ('image','video')),
    path text not null, mime text not null, width integer, height integer, duration real,
    origin text not null check (origin in ('import','generation','montage')), created_at integer not null, deleted_at integer);
  insert into asset select * from asset_v1;
  drop table asset_v1;
  create index idx_asset_project on asset(project_id);

  create table storyboard (
    id text primary key, project_id text not null, name text not null,
    ratio text not null default '16:9' check (ratio in ('16:9','9:16')),
    created_at integer not null, updated_at integer not null, deleted_at integer);
  create table storyboard_step (
    id text primary key, storyboard_id text not null, position integer not null,
    name text not null, prompt text not null, duration integer check (duration > 0), retained_generation_id text);
  create table storyboard_step_ingredient (
    step_id text not null, position integer not null, type text not null check (type in ('character','step','image','video')),
    ref_id text, primary key (step_id, position));
  alter table generation add column storyboard_step_id text;
  create index idx_generation_step on generation(storyboard_step_id);
  create index idx_storyboard_project on storyboard(project_id);
  create index idx_storyboard_order on storyboard_step(storyboard_id, position);
  create index idx_storyboard_ref on storyboard_step_ingredient(type, ref_id);

  create table montage (
    id text primary key, project_id text not null, name text not null,
    ratio text not null default '16:9' check (ratio in ('16:9','9:16')), storyboard_id text,
    created_at integer not null, updated_at integer not null, deleted_at integer);
  create table montage_clip (
    id text primary key, montage_id text not null, position integer not null, asset_id text not null,
    trim_start real not null check (trim_start >= 0), trim_end real not null check (trim_end > trim_start),
    speed real not null check (speed between .5 and 3));
  create index idx_montage_project on montage(project_id);
  create index idx_montage_order on montage_clip(montage_id, position);
  create index idx_montage_asset on montage_clip(asset_id);
  `,
  `
  create table setting (key text primary key, value text not null);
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
  private revision = 0
  private savedRevision = 0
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
    this.transaction(() => {
      for (let i = v; i < MIGRATIONS.length; i++) this.db.exec(MIGRATIONS[i])
      this.db.exec(`pragma user_version = ${MIGRATIONS.length}`)
    })
    return true
  }

  transaction<T>(work: () => T): T {
    this.db.run('begin')
    try {
      const result = work()
      this.db.run('commit')
      return result
    } catch (error) {
      this.db.run('rollback')
      throw error
    }
  }

  run(sql: string, params: unknown[] = []): void {
    this.db.run(sql, params as any)
    this.revision++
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
      if (this.revision === this.savedRevision && !force) return
      const revision = this.revision
      const data = this.db.export()
      await this.store.writeAtomic(DB_FILE, data)
      this.savedRevision = revision
    })
    this.chain = next.catch(() => {})
    return next
  }

  async close(): Promise<void> {
    await this.flush()
    this.db.close()
  }
}
