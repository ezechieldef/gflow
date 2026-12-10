import type { MediaKind, Ratio } from '../storage/types'

export type ErrorCode = 'refus' | 'quota' | 'interface' | 'timeout' | 'annulée'

export interface TaskFile { name: string; mime: string; b64: string }
export interface GenTask {
  generationId: string
  kind: MediaKind
  prompt: string
  ratio: Ratio
  files: TaskFile[]
  timeoutMs: number
  keepTabOpen: boolean
  /** Active « Discussion temporaire » dans Gemini avant d'écrire (la discussion n'apparaît pas dans l'historique). */
  temporaryChat?: boolean
  /** Compte Google de Gemini : 0 = premier compte connecté (/u/0/), 1 = deuxième… */
  accountIndex?: number
}

export interface MediaResult { mime: string; b64: string; geminiUrl?: string }
export type RunResult = ({ ok: true } & MediaResult) | { ok: false; code: ErrorCode; message: string }

export type AppToSw =
  | { t: 'enqueue'; task: GenTask }
  | { t: 'cancel'; generationId: string }
  | { t: 'resume' }
  | { t: 'state?' }
  | { t: 'claim-pending' }
  | { t: 'ack'; generationId: string }

export interface QueueState { current: string | null; queued: string[]; paused: boolean }

export type SwToApp =
  | ({ t: 'state' } & QueueState)
  | ({ t: 'result'; generationId: string } & RunResult)

export type SwToCs = { t: 'run'; task: GenTask }
export type CsToSw =
  | { t: 'ready' }
  | { t: 'progress'; step: string }
  | { t: 'done'; mediaUrl: string; geminiUrl?: string }
  | { t: 'error'; code: Exclude<ErrorCode, 'timeout' | 'annulée'>; message: string }
