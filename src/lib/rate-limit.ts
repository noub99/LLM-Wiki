/**
 * In-memory per-provider rate limiter.
 *
 *   - rpm:         max requests per rolling 60-second window (0 = unlimited)
 *   - concurrency: max simultaneous in-flight requests        (0 or <1 = unlimited)
 *
 * Each call to `withRateLimit(providerId, opts, fn)` will block until both
 * limits permit it, then run `fn`. Settings are read fresh on every call,
 * so changes in the UI take effect immediately.
 */

interface ProviderState {
  /** timestamps (ms) of recent acquisitions, for RPM sliding window */
  recent: number[]
  /** number of currently in-flight calls */
  active: number
  /** FIFO queue of resolvers waiting for a slot */
  waiters: Array<() => void>
}

const STATE = new Map<string, ProviderState>()

function getState(providerId: string): ProviderState {
  let s = STATE.get(providerId)
  if (!s) {
    s = { recent: [], active: 0, waiters: [] }
    STATE.set(providerId, s)
  }
  return s
}

function pruneRecent(s: ProviderState, now: number) {
  const cutoff = now - 60_000
  while (s.recent.length > 0 && s.recent[0] < cutoff) s.recent.shift()
}

function tryAcquire(s: ProviderState, rpm: number, concurrency: number): boolean {
  const now = Date.now()
  pruneRecent(s, now)
  if (concurrency > 0 && s.active >= concurrency) return false
  if (rpm > 0 && s.recent.length >= rpm) return false
  s.recent.push(now)
  s.active++
  return true
}

function release(providerId: string) {
  const s = getState(providerId)
  s.active = Math.max(0, s.active - 1)
  // Wake the next waiter — they will re-check the limits themselves.
  const next = s.waiters.shift()
  if (next) next()
}

/**
 * Wait until both limits allow another call, then return.
 * Caller MUST invoke the returned `release` exactly once when done.
 */
export async function acquireSlot(
  providerId: string,
  opts: { rpm: number; concurrency: number },
): Promise<() => void> {
  const s = getState(providerId)

  while (!tryAcquire(s, opts.rpm, opts.concurrency)) {
    // If RPM is the blocker, schedule a wakeup when the oldest timestamp ages out.
    const now = Date.now()
    pruneRecent(s, now)
    const rpmFull = opts.rpm > 0 && s.recent.length >= opts.rpm
    const concurrencyFull = opts.concurrency > 0 && s.active >= opts.concurrency

    await new Promise<void>(resolve => {
      let timer: NodeJS.Timeout | null = null
      const wake = () => {
        if (timer) clearTimeout(timer)
        resolve()
      }
      s.waiters.push(wake)
      if (rpmFull && !concurrencyFull) {
        const wait = (s.recent[0] + 60_000) - now + 5
        timer = setTimeout(() => {
          // Remove ourselves from waiters if still queued
          const i = s.waiters.indexOf(wake)
          if (i >= 0) s.waiters.splice(i, 1)
          resolve()
        }, Math.max(wait, 10))
      }
    })
  }

  let released = false
  return () => {
    if (released) return
    released = true
    release(providerId)
  }
}

/**
 * Run `fn` while respecting the rate limits for `providerId`.
 * Always releases the slot on completion or error.
 */
export async function withRateLimit<T>(
  providerId: string,
  opts: { rpm: number; concurrency: number },
  fn: () => Promise<T>,
): Promise<T> {
  const releaseFn = await acquireSlot(providerId, opts)
  try {
    return await fn()
  } finally {
    releaseFn()
  }
}

/** Snapshot the current state for diagnostics. */
export function getRateLimitStatus(providerId: string) {
  const s = getState(providerId)
  pruneRecent(s, Date.now())
  return {
    activeRequests: s.active,
    requestsLastMinute: s.recent.length,
    queuedWaiters: s.waiters.length,
  }
}
