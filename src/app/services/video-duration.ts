import { probeMedia } from '../../media/probe'
import type { Repos } from '../../storage/repos'

export async function ensureVideoDuration(repo: Repos, assetId: string) {
  const asset = repo.getAsset(assetId)
  if (asset?.type !== 'video') throw new Error('Vidéo source introuvable.')
  if (asset.duration && Number.isFinite(asset.duration) && asset.duration > 0) return asset
  const bytes = await repo.readAsset(assetId)
  if (!bytes) throw new Error('Le fichier vidéo est introuvable.')
  const info = await probeMedia(bytes, asset.mime)
  if (!info.durationSec || !Number.isFinite(info.durationSec) || info.durationSec <= 0) {
    throw new Error('Impossible de mesurer la durée de cette vidéo.')
  }
  repo.updateVideoMetadata(assetId, info.durationSec, info.width, info.height)
  const fresh = repo.getAsset(assetId)
  if (!fresh) throw new Error('Vidéo source introuvable.')
  return fresh
}
