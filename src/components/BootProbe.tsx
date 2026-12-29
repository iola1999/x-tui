import { useRef } from 'react'
import { useKeybinding } from '@anthropic/ink'
import { TwitterCliError, whoami } from '../services/twitterCli.js'
import { setBootError, useStore } from '../state/store.js'

/** The first list request checks access. Only the blocked screen owns this retry. */
export function BootProbe(): null {
  const blocked = useStore(s => !!s.bootError)
  const retrying = useRef(false)
  useKeybinding(
    'app:refresh',
    async () => {
      if (retrying.current) return
      retrying.current = true
      try {
        await whoami()
        setBootError(null)
      } catch (error) {
        setBootError({
          kind: error instanceof TwitterCliError ? error.kind : 'other',
          message: error instanceof Error ? error.message : String(error),
        })
      } finally {
        retrying.current = false
      }
    },
    { context: 'Global', isActive: blocked },
  )
  return null
}
