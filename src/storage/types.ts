export type GenStatus = 'en_attente' | 'en_cours' | 'terminée' | 'échec' | 'annulée'
export type MediaKind = 'image' | 'video'
export type Ratio = '16:9' | '9:16'
export type ImageKind = 'portrait' | 'body'

export interface Project { id: string; name: string; createdAt: number; updatedAt: number }
export interface Asset {
  id: string; projectId: string; type: MediaKind; path: string; mime: string
  width: number | null; height: number | null; duration: number | null
  origin: 'import' | 'generation'; createdAt: number
}
export interface NewAsset {
  projectId: string; type: MediaKind; mime: string; origin: 'import' | 'generation'
  ext: string; width?: number; height?: number; duration?: number
  /** Dossier relatif au projet ; défaut : imports | generations selon l'origine. */
  folder?: string
  /** Nom de fichier ; défaut : <id>.<ext>. */
  fileName?: string
}
export interface Character {
  id: string; projectId: string; name: string; infos: string; voice: string
  portraitAssetId: string | null; bodyAssetId: string | null; favorite: number; createdAt: number
}
export interface CharacterImage { id: string; characterId: string; kind: ImageKind; assetId: string; createdAt: number }
export interface Scene { id: string; projectId: string; name: string; description: string; assetId: string | null; createdAt: number }
export interface Ingredient { type: 'character' | 'scene' | 'asset'; refId: string }
export interface GenSettings { ratio: Ratio; [k: string]: unknown }
export interface NewGeneration {
  projectId: string; type: MediaKind; prompt: string; finalPrompt: string; settings: GenSettings
  targetCharacterId?: string; targetKind?: ImageKind
}
export interface Generation {
  id: string; projectId: string; type: MediaKind; prompt: string; finalPrompt: string; settings: GenSettings
  status: GenStatus; error: string | null; assetId: string | null
  createdAt: number; startedAt: number | null; finishedAt: number | null; geminiUrl: string | null
  targetCharacterId: string | null; targetKind: ImageKind | null
}
export type TrashKind = 'project' | 'asset' | 'character' | 'scene' | 'generation'
export interface TrashItem { kind: TrashKind; id: string; name: string }
export interface Usage { kind: 'character' | 'scene' | 'generation'; id: string; name: string }
