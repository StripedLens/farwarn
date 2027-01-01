// server/src/concurrency.js
// Zero-dependency bounded concurrency pool helper for Cloudflare Workers & Node.js.

/**
 * Parses a positive integer concurrency limit from an environment variable or raw value,
 * falling back to `fallback` when missing/invalid and capping at `max`.
 */
export function parseConcurrencyLimit(rawValue, fallback, max = 64) {
  const parsed = Number.parseInt(String(rawValue ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

/**
 * Waits for work another request started, but only for `waitMs`.
 *
 * On Cloudflare Workers, a request that is cancelled takes its unfinished work with it: the promise never settles and
 * its `finally` never runs. Anyone awaiting that promise directly would hang for the life of the isolate.
 *
 * Returns { settled: true, value } (or throws what the work threw), or { settled: false } once the wait runs out.
 */
export async function waitForSharedWork(promise, waitMs) {
  let timer;
  const gaveUp = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ settled: false }), waitMs);
  });
  try {
    return await Promise.race([promise.then((value) => ({ settled: true, value })), gaveUp]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs an async `workerFn(item, index)` across `items` with at most `concurrency`
 * operations in flight at a time.
 *
 * Returns a Promise.allSettled-shaped array preserving exact input order:
 *   { status: "fulfilled", value } | { status: "rejected", reason }
 *
 * Errors in one item are isolated and never abort or stall other items.
 */
export async function runWithConcurrency(items, concurrency, workerFn) {
  const list = Array.isArray(items) ? items : Array.from(items || []);
  if (list.length === 0) {
    return [];
  }

  const parsedLimit =
    Number.isFinite(Number(concurrency)) && Number(concurrency) >= 1 ? Math.floor(Number(concurrency)) : 1;
  const maxWorkers = Math.max(1, Math.min(list.length, parsedLimit));

  const results = new Array(list.length);
  let nextIndex = 0;

  const worker = async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= list.length) return;
      try {
        const value = await workerFn(list[idx], idx);
        results[idx] = { status: "fulfilled", value };
      } catch (reason) {
        results[idx] = { status: "rejected", reason };
      }
    }
  };

  await Promise.all(Array.from({ length: maxWorkers }, () => worker()));
  return results;
}
