import { AdapterError, createGeminiAdapter } from './gemini-adapter'
import { fromB64, toB64 } from '../messaging/bytes'
import type { CsToSw, GenTask, SwToCs } from '../messaging/protocol'

const adapter = createGeminiAdapter(document)
const send = (m: CsToSw) => chrome.runtime.sendMessage(m).catch(() => {})

async function run(task: GenTask) {
  let step = 'init'
  try {
    const files = task.files.map(f => new File([fromB64(f.b64) as BlobPart], f.name, { type: f.mime }))
    step = 'selectMode'; await send({ t: 'progress', step }); await adapter.selectMode(task.kind)
    step = 'attachFiles'; await send({ t: 'progress', step }); await adapter.attachFiles(files)
    step = 'typePrompt'; await send({ t: 'progress', step }); await adapter.typePrompt(task.prompt)
    step = 'send'; await send({ t: 'progress', step }); await adapter.send()
    step = 'awaitOutcome'; await send({ t: 'progress', step })
    const out = await adapter.awaitOutcome(task.kind, task.timeoutMs)
    if (!out.ok) return send({ t: 'error', code: out.code, message: out.message })
    step = 'fetchMedia'; await send({ t: 'progress', step })
    const m = await adapter.fetchMedia(out.media)
    await send({ t: 'done', mime: m.mime, b64: toB64(m.bytes), geminiUrl: adapter.conversationUrl() ?? undefined })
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
