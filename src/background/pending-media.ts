import type { RunResult } from '../messaging/protocol'
import { swAll, swDelete, swPut } from './sw-store'

export interface PendingResult { generationId: string; result: RunResult }

export const putPending = (p: PendingResult) => swPut('pending', p.generationId, p)
export const dropPending = (generationId: string) => swDelete('pending', generationId)
export const listPending = async (): Promise<PendingResult[]> => (await swAll<PendingResult>('pending')).map(([, v]) => v)
