import { TweetList } from '../components/TweetList.js'
import { useTweetThread } from '../state/useTweetThread.js'

export function TweetDetailScreen({ id }: { id: string }): React.ReactNode {
  const { entry, loading, error, refresh } = useTweetThread(id)
  return (
    <TweetList
      detail
      listKey={`replies:${id}`}
      tweets={entry?.tweets ?? []}
      loading={loading}
      error={error}
      onRefresh={refresh}
    />
  )
}
