import type { Dialogue } from '../../server/parley.ts'

// Only the host's unsaved diagnostic visits use HTTP. In a shared
// world the server always constructs the prompt after checking unlocks.
export async function practiceProvider(): Promise<string | undefined> {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return
  try {
    const r = await fetch('/api/rehearsal', { cache: 'no-store', signal: AbortSignal.timeout(2600) })
    if (r.status === 200) return (await r.json()).provider
  } catch {
    /* A static preview can still use authored conversations. */
  }
}
export const practiceVoice: Dialogue = async (prompt, signal) => {
  const r = await fetch('/api/rehearsal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(prompt),
    signal,
  })
  if (r.status === 200) return r.json()
}
