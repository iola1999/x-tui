import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { extname, join } from 'node:path'
import { fetch } from 'undici'

const CACHE_DIR = process.env.X_TUI_CACHE_DIR ?? join(homedir(), '.cache', 'x-tui', 'media')
const inflight = new Map<string, Promise<Buffer>>()

async function loadMedia(url: string): Promise<Buffer> {
  const ext = extname(new URL(url).pathname) || '.bin'
  const key = createHash('sha1').update(url).digest('hex').slice(0, 16)
  const dest = join(CACHE_DIR, key + ext)
  const cached = await readFile(dest).catch(() => null)
  if (cached?.length) return cached

  const res = await fetch(url, {
    headers: { 'User-Agent': 'x-tui/0.1' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) {
    await res.body?.cancel()
    throw new Error(`Image request failed (HTTP ${res.status})`)
  }
  const bytes = Buffer.from(await res.arrayBuffer())
  if (!bytes.length) throw new Error('Empty image')

  // A second process must never see a partial download. Cache failures still allow display.
  const temp = `${dest}.${randomUUID()}`
  try {
    await mkdir(CACHE_DIR, { recursive: true })
    await writeFile(temp, bytes)
    await rename(temp, dest)
  } catch {
    await unlink(temp).catch(() => {})
  }
  return bytes
}

export function getMediaBuffer(url: string): Promise<Buffer> {
  const existing = inflight.get(url)
  if (existing) return existing
  const pending = loadMedia(url).finally(() => inflight.delete(url))
  inflight.set(url, pending)
  return pending
}
