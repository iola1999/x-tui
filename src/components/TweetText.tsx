import type React from 'react'
import { useMemo } from 'react'
import { Link, Text, type RGBColor } from '@anthropic/ink'
import { useTwitterTheme } from '../theme/twitterTheme.js'

type Segment =
  | { kind: 'text'; value: string }
  | { kind: 'mention'; handle: string }
  | { kind: 'hashtag'; tag: string }
  | { kind: 'url'; url: string }

/**
 * Split tweet text into mention / hashtag / url spans. Exported for tests.
 * Deliberately regex-only — we don't need perfect RFC parsing, and whatever
 * the tweet CLI didn't pre-expand will stay as an `https://t.co/...`
 * short-link rendered via <Link>.
 */
export function tokenizeTweet(text: string): Segment[] {
  const segments: Segment[] = []
  const re = /(?<![A-Za-z0-9_])(@([A-Za-z0-9_]{1,30}))|(#([^\s#@]{1,60}))|((?:https?:\/\/)[^\s]+)/g
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index > last) segments.push({ kind: 'text', value: text.slice(last, m.index) })
    if (m[2]) {
      segments.push({ kind: 'mention', handle: m[2] })
    } else if (m[4]) {
      segments.push({ kind: 'hashtag', tag: m[4] })
    } else if (m[5]) {
      segments.push({ kind: 'url', url: m[5] })
    }
    last = m.index + m[0].length
  }
  if (last < text.length) segments.push({ kind: 'text', value: text.slice(last) })
  return segments
}

export function TweetText({ text, color }: { text: string; color?: RGBColor }): React.ReactNode {
  const colors = useTwitterTheme()
  const segments = useMemo(() => tokenizeTweet(text), [text])
  return (
    <Text color={color} wrap="wrap">
      {segments.map((s, i) => {
        switch (s.kind) {
          case 'mention':
            return (
              <Link key={i} url={`https://x.com/${s.handle}`}>
                <Text color={colors.blue}>@{s.handle}</Text>
              </Link>
            )
          case 'hashtag':
            return <Text key={i} color={colors.blue}>#{s.tag}</Text>
          case 'url':
            return (
              <Link key={i} url={s.url}>
                <Text color={colors.blue} underline>{s.url}</Text>
              </Link>
            )
        }
        return s.value
      })}
    </Text>
  )
}
