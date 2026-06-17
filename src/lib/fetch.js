export async function fetchText(url, options = {}) {
  const {
    timeoutMs = 12000,
    headers = {},
    method = "GET",
    body,
    fetchImpl = fetch,
  } = options;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method,
      body,
      headers: {
        "user-agent": "assignment-emergence/1.0 (+https://openai.com)",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        ...headers,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while fetching ${url}`);
    }
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

export async function tryFetchText(url, options = {}) {
  try {
    return { ok: true, value: await fetchText(url, options) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function fetchJson(url, options = {}) {
  const text = await fetchText(url, { ...options, headers: { accept: "application/json", ...(options.headers || {}) } });
  return JSON.parse(text);
}
