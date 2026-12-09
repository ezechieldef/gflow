import type { Repos } from '../storage/repos'

export async function downloadAsset(repos: Repos, assetId: string): Promise<void> {
  const asset = repos.getAsset(assetId)
  const bytes = asset ? await repos.readAsset(assetId) : null
  if (!asset || !bytes) throw new Error('Fichier introuvable : il a été déplacé ou supprimé.')
  downloadBlob(new Blob([bytes as BlobPart], { type: asset.mime }), asset.path.split('/').pop()!)
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
