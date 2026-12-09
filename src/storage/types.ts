export type GenStatus = 'en_attente' | 'en_cours' | 'terminée' | 'échec' | 'annulée'
export type MediaKind = 'image' | 'video'
export type Ratio = '1:1' | '9:16' | '3:4' | '4:3' | '16:9'
/** Formats acceptés pour les vidéos, storyboards et montages (Gemini ne produit que ces deux-là). */
export type VideoRatio = '9:16' | '16:9'
export type ImageKind = 'portrait' | 'body'

export interface Project { id: string; name: string; createdAt: number; updatedAt: number }
export interface Asset {
  id: string; projectId: string; type: MediaKind; path: string; mime: string
  width: number | null; height: number | null; duration: number | null
  origin: 'import' | 'generation' | 'montage'; createdAt: number
}
export interface NewAsset {
  projectId: string; type: MediaKind; mime: string; origin: 'import' | 'generation' | 'montage'
  ext: string; width?: number; height?: number; duration?: number
  /** Dossier relatif au projet ; défaut : imports | generations | exports selon l'origine. */
  folder?: string
  /** Nom de fichier ; défaut : <id>.<ext>. */
  fileName?: string
}
export interface Character {
  id: string; projectId: string; name: string; infos: string; voice: string
  portraitAssetId: string | null; bodyAssetId: string | null; favorite: number; createdAt: number
}
export interface CharacterImage { id: string; characterId: string; kind: ImageKind; assetId: string; createdAt: number }
export interface Ingredient { type: 'character' | 'asset'; refId: string }
export interface GenSettings { ratio: Ratio; [k: string]: unknown }
export interface NewGeneration {
  projectId: string; type: MediaKind; prompt: string; finalPrompt: string; settings: GenSettings
  targetCharacterId?: string; targetKind?: ImageKind; storyboardStepId?: string
}
export interface Generation {
  id: string; projectId: string; type: MediaKind; prompt: string; finalPrompt: string; settings: GenSettings
  status: GenStatus; error: string | null; assetId: string | null
  createdAt: number; startedAt: number | null; finishedAt: number | null; geminiUrl: string | null
  targetCharacterId: string | null; targetKind: ImageKind | null; storyboardStepId: string | null
}
export type TrashKind = 'project' | 'asset' | 'character' | 'generation' | 'storyboard' | 'montage'
export interface TrashItem { kind: TrashKind; id: string; name: string }
export interface Usage { kind: 'character' | 'generation' | 'storyboard' | 'montage'; id: string; name: string }

export interface Storyboard {
  id: string; projectId: string; name: string; ratio: VideoRatio; createdAt: number; updatedAt: number
}
export interface StoryboardStep {
  id: string; storyboardId: string; position: number; name: string; prompt: string
  duration: number | null; retainedGenerationId: string | null; ingredients: StepIngredient[]
}
export interface StepIngredient { type: 'character' | 'step' | 'image' | 'video'; refId: string | null }
export type StepDraft = Pick<StoryboardStep, 'name' | 'prompt' | 'duration' | 'ingredients'>
export interface Montage extends Storyboard { storyboardId: string | null }
export interface MontageClip {
  id: string; montageId: string; position: number; assetId: string; trimStart: number; trimEnd: number; speed: number
}
