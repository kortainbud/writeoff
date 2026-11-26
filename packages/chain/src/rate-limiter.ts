/**
 * In-process token bucket. One instance per worker process, sized to the Helius plan's RPS.
 * Phase 1 later swaps this for a Postgres-backed limiter shared by all workers (BLUEPRINT §6.3).
 */
export interface RateLimiter {
  take(): Promise<void>;
}

export function createTokenBucket(
  ratePerSecond: number,
  now: () => number = () => Date.now(),
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): RateLimiter {
  if (!(ratePerSecond > 0)) throw new RangeError("ratePerSecond must be > 0");
  const capacity = Math.max(1, Math.floor(ratePerSecond));
  let tokens = capacity;
  let last = now();
  let queue: Promise<void> = Promise.resolve();

  const refill = () => {
    const t = now();
    tokens = Math.min(capacity, tokens + ((t - last) / 1000) * ratePerSecond);
    last = t;
  };

  return {
    take() {
      // Serialise waiters so callers are served in order.
      const next = queue.then(async () => {
        refill();
        while (tokens < 1) {
          await sleep(Math.ceil(((1 - tokens) / ratePerSecond) * 1000));
          refill();
        }
        tokens -= 1;
      });
      queue = next.catch(() => undefined);
      return next;
    },
  };
}
