import { AdapterError, createGeminiAdapter } from './gemini-adapter'
import { fromB64 } from '../messaging/bytes'
import type { CsToSw, GenTask, SwToCs } from '../messaging/protocol'

const adapter = createGeminiAdapter(document)
const send = (m: CsToSw) => chrome.runtime.sendMessage(m).catch(() => {})

async function run(task: GenTask) {
  let step = 'init'
  try {
    const files = task.files.map(f => new File([fromB64(f.b64) as BlobPart], f.name, { type: f.mime }))
    if (task.temporaryChat) { step = 'temporaryChat'; await send({ t: 'progress', step }); await adapter.enableTemporaryChat() }
    step = 'selectMode'; await send({ t: 'progress', step }); await adapter.selectMode(task.kind)
    step = 'selectRatio'; await send({ t: 'progress', step })
    const ratioSet = await adapter.selectRatio(task.kind, task.ratio)
    // Pour une vidéo, le prompt seul ne fixe pas l'orientation : mieux vaut échouer que consommer du quota dans le mauvais format.
    if (!ratioSet && task.kind === 'video' && task.ratio === '9:16') {
      return send({ t: 'error', code: 'interface', message: `Interface Gemini non reconnue : impossible de choisir le format Portrait (9:16). ${adapter.describeRatioUi()}` })
    }
    step = 'attachFiles'; await send({ t: 'progress', step }); await adapter.attachFiles(files)
    step = 'typePrompt'; await send({ t: 'progress', step }); await adapter.typePrompt(task.prompt)
    step = 'send'; await send({ t: 'progress', step }); await adapter.send(files.some(file => file.type.startsWith('video/')) ? 120_000 : undefined)
    step = 'awaitOutcome'; await send({ t: 'progress', step })
    const out = await adapter.awaitOutcome(task.kind, task.timeoutMs)
    if (!out.ok) return send({ t: 'error', code: out.code, message: out.message })
    // Le téléchargement des octets se fait dans le service worker : la page ne peut pas lire ces URL (CORS).
    await send({ t: 'done', mediaUrl: out.media.url, geminiUrl: adapter.conversationUrl() ?? undefined })
  } catch (e) {
    const code = e instanceof AdapterError ? e.code : 'interface'
    const msg = e instanceof AdapterError ? e.message : `Erreur à l’étape « ${step} » : ${(e as Error).message}`
    await send({ t: 'error', code, message: msg })
  }
}

chrome.runtime.onMessage.addListener((msg: SwToCs) => {
  if (msg?.t === 'run') void run(msg.task)
})

// Annonce « prêt » quand l'interface est utilisable ; le service worker ignore les onglets qu'il n'a pas ouverts.
adapter.waitUntilReady(60_000).then(() => send({ t: 'ready' })).catch(() => {})
