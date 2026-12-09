import type { AtelierDb } from './db'
import type { FileStore } from './file-store'
import type {
  Asset, Character, CharacterImage, Generation, Ingredient, ImageKind, NewAsset, NewGeneration,
  Project, Scene, TrashItem, TrashKind, Usage,
} from './types'

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
function row<T>(r: Record<string, unknown> | undefined): T | null {
  if (!r) return null
  const o: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(r)) o[camel(k)] = v
  if (typeof o.settings === 'string') o.settings = JSON.parse(o.settings)
  return o as T
}
const rows = <T>(rs: Record<string, unknown>[]) => rs.map(r => row<T>(r)!)

const TABLE: Record<TrashKind, string> = {
  project: 'project', asset: 'asset', character: 'character', scene: 'scene', generation: 'generation',
}
const CORBEILLE = '.corbeille/'

export class Repos {
  constructor(readonly db: AtelierDb, private files: FileStore) {}
  private now = () => Date.now()
  private id = () => crypto.randomUUID()

  // ---- projets
  createProject(name: string): Project {
    const id = this.id(), t = this.now()
    this.db.run('insert into project(id,name,created_at,updated_at) values(?,?,?,?)', [id, name, t, t])
    return this.getProject(id)!
  }
  getProject(id: string) {
    return row<Project>(this.db.all('select * from project where id=? and deleted_at is null', [id])[0])
  }
  listProjects() {
    return rows<Project>(this.db.all('select * from project where deleted_at is null order by updated_at desc'))
  }
  renameProject(id: string, name: string) {
    this.db.run('update project set name=?, updated_at=? where id=?', [name, this.now(), id])
  }
  touchProject(id: string) {
    this.db.run('update project set updated_at=? where id=?', [this.now(), id])
  }

  // ---- assets
  async addAsset(a: NewAsset, data: Uint8Array): Promise<Asset> {
    const id = this.id()
    const folder = a.folder ?? (a.origin === 'import' ? 'imports' : 'generations')
    const path = `projects/${a.projectId}/${folder}/${a.fileName ?? `${id}.${a.ext}`}`
    await this.files.write(path, data)
    this.db.run(
      'insert into asset(id,project_id,type,path,mime,width,height,duration,origin,created_at) values(?,?,?,?,?,?,?,?,?,?)',
      [id, a.projectId, a.type, path, a.mime, a.width ?? null, a.height ?? null, a.duration ?? null, a.origin, this.now()],
    )
    this.touchProject(a.projectId)
    return this.getAsset(id)!
  }
  getAsset(id: string) {
    return row<Asset>(this.db.all('select * from asset where id=? and deleted_at is null', [id])[0])
  }
  listAssets(projectId: string) {
    return rows<Asset>(this.db.all('select * from asset where project_id=? and deleted_at is null order by created_at desc', [projectId]))
  }
  readAsset(id: string) {
    const a = this.getAsset(id)
    return a ? this.files.read(a.path) : Promise.resolve(null)
  }

  // ---- personnages
  createCharacter(projectId: string, name: string): Character {
    const id = this.id()
    this.db.run('insert into character(id,project_id,name,created_at) values(?,?,?,?)', [id, projectId, name, this.now()])
    return this.getCharacter(id)!
  }
  getCharacter(id: string) {
    return row<Character>(this.db.all('select * from character where id=? and deleted_at is null', [id])[0])
  }
  listCharacters(projectId: string) {
    return rows<Character>(this.db.all('select * from character where project_id=? and deleted_at is null order by created_at', [projectId]))
  }
  updateCharacter(id: string, patch: Partial<Pick<Character, 'name' | 'infos' | 'voice' | 'favorite'>>) {
    for (const [k, v] of Object.entries(patch))
      if (['name', 'infos', 'voice', 'favorite'].includes(k)) this.db.run(`update character set ${k}=? where id=?`, [v, id])
  }
  nextImageIndex(characterId: string, kind: ImageKind) {
    return this.listCharacterImages(characterId, kind).length + 1
  }
  setCharacterImage(characterId: string, kind: ImageKind, assetId: string) {
    this.db.run('insert into character_image(id,character_id,kind,asset_id,created_at) values(?,?,?,?,?)',
      [this.id(), characterId, kind, assetId, this.now()])
    this.db.run(`update character set ${kind}_asset_id=? where id=?`, [assetId, characterId])
  }
  listCharacterImages(characterId: string, kind: ImageKind) {
    return rows<CharacterImage>(this.db.all(
      'select * from character_image where character_id=? and kind=? order by created_at, rowid', [characterId, kind]))
  }
  revertCharacterImage(characterId: string, kind: ImageKind, characterImageId: string) {
    const ci = this.db.all<{ asset_id: string }>('select asset_id from character_image where id=? and character_id=?', [characterImageId, characterId])[0]
    if (!ci) throw new Error('Version introuvable')
    this.db.run(`update character set ${kind}_asset_id=? where id=?`, [ci.asset_id, characterId])
  }

  // ---- scènes
  createScene(projectId: string, s: { name: string; description: string; assetId: string | null }): Scene {
    const id = this.id()
    this.db.run('insert into scene(id,project_id,name,description,asset_id,created_at) values(?,?,?,?,?,?)',
      [id, projectId, s.name, s.description, s.assetId, this.now()])
    return this.getScene(id)!
  }
  getScene(id: string) {
    return row<Scene>(this.db.all('select * from scene where id=? and deleted_at is null', [id])[0])
  }
  listScenes(projectId: string) {
    return rows<Scene>(this.db.all('select * from scene where project_id=? and deleted_at is null order by created_at', [projectId]))
  }
  updateScene(id: string, patch: Partial<Pick<Scene, 'name' | 'description' | 'assetId'>>) {
    const col = { name: 'name', description: 'description', assetId: 'asset_id' } as const
    for (const [k, v] of Object.entries(patch)) this.db.run(`update scene set ${col[k as keyof typeof col]}=? where id=?`, [v, id])
  }

  // ---- générations
  createGeneration(g: NewGeneration, ingredients: Ingredient[]): Generation {
    const id = this.id()
    this.db.run(
      `insert into generation(id,project_id,type,prompt,final_prompt,settings,status,created_at,target_character_id,target_kind)
       values(?,?,?,?,?,?,?,?,?,?)`,
      [id, g.projectId, g.type, g.prompt, g.finalPrompt, JSON.stringify(g.settings), 'en_attente', this.now(),
        g.targetCharacterId ?? null, g.targetKind ?? null],
    )
    ingredients.forEach((ing, i) =>
      this.db.run('insert into generation_ingredient(generation_id,type,ref_id,position) values(?,?,?,?)', [id, ing.type, ing.refId, i]))
    return this.getGeneration(id)!
  }
  getGeneration(id: string) {
    return row<Generation>(this.db.all('select * from generation where id=? and deleted_at is null', [id])[0])
  }
  listGenerations(projectId: string) {
    return rows<Generation>(this.db.all('select * from generation where project_id=? and deleted_at is null order by created_at desc, rowid desc', [projectId]))
  }
  listUnfinishedGenerations() {
    return rows<Generation>(this.db.all("select * from generation where status in ('en_attente','en_cours') and deleted_at is null"))
  }
  listPromptHistory(characterId: string) {
    return rows<Generation>(this.db.all('select * from generation where target_character_id=? and deleted_at is null order by created_at desc, rowid desc', [characterId]))
  }
  listIngredients(generationId: string): Ingredient[] {
    return this.db.all<{ type: Ingredient['type']; ref_id: string }>(
      'select type, ref_id from generation_ingredient where generation_id=? order by position', [generationId],
    ).map(r => ({ type: r.type, refId: r.ref_id }))
  }
  updateGeneration(id: string, patch: Partial<Pick<Generation, 'status' | 'error' | 'assetId' | 'startedAt' | 'finishedAt' | 'geminiUrl' | 'finalPrompt'>>) {
    const col: Record<string, string> = {
      status: 'status', error: 'error', assetId: 'asset_id', startedAt: 'started_at',
      finishedAt: 'finished_at', geminiUrl: 'gemini_url', finalPrompt: 'final_prompt',
    }
    for (const [k, v] of Object.entries(patch)) this.db.run(`update generation set ${col[k]}=? where id=?`, [v ?? null, id])
  }

  // ---- usages
  assetUsages(assetId: string): Usage[] {
    const out = new Map<string, Usage>()
    const add = (u: Usage) => out.set(`${u.kind}:${u.id}`, u)
    for (const r of this.db.all<{ id: string; name: string }>(
      `select distinct c.id, c.name from character c join character_image ci on ci.character_id=c.id
       where ci.asset_id=? and c.deleted_at is null`, [assetId])) add({ kind: 'character', ...r })
    for (const r of this.db.all<{ id: string; name: string }>(
      'select id, name from scene where asset_id=? and deleted_at is null', [assetId])) add({ kind: 'scene', ...r })
    for (const r of this.db.all<{ id: string; name: string }>(
      `select id, substr(prompt,1,40) as name from generation where deleted_at is null and
       (asset_id=? or id in (select generation_id from generation_ingredient where type='asset' and ref_id=?))`,
      [assetId, assetId])) add({ kind: 'generation', ...r })
    return [...out.values()]
  }

  // ---- corbeille
  async trashAsset(id: string) {
    const a = this.getAsset(id)
    if (!a) return
    if (await this.files.exists(a.path)) await this.files.move(a.path, CORBEILLE + a.path)
    this.db.run('update asset set deleted_at=? where id=?', [this.now(), id])
  }
  async trash(kind: TrashKind, id: string) {
    if (kind === 'asset') return this.trashAsset(id)
    this.db.run(`update ${TABLE[kind]} set deleted_at=? where id=?`, [this.now(), id])
  }
  async restore(kind: TrashKind, id: string) {
    if (kind === 'asset') {
      const a = row<Asset>(this.db.all('select * from asset where id=?', [id])[0])
      if (a && (await this.files.exists(CORBEILLE + a.path))) await this.files.move(CORBEILLE + a.path, a.path)
    }
    this.db.run(`update ${TABLE[kind]} set deleted_at=null where id=?`, [id])
  }
  listTrash(projectId: string): TrashItem[] {
    const q = (kind: TrashKind, nameExpr: string, where = 'project_id=?') =>
      this.db.all<{ id: string; name: string }>(
        `select id, ${nameExpr} as name from ${TABLE[kind]} where deleted_at is not null and ${where}`, [projectId],
      ).map(r => ({ kind, id: r.id, name: r.name }))
    return [
      ...q('asset', 'path'), ...q('character', 'name'), ...q('scene', 'name'), ...q('generation', 'substr(prompt,1,40)'),
    ]
  }
  async emptyTrash() {
    const deadAssets = this.db.all<{ id: string; path: string }>('select id, path from asset where deleted_at is not null')
    for (const a of deadAssets) await this.files.remove(CORBEILLE + a.path)
    this.db.run('delete from asset where deleted_at is not null')
    this.db.run('delete from character_image where character_id in (select id from character where deleted_at is not null)')
    this.db.run('delete from character where deleted_at is not null')
    this.db.run('delete from scene where deleted_at is not null')
    this.db.run('delete from generation_ingredient where generation_id in (select id from generation where deleted_at is not null)')
    this.db.run('delete from generation where deleted_at is not null')
    this.db.run('delete from project where deleted_at is not null')
  }
}
