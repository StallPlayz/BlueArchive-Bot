interface FetchJsonOptions {
  rateLimitRetries?: number;
}

function retryAfterMs(value: string | null): number {
  if (value === null) return 60_000;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? 60_000 : Math.max(0, date - Date.now());
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function fetchJson(
  url: string,
  { rateLimitRetries = 0 }: FetchJsonOptions = {},
): Promise<unknown> {
  let retries = 0;
  while (true) {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (response.status === 429 && retries < rateLimitRetries) {
      retries += 1;
      const waitMs = retryAfterMs(response.headers.get("retry-after"));
      console.warn(`Joe API rate limit reached; retrying in ${waitMs}ms (${retries}/${rateLimitRetries}).`);
      await delay(waitMs);
      continue;
    }
    if (!response.ok) {
      throw new Error(`Request to ${url} failed with HTTP ${response.status}`);
    }
    return response.json() as Promise<unknown>;
  }
}
