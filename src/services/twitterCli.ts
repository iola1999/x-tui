/**
 * Thin wrapper over twitter-cli. By default x-tui prefers a resident
 * `twitter daemon` child process to avoid repeated cold starts, but can
 * fall back to one-shot `twitter ... --json` invocations when needed.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type {
  FeedResponse,
  Tweet,
  TweetDetailResponse,
  UserResponse,
  WriteResponse,
} from '../types/tweet.js'
import {
  TwitterDaemonClient,
  TwitterDaemonRemoteError,
  TwitterDaemonTransportError,
} from './twitterDaemon.js'

type CliFailure = {
  exitCode: number
  args: string[]
  stderr: string
  stdout: string
}

// Bun replaces this constant with the filename produced by uv during packaging.
declare const BUNDLED_TWITTER_WHEEL: string

export function resolveTwitterCmd(
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync,
  moduleUrl = import.meta.url,
  wheel = typeof BUNDLED_TWITTER_WHEEL === 'string' ? BUNDLED_TWITTER_WHEEL : undefined,
): string[] {
  const override = env.X_TUI_TWITTER_CMD?.trim()
  if (override) return [override]

  if (wheel) {
    const dir = fileURLToPath(new URL('./twitter-cli/', moduleUrl))
    return [
      'uv', 'tool', 'run', '--isolated', '--no-config', '--python', '>=3.10',
      '--from', join(dir, wheel), '--constraints', join(dir, 'constraints.txt'), 'twitter',
    ]
  }

  const venv = fileURLToPath(new URL('../../vendor/twitter-cli/.venv/', moduleUrl))
  const vendored = process.platform === 'win32' ? join(venv, 'Scripts', 'twitter.exe') : join(venv, 'bin', 'twitter')
  return [exists(vendored) ? vendored : 'twitter']
}

export function describeCliFailure({ exitCode, stderr, stdout }: CliFailure): string | null {
  const combined = `${stderr}\n${stdout}`

  if (exitCode === 2 && /No such option:\s+--pages/i.test(combined)) {
    return `Installed twitter CLI does not support --pages. It may be too old or missing the x-tui extensions. x-tui needs a compatible twitter-cli with page-limit and daemon support. Set X_TUI_TWITTER_CMD to that binary or put it earlier on PATH.`
  }
  if (exitCode === 2 && /No such command ['"]daemon['"]/i.test(combined)) {
    return `Installed twitter CLI does not support the daemon subcommand. Set X_TUI_TWITTER_CMD to a compatible twitter-cli binary or update PATH to use it first.`
  }

  return null
}

let daemonDisabled = process.env.X_TUI_TWITTER_TRANSPORT === 'spawn'
const daemon = new TwitterDaemonClient(() =>
  Bun.spawn({
    cmd: [...resolveTwitterCmd(), 'daemon'],
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, NO_COLOR: '1' },
  }),
)

/** Classification used by the boot gate + toast surfaces to pick the
 *  right onboarding message. `cliMissing` means the binary wasn't on
 *  PATH; `notLoggedIn` means it ran but reported no session; `other` is
 *  everything else (network, rate-limit, parse errors). */
export type TwitterCliErrorKind = 'cliMissing' | 'notLoggedIn' | 'other'

const AUTH_RE = /not (?:logged|authenticated)|unauthenti|\b401\b|no session|no twitter cookies found|cookie expired or invalid/i

function classifyKind(opts: {
  enoent?: boolean
  stderr: string
  stdout: string
}): TwitterCliErrorKind {
  if (opts.enoent) return 'cliMissing'
  if (AUTH_RE.test(opts.stderr) || AUTH_RE.test(opts.stdout)) return 'notLoggedIn'
  return 'other'
}

export class TwitterCliError extends Error {
  readonly exitCode: number
  readonly stderr: string
  readonly stdout: string
  readonly args: string[]
  readonly kind: TwitterCliErrorKind
  /** Back-compat boolean for call sites that only care about auth. */
  readonly authMissing: boolean
  constructor(opts: {
    message: string
    exitCode: number
    stderr: string
    stdout: string
    args: string[]
    enoent?: boolean
  }) {
    super(opts.message)
    this.name = 'TwitterCliError'
    this.exitCode = opts.exitCode
    this.stderr = opts.stderr
    this.stdout = opts.stdout
    this.args = opts.args
    this.kind = classifyKind(opts)
    this.authMissing = this.kind === 'notLoggedIn'
  }
}

function daemonError(op: string, err: TwitterDaemonRemoteError): TwitterCliError {
  return new TwitterCliError({
    message: err.message,
    exitCode: 1,
    stderr: err.message,
    stdout: '',
    args: [op],
  })
}

/**
 * Spawn `twitter` with the given args (plus a guaranteed `--json`). Returns
 * parsed JSON of type T. Throws TwitterCliError for non-zero exits or parse
 * failures.
 */
export async function runTwitter<T>(
  args: string[],
  opts: { timeout?: number } = {},
): Promise<T> {
  const cmd = resolveTwitterCmd()
  const finalArgs = [args[0], '--json', ...args.slice(1)]
  let proc: Bun.Subprocess<'ignore', 'pipe', 'pipe'>
  try {
    proc = Bun.spawn({
      cmd: [...cmd, ...finalArgs],
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
      env: { ...process.env, NO_COLOR: '1' },
    })
  } catch (err) {
    const msg = (err as Error).message ?? String(err)
    throw new TwitterCliError({
      message: `cannot execute ${cmd[0]}: ${msg}`,
      exitCode: -1,
      stderr: msg,
      stdout: '',
      args: finalArgs,
      enoent: true,
    })
  }

  let killTimer: ReturnType<typeof setTimeout> | undefined
  if (opts.timeout) {
    killTimer = setTimeout(() => {
      try {
        proc.kill('SIGTERM')
      } catch {
        // best-effort
      }
    }, opts.timeout)
  }

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (killTimer) clearTimeout(killTimer)

  if (exitCode !== 0) {
    const helpful = describeCliFailure({
      exitCode,
      args: finalArgs,
      stderr: stderr.trim(),
      stdout: stdout.trim(),
    })
    let detail = ''
    try {
      const { error } = JSON.parse(stdout)
      detail = typeof error === 'string' ? error : error?.message
    } catch {
      // Click usage errors and Python startup failures only write to stderr.
    }
    detail ||= (stderr || stdout).trim().split(/\r?\n/).at(-1)?.trim() ?? ''
    throw new TwitterCliError({
      message: helpful ?? (detail || `twitter ${args[0]} exited ${exitCode}`),
      exitCode,
      stderr: stderr.trim(),
      stdout: stdout.trim(),
      args: finalArgs,
    })
  }

  try {
    return JSON.parse(stdout) as T
  } catch (err) {
    throw new TwitterCliError({
      message: `twitter ${args[0]} produced non-JSON output: ${(err as Error).message}`,
      exitCode: 0,
      stderr: stderr.trim(),
      stdout: stdout.trim(),
      args: finalArgs,
    })
  }
}

const readOperations = new Set([
  'whoami', 'feed', 'search', 'tweet_detail', 'tweet_head', 'bookmarks', 'user_profile', 'user_posts',
])

async function callTwitter<T>(
  op: string,
  params: Record<string, unknown>,
  spawnArgs: string[],
  opts: { timeout?: number } = {},
): Promise<T> {
  if (daemonDisabled) return runTwitter<T>(spawnArgs, opts)
  try {
    return await daemon.request<T>(op, params)
  } catch (err) {
    if (err instanceof TwitterDaemonRemoteError) throw daemonError(op, err)
    if (err instanceof TwitterDaemonTransportError) {
      daemonDisabled = true
      // A dropped response can follow a successful write. Replaying it can
      // publish the same post twice.
      if (!readOperations.has(op)) {
        throw new Error('Connection lost. Check X before retrying this action.')
      }
      return runTwitter<T>(spawnArgs, opts)
    }
    throw err
  }
}

// -- High-level API wrappers --------------------------------------------------

export async function whoami(): Promise<UserResponse['data']['user']> {
  const res = await callTwitter<UserResponse>('whoami', {}, ['whoami'])
  if (!res.ok) throw new Error(res.error ?? 'whoami failed')
  return res.data.user
}

function pickNextCursor(r: FeedResponse): string | undefined {
  return r.nextCursor ?? r.next_cursor ?? r.cursor ?? r.pagination?.nextCursor
}

export async function feed(
  opts: { cursor?: string; max?: number; fullText?: boolean } = {},
): Promise<{ tweets: Tweet[]; nextCursor?: string }> {
  const args = ['feed']
  if (opts.max) args.push('--max', String(opts.max))
  if (opts.cursor) args.push('--cursor', opts.cursor)
  if (opts.fullText) args.push('--full-text')
  const r = await callTwitter<FeedResponse>(
    'feed',
    { max: opts.max, cursor: opts.cursor, fullText: opts.fullText },
    args,
  )
  if (!r.ok) throw new Error(r.error ?? 'feed failed')
  return { tweets: r.data, nextCursor: pickNextCursor(r) }
}

export async function search(
  query: string,
  opts: {
    tab?: 'Top' | 'Latest'
    max?: number
    cursor?: string
    from?: string
    lang?: string
    since?: string
    until?: string
    hasImages?: boolean
    hasLinks?: boolean
    excludeRetweets?: boolean
    filter?: boolean
    fullText?: boolean
  } = {},
): Promise<{ tweets: Tweet[]; nextCursor?: string }> {
  const args = ['search']
  if (opts.tab) args.push('-t', opts.tab)
  if (opts.max) args.push('--max', String(opts.max))
  if (opts.cursor) args.push('--cursor', opts.cursor)
  if (opts.from) args.push('--from', opts.from)
  if (opts.lang) args.push('--lang', opts.lang)
  if (opts.since) args.push('--since', opts.since)
  if (opts.until) args.push('--until', opts.until)
  if (opts.hasImages) args.push('--has', 'images')
  if (opts.hasLinks) args.push('--has', 'links')
  if (opts.excludeRetweets) args.push('--exclude', 'retweets')
  if (opts.filter) args.push('--filter')
  if (opts.fullText) args.push('--full-text')
  args.push('--', query)
  const r = await callTwitter<FeedResponse>(
    'search',
    {
      query,
      tab: opts.tab,
      max: opts.max,
      cursor: opts.cursor,
      from: opts.from,
      lang: opts.lang,
      since: opts.since,
      until: opts.until,
      hasImages: opts.hasImages,
      hasLinks: opts.hasLinks,
      excludeRetweets: opts.excludeRetweets,
      filter: opts.filter,
      fullText: opts.fullText,
    },
    args,
  )
  if (!r.ok) throw new Error(r.error ?? 'search failed')
  return { tweets: r.data, nextCursor: pickNextCursor(r) }
}

/**
 * Normalize `twitter tweet <id> --json`'s `data` field into
 * `{ tweet, replies }`. twitter-cli 0.8 returns `data` as an array of tweets
 * with the requested one at index 0 and the thread replies after. Older drafts
 * used `{tweet, replies}`; we accept both to stay compatible.
 *
 * Exported purely for testing — the CLI wrapper is the real caller.
 */
export function pickTweetDetail(data: unknown, id: string): { tweet: Tweet; replies: Tweet[] } {
  if (Array.isArray(data)) {
    const [tweet, ...replies] = data as Tweet[]
    if (tweet?.id !== id) throw new Error(`tweet ${id} not found`)
    return { tweet, replies }
  }
  if (data && typeof data === 'object' && 'tweet' in data) {
    const d = data as { tweet?: Tweet; replies?: Tweet[] }
    if (d.tweet?.id !== id) throw new Error(`tweet ${id} not found`)
    return { tweet: d.tweet, replies: d.replies ?? [] }
  }
  throw new Error(`tweet ${id} not found`)
}

export async function tweetDetail(
  id: string,
  opts: { fullText?: boolean; max?: number; pages?: number } = {},
): Promise<{ tweet: Tweet; replies: Tweet[] }> {
  const args = ['tweet', id]
  if (opts.max) args.push('--max', String(opts.max))
  if (opts.pages) args.push('--pages', String(opts.pages))
  if (opts.fullText) args.push('--full-text')
  const r = await callTwitter<TweetDetailResponse>(
    'tweet_detail',
    { id, max: opts.max, pageLimit: opts.pages, fullText: opts.fullText },
    args,
  )
  if (!r.ok) throw new Error(r.error ?? 'tweet failed')
  return pickTweetDetail(r.data, id)
}

type TweetHeadResponse = { ok: boolean; data: { tweet: Tweet }; error?: string }

export async function tweetHead(id: string): Promise<Tweet> {
  const r = await callTwitter<TweetHeadResponse | TweetDetailResponse>(
    'tweet_head',
    { id },
    ['tweet', id, '--max', '1', '--pages', '1'],
  )
  if (!r.ok) throw new Error(r.error ?? 'tweet head failed')
  return pickTweetDetail(r.data, id).tweet
}

export async function bookmarks(
  opts: { max?: number; cursor?: string; fullText?: boolean } = {},
): Promise<{ tweets: Tweet[]; nextCursor?: string }> {
  const args = ['bookmarks']
  if (opts.max) args.push('--max', String(opts.max))
  if (opts.cursor) args.push('--cursor', opts.cursor)
  if (opts.fullText) args.push('--full-text')
  const r = await callTwitter<FeedResponse>(
    'bookmarks',
    { max: opts.max, cursor: opts.cursor, fullText: opts.fullText },
    args,
  )
  if (!r.ok) throw new Error(r.error ?? 'bookmarks failed')
  return { tweets: r.data, nextCursor: pickNextCursor(r) }
}

export async function userProfile(handle: string): Promise<UserResponse['data']['user']> {
  const normalized = handle.replace(/^@/, '')
  const r = await callTwitter<UserResponse>('user_profile', { handle: normalized }, ['user', normalized])
  if (!r.ok) throw new Error(r.error ?? 'user failed')
  return r.data.user
}

export async function userPosts(
  handle: string,
  opts: { max?: number; cursor?: string; fullText?: boolean } = {},
): Promise<{ tweets: Tweet[]; nextCursor?: string }> {
  const args = ['user-posts', handle.replace(/^@/, '')]
  if (opts.max) args.push('--max', String(opts.max))
  if (opts.cursor) args.push('--cursor', opts.cursor)
  if (opts.fullText) args.push('--full-text')
  const r = await callTwitter<FeedResponse>(
    'user_posts',
    { handle: handle.replace(/^@/, ''), max: opts.max, cursor: opts.cursor, fullText: opts.fullText },
    args,
  )
  if (!r.ok) throw new Error(r.error ?? 'user-posts failed')
  return { tweets: r.data, nextCursor: pickNextCursor(r) }
}

async function write(
  op: string,
  params: Record<string, unknown>,
  args: string[],
): Promise<void> {
  const r = await callTwitter<WriteResponse>(op, params, [op, ...args])
  if (!r.ok) throw new Error(r.error ?? (`${op} failed`))
}

export function like(id: string): Promise<void> {
  return write('like', { id }, [id])
}

export function unlike(id: string): Promise<void> {
  return write('unlike', { id }, [id])
}

export function retweet(id: string): Promise<void> {
  return write('retweet', { id }, [id])
}

export function unretweet(id: string): Promise<void> {
  return write('unretweet', { id }, [id])
}

export function bookmark(id: string): Promise<void> {
  return write('bookmark', { id }, [id])
}

export function unbookmark(id: string): Promise<void> {
  return write('unbookmark', { id }, [id])
}

export function follow(handle: string): Promise<void> {
  const normalized = handle.replace(/^@/, '')
  return write('follow', { handle: normalized }, [normalized])
}

export function unfollow(handle: string): Promise<void> {
  const normalized = handle.replace(/^@/, '')
  return write('unfollow', { handle: normalized }, [normalized])
}

function imageArgs(images: string[] = []): string[] {
  return images.flatMap(path => ['-i', path])
}

export function postTweet(
  text: string,
  opts: { images?: string[]; replyTo?: string } = {},
): Promise<void> {
  const args = imageArgs(opts.images)
  if (opts.replyTo) args.push('--reply-to', opts.replyTo)
  return write('post', { text, ...opts }, [...args, '--', text])
}

export function replyTweet(id: string, text: string, opts: { images?: string[] } = {}): Promise<void> {
  return write('reply', { id, text, ...opts }, [...imageArgs(opts.images), '--', id, text])
}

export function quoteTweet(id: string, text: string, opts: { images?: string[] } = {}): Promise<void> {
  return write('quote', { id, text, ...opts }, [...imageArgs(opts.images), '--', id, text])
}
