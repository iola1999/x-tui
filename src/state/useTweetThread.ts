import { useCallback } from 'react'
import { tweetDetail, tweetHead } from '../services/twitterCli.js'
import { useListData } from './listCache.js'

export function useTweetThread(id: string | null, preview = false) {
  const fetchHead = useCallback(() => tweetHead(id!), [id])
  const fetchThread = useCallback(async () => {
    const { tweet, replies } = await tweetDetail(id!, { pages: 1 })
    return { tweets: [tweet, ...replies] }
  }, [id])
  return useListData(id ? `replies:${id}` : null, fetchThread, { fetchHead: preview ? undefined : fetchHead })
}
