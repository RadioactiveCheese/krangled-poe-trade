import type { Logger } from './RemoteLogger'

/**
 * uiohook-napi aborts the whole process when a listener throws, so the error
 * never reaches the `uncaughtException` logger. Log it instead.
 */
export function hookListener<E> (logger: Logger, source: string, fn: (e: E) => void) {
  return (e: E) => {
    try {
      fn(e)
    } catch (error) {
      logger.write(`error [${source}] ${(error as Error).stack}`)
    }
  }
}
