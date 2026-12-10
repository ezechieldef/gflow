import type { AtelierDb } from './db'
import type { Asset, Generation, Montage, MontageClip, VideoRatio, StepDraft, StepIngredient, Storyboard, StoryboardStep } from './types'

type StepRow = Omit<StoryboardStep, 'ingredients'>

export class EditingRepos {
  constructor(private db: AtelierDb, private getAsset: (id: string) => Asset | null, private getGeneration: (id: string) => Generation | null) {}

  private record<T>(sql: string, params: unknown[]) {
    return this.db.all<T>(sql, params)[0] ?? null
  }

  private columns = 'id, project_id as projectId, name, ratio, created_at as createdAt, updated_at as updatedAt'

  getStoryboard(id: string) {
    return this.record<Storyboard>(`select ${this.columns} from storyboard where id=? and deleted_at is null`, [id])
  }

  listStoryboards(projectId: string) {
    return this.db.all<Storyboard & { stepCount: number; generatedCount: number }>(
      `select ${this.columns}, (select count(*) from storyboard_step where storyboard_id=s.id) stepCount,
       (select count(distinct st.id) from storyboard_step st join generation g on g.storyboard_step_id=st.id
        join asset a on a.id=g.asset_id where st.storyboard_id=s.id and g.status='terminée' and g.deleted_at is null and a.deleted_at is null) generatedCount
       from storyboard s where project_id=? and deleted_at is null order by updated_at desc`, [projectId])
  }

  private createStoryboardRecord(projectId: string, name: string, ratio: VideoRatio) {
    const id = crypto.randomUUID()
    const now = Date.now()
    this.db.run('insert into storyboard(id,project_id,name,ratio,created_at,updated_at) values(?,?,?,?,?,?)',
      [id, projectId, name.trim() || 'Nouveau storyboard', ratio, now, now])
    return id
  }

  createStoryboard(projectId: string, name: string, ratio: VideoRatio = '16:9') {
    return this.createStoryboardRecord(projectId, name, ratio)
  }

  updateStoryboard(id: string, name: string, ratio: VideoRatio) {
    if (!name.trim()) throw new Error('Donnez un nom au storyboard.')
    this.db.run('update storyboard set name=?, ratio=?, updated_at=? where id=? and deleted_at is null', [name.trim(), ratio, Date.now(), id])
  }

  private touchStoryboard(id: string) {
    this.db.run('update storyboard set updated_at=? where id=?', [Date.now(), id])
  }

  private stepColumns = 'id, storyboard_id as storyboardId, position, name, prompt, duration, retained_generation_id as retainedGenerationId'

  private stepIngredients(id: string) {
    return this.db.all<StepIngredient>(
      'select type, ref_id as refId from storyboard_step_ingredient where step_id=? order by position', [id])
  }

  getStep(id: string): StoryboardStep | null {
    const row = this.record<StepRow>(`select ${this.stepColumns} from storyboard_step where id=?`, [id])
    return row && { ...row, ingredients: this.stepIngredients(id) }
  }

  listSteps(id: string): StoryboardStep[] {
    return this.db.all<StepRow>(`select ${this.stepColumns} from storyboard_step where storyboard_id=? order by position`, [id])
      .map(row => ({ ...row, ingredients: this.stepIngredients(row.id) }))
  }

  private writeIngredients(id: string, ingredients: StepIngredient[]) {
    this.db.run('delete from storyboard_step_ingredient where step_id=?', [id])
    ingredients.forEach((item, index) => this.db.run('insert into storyboard_step_ingredient values(?,?,?,?)',
      [id, index + 1, item.type, item.refId]))
  }

  private insertStep(id: string, position: number, draft: StepDraft) {
    const stepId = crypto.randomUUID()
    this.db.run('insert into storyboard_step(id,storyboard_id,position,name,prompt,duration) values(?,?,?,?,?,?)',
      [stepId, id, position, draft.name.trim() || `Étape ${position}`, draft.prompt, draft.duration])
    return stepId
  }

  addStep(id: string) {
    if (!this.getStoryboard(id)) throw new Error('Storyboard introuvable.')
    const position = this.listSteps(id).length + 1
    return this.db.transaction(() => {
      const stepId = this.insertStep(id, position, { name: '', prompt: '', duration: null, ingredients: [] })
      this.touchStoryboard(id)
      return stepId
    })
  }

  private validateStep(step: StoryboardStep, draft: StepDraft, storyboard: Storyboard) {
    if (draft.duration !== null && (!Number.isSafeInteger(draft.duration) || draft.duration <= 0)) {
      throw new Error('La durée doit être un entier positif.')
    }
    if (draft.ingredients.length > 10) throw new Error('Une étape accepte 10 ingrédients au maximum.')
    for (const item of draft.ingredients) {
      if (!item.refId || step.ingredients.some(existing => existing.type === item.type && existing.refId === item.refId)) continue
      if (item.type === 'step') {
        const source = this.getStep(item.refId)
        if (!source || source.storyboardId !== step.storyboardId || source.position >= step.position) {
          throw new Error('Une référence vidéo doit viser une étape précédente.')
        }
      } else if (item.type === 'character') {
        if (!this.record('select id from character where id=? and project_id=? and deleted_at is null', [item.refId, storyboard.projectId])) {
          throw new Error('Personnage introuvable dans le projet.')
        }
      } else {
        const asset = this.getAsset(item.refId)
        if (asset?.type !== item.type || asset.projectId !== storyboard.projectId) throw new Error('Média introuvable dans le projet.')
      }
    }
  }

  updateStep(id: string, draft: StepDraft) {
    const step = this.getStep(id)
    const storyboard = step && this.getStoryboard(step.storyboardId)
    if (!step || !storyboard) throw new Error('Étape introuvable.')
    this.validateStep(step, draft, storyboard)
    this.db.transaction(() => {
      this.db.run('update storyboard_step set name=?, prompt=?, duration=? where id=?',
        [draft.name.trim() || `Étape ${step.position}`, draft.prompt, draft.duration, id])
      this.writeIngredients(id, draft.ingredients)
      this.touchStoryboard(step.storyboardId)
    })
  }

  /** À l’import, refId des références d’étape contient leur nouvelle position. */
  importSteps(projectId: string, name: string, drafts: StepDraft[], storyboardId?: string) {
    return this.db.transaction(() => {
      const id = storyboardId ?? this.createStoryboardRecord(projectId, name, '16:9')
      const storyboard = this.getStoryboard(id)
      if (!storyboard || storyboard.projectId !== projectId) throw new Error('Storyboard introuvable dans le projet.')
      this.clearSteps(id)
      const ids = drafts.map((draft, index) => this.insertStep(id, index + 1, draft))
      drafts.forEach((draft, index) => {
        const ingredients = draft.ingredients.map(item => item.type === 'step' && item.refId
          ? { ...item, refId: ids[Number(item.refId) - 1] ?? item.refId } : item)
        const step = this.getStep(ids[index])!
        this.validateStep(step, { ...draft, ingredients }, storyboard)
        this.writeIngredients(step.id, ingredients)
      })
      this.touchStoryboard(id)
      return id
    })
  }

  private clearSteps(id: string) {
    this.db.run('update generation set storyboard_step_id=null where storyboard_step_id in (select id from storyboard_step where storyboard_id=?)', [id])
    this.db.run('delete from storyboard_step_ingredient where step_id in (select id from storyboard_step where storyboard_id=?)', [id])
    this.db.run('delete from storyboard_step where storyboard_id=?', [id])
  }

  purgeStoryboards() {
    for (const row of this.db.all<{ id: string }>('select id from storyboard where deleted_at is not null')) {
      this.clearSteps(row.id)
      this.db.run('update montage set storyboard_id=null where storyboard_id=?', [row.id])
    }
    this.db.run('delete from storyboard where deleted_at is not null')
  }

  moveStep(id: string, offset: -1 | 1) {
    const step = this.getStep(id)
    if (!step || !this.getStoryboard(step.storyboardId)) throw new Error('Étape introuvable.')
    const steps = this.listSteps(step.storyboardId)
    const from = steps.findIndex(item => item.id === id)
    const to = from + offset
    if (to < 0 || to >= steps.length) return
    ;[steps[from], steps[to]] = [steps[to], steps[from]]
    const positions = new Map(steps.map((item, index) => [item.id, index + 1]))
    for (const item of steps) {
      if (item.ingredients.some(ref => ref.type === 'step' && ref.refId &&
        (positions.get(ref.refId) ?? Infinity) >= positions.get(item.id)!)) {
        throw new Error(`Déplacement impossible : « ${item.name} » doit rester après ses étapes sources.`)
      }
    }
    this.db.transaction(() => {
      for (const item of steps) this.db.run('update storyboard_step set position=? where id=?', [positions.get(item.id), item.id])
      this.touchStoryboard(step.storyboardId)
    })
  }

  removeStep(id: string) {
    const step = this.getStep(id)
    if (!step || !this.getStoryboard(step.storyboardId)) return
    this.db.transaction(() => {
      this.db.run("update storyboard_step_ingredient set ref_id=null where type='step' and ref_id=?", [id])
      this.db.run('delete from storyboard_step_ingredient where step_id=?', [id])
      this.db.run('update generation set storyboard_step_id=null where storyboard_step_id=?', [id])
      this.db.run('delete from storyboard_step where id=?', [id])
      this.db.run('update storyboard_step set position=position-1 where storyboard_id=? and position>?', [step.storyboardId, step.position])
      this.touchStoryboard(step.storyboardId)
    })
  }

  retainTake(stepId: string, generationId: string) {
    const step = this.getStep(stepId)
    const g = this.getGeneration(generationId)
    if (!step || g?.storyboardStepId !== stepId || g.status !== 'terminée' || !g.assetId || this.getAsset(g.assetId)?.type !== 'video') {
      throw new Error('Cette prise vidéo ne peut pas être retenue.')
    }
    this.db.run('update storyboard_step set retained_generation_id=? where id=?', [generationId, stepId])
    this.touchStoryboard(step.storyboardId)
  }

  /** Libère la prise retenue de l'étape si c'est celle-ci (avant de la mettre à la corbeille). */
  releaseTake(stepId: string, generationId: string) {
    const step = this.getStep(stepId)
    if (!step || step.retainedGenerationId !== generationId) return
    this.db.run('update storyboard_step set retained_generation_id=null where id=?', [stepId])
    this.touchStoryboard(step.storyboardId)
  }

  retainedAsset(step: StoryboardStep) {
    const g = step.retainedGenerationId ? this.getGeneration(step.retainedGenerationId) : null
    const asset = g?.status === 'terminée' && g.storyboardStepId === step.id && g.assetId ? this.getAsset(g.assetId) : null
    return asset?.type === 'video' ? asset : null
  }

  getMontage(id: string) {
    return this.record<Montage>(`select ${this.columns}, storyboard_id as storyboardId from montage where id=? and deleted_at is null`, [id])
  }

  listMontages(projectId: string) {
    return this.db.all<Montage & { duration: number; clipCount: number }>(
      `select ${this.columns}, storyboard_id as storyboardId,
       (select count(*) from montage_clip where montage_id=m.id) clipCount,
       coalesce((select sum((trim_end-trim_start)/speed) from montage_clip where montage_id=m.id),0) duration
       from montage m where project_id=? and deleted_at is null order by updated_at desc`, [projectId])
  }

  createMontage(projectId: string, name: string, ratio: VideoRatio = '16:9', storyboardId: string | null = null, assets: string[] = []) {
    return this.db.transaction(() => {
      const id = crypto.randomUUID()
      const now = Date.now()
      this.db.run('insert into montage(id,project_id,name,ratio,storyboard_id,created_at,updated_at) values(?,?,?,?,?,?,?)',
        [id, projectId, name.trim() || 'Nouveau montage', ratio, storyboardId, now, now])
      for (const assetId of assets) this.addClip(id, assetId)
      return id
    })
  }

  updateMontage(id: string, name: string, ratio: VideoRatio) {
    if (!name.trim()) throw new Error('Donnez un nom au montage.')
    this.db.run('update montage set name=?, ratio=?, updated_at=? where id=? and deleted_at is null', [name.trim(), ratio, Date.now(), id])
  }

  private touchMontage(id: string) {
    this.db.run('update montage set updated_at=? where id=?', [Date.now(), id])
  }

  listClips(id: string) {
    return this.db.all<MontageClip>(`select id, montage_id as montageId, position, asset_id as assetId,
      trim_start as trimStart, trim_end as trimEnd, speed from montage_clip where montage_id=? order by position`, [id])
  }

  private insertClip(id: string, position: number, assetId: string, start: number, end: number, speed: number) {
    const clipId = crypto.randomUUID()
    this.db.run('insert into montage_clip values(?,?,?,?,?,?,?)', [clipId, id, position, assetId, start, end, speed])
    this.touchMontage(id)
    return clipId
  }

  addClip(id: string, assetId: string) {
    const montage = this.getMontage(id)
    const asset = this.getAsset(assetId)
    if (!montage || !asset || asset.projectId !== montage.projectId || asset.type !== 'video') throw new Error('Vidéo introuvable dans le projet.')
    if (!asset.duration || !Number.isFinite(asset.duration) || asset.duration <= 0) throw new Error('La durée de cette vidéo est inconnue.')
    return this.insertClip(id, this.listClips(id).length + 1, assetId, 0, asset.duration, 1)
  }

  updateClip(montageId: string, id: string, start: number, end: number, speed: number) {
    const clip = this.listClips(montageId).find(item => item.id === id)
    const asset = clip && this.getAsset(clip.assetId)
    if (!clip || !asset?.duration) throw new Error('Vidéo source introuvable.')
    if (![start, end, speed].every(Number.isFinite) || start < 0 || end <= start || end > asset.duration || speed < .5 || speed > 3) {
      throw new Error('Vérifiez les bornes du rognage et la vitesse (×0,5 à ×3).')
    }
    this.db.run('update montage_clip set trim_start=?, trim_end=?, speed=? where id=?', [start, end, speed, id])
    this.touchMontage(montageId)
  }

  moveClip(id: string, fromId: string, toId: string) {
    const clips = this.listClips(id)
    const from = clips.findIndex(clip => clip.id === fromId)
    const to = clips.findIndex(clip => clip.id === toId)
    if (from < 0 || to < 0 || from === to) return
    const [clip] = clips.splice(from, 1)
    clips.splice(to, 0, clip)
    this.db.transaction(() => {
      clips.forEach((item, index) => this.db.run('update montage_clip set position=? where id=?', [index + 1, item.id]))
      this.touchMontage(id)
    })
  }

  duplicateClip(id: string, clipId: string) {
    const clip = this.listClips(id).find(item => item.id === clipId)
    if (!clip) throw new Error('Clip introuvable.')
    return this.db.transaction(() => {
      this.db.run('update montage_clip set position=position+1 where montage_id=? and position>?', [id, clip.position])
      return this.insertClip(id, clip.position + 1, clip.assetId, clip.trimStart, clip.trimEnd, clip.speed)
    })
  }

  removeClip(id: string, clipId: string) {
    const clip = this.listClips(id).find(item => item.id === clipId)
    if (!clip) return
    this.db.transaction(() => {
      this.db.run('delete from montage_clip where id=?', [clipId])
      this.db.run('update montage_clip set position=position-1 where montage_id=? and position>?', [id, clip.position])
      this.touchMontage(id)
    })
  }
}
