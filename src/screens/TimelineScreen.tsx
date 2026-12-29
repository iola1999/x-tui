import { bookmarks, feed } from '../services/twitterCli.js'
import { TweetList } from '../components/TweetList.js'
import { useListData } from '../state/listCache.js'

const fetchFeed = (cursor?: string) => feed({ max: 30, cursor })
const fetchBookmarks = (cursor?: string) => bookmarks({ max: 30, cursor })

export function TimelineScreen({ source }: { source: 'feed' | 'bookmarks' }): React.ReactNode {
  const home = source === 'feed'
  const { entry, loading, loadingMore, error, refresh, loadMore } = useListData(
    source,
    home ? fetchFeed : fetchBookmarks,
  )
  const tweets = entry?.tweets ?? []
  return (
    <TweetList
      listKey={source}
      tweets={tweets}
      loading={loadingMore || (loading && !tweets.length)}
      error={error}
      emptyMessage={home ? 'No tweets on your timeline yet.' : "You haven't bookmarked anything."}
      onRefresh={refresh}
      onReachEnd={loadMore}
    />
  )
}
