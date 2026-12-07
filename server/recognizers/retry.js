/**
 * Retry with exponential backoff, inside a fixed time budget.
 *
 * Why a budget: the app gives up on a scan after about 60 seconds. If we kept
 * retrying past that, the server would still be working (and spending quota)
 * for a user who has already seen an error. So every wait is checked against
 * the time that is left, and we stop early when the next wait would not fit.
 */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {(attempt: { number: number, remainingMs: number }) => Promise<any>} run
 *   the work to do; gets the attempt number (1, 2, ...) and the time left
 * @param {object} options
 * @param {(error: Error) => boolean} options.isRetryable    which errors are worth another try
 * @param {(error: Error) => number|null} [options.retryAfterMs] a wait the provider asked for, if any
 * @param {number} [options.maxRetries=3]       retries after the first attempt
 * @param {number} [options.baseDelayMs=1000]   first wait; doubles each retry (1 s, 2 s, 4 s ...)
 * @param {number} [options.maxDelayMs=20000]   longest single wait
 * @param {number} [options.budgetMs=55000]     total time allowed, waits included
 * @param {(ms: number) => Promise<void>} [options.wait]   replaced in tests so they run instantly
 * @param {() => number} [options.now]
 * @param {() => number} [options.random]
 * @returns {Promise<{ value: any, attempts: number }>}
 */
async function withRetry(run, options) {
  const {
    isRetryable,
    retryAfterMs = () => null,
    maxRetries = 3,
    baseDelayMs = 1000,
    maxDelayMs = 20_000,
    budgetMs = 55_000,
    wait = sleep,
    now = Date.now,
    random = Math.random,
  } = options;

  const startedAt = now();
  for (let attempt = 1; ; attempt += 1) {
    const remainingMs = budgetMs - (now() - startedAt);
    try {
      const value = await run({ number: attempt, remainingMs });
      return { value, attempts: attempt };
    } catch (error) {
      error.attempts = attempt;
      if (attempt > maxRetries || !isRetryable(error)) throw error;

      // Exponential backoff with "full jitter": a random wait between half and
      // all of 1 s, 2 s, 4 s ... Randomness stops many clients retrying in sync.
      const backoff = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      let delay = backoff / 2 + random() * (backoff / 2);
      // If the provider told us how long to wait, never wait less than that.
      const asked = retryAfterMs(error);
      if (asked != null) delay = Math.max(delay, asked);

      const left = budgetMs - (now() - startedAt);
      // Not enough time for the wait plus a real attempt (~5 s): give up now,
      // and tell the caller how long the provider wants us to wait.
      if (delay + 5000 > left) {
        error.retryAfterMs = asked ?? Math.round(delay);
        throw error;
      }
      await wait(delay);
    }
  }
}

module.exports = { withRetry, sleep };
