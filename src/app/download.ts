import type { Repos } from '../storage/repos'

export async function downloadAsset(repos: Repos, assetId: string): Promise<void> {
  const asset = repos.getAsset(assetId)
  const bytes = asset ? await repos.readAsset(assetId) : null
  if (!asset || !bytes) throw new Error('Fichier introuvable : il a été déplacé ou supprimé.')
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: asset.mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = asset.path.split('/').pop()!
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
