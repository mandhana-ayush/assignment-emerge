function extractGeminiText(payload) {
  const chunks = [];
  for (const candidate of payload?.candidates || []) {
    for (const part of candidate?.content?.parts || []) {
      if (typeof part?.text === "string") {
        chunks.push(part.text);
      }
    }
  }
  return chunks.join("").trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class GeminiClient {
  constructor({
    apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "",
    baseUrl = "https://generativelanguage.googleapis.com/v1beta",
    model = process.env.GEMINI_MODEL || "gemini-3.5-flash",
    fetchImpl = fetch,
    logger = null,
  } = {}) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.model = model;
    this.fetchImpl = fetchImpl;
    this.logger = logger;
  }

  get enabled() {
    return Boolean(this.apiKey);
  }

  async createResponse({ system, user, maxOutputTokens = 1200, temperature = 0.2, responseMimeType } = {}) {
    if (!this.enabled) {
      throw new Error("GEMINI_API_KEY is required for live analysis and memo generation.");
    }

    this.logger?.debug?.(`Gemini request -> model=${this.model} max_output_tokens=${maxOutputTokens}`);
    const body = {
      systemInstruction: system
        ? {
            parts: [{ text: system }],
          }
        : undefined,
      contents: [
        {
          role: "user",
          parts: [{ text: user }],
        },
      ],
      generationConfig: {
        temperature,
        maxOutputTokens,
        ...(responseMimeType ? { responseMimeType } : {}),
      },
    };

    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await this.fetchImpl(`${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => "");
        const error = new Error(`Gemini request failed with HTTP ${response.status}: ${bodyText}`);
        error.status = response.status;
        error.provider = "gemini";
        error.body = bodyText;
        lastError = error;
        this.logger?.warn?.(`Gemini HTTP ${response.status} on attempt ${attempt + 1}`);
        if ((response.status === 429 || response.status === 503) && attempt === 0) {
          this.logger?.debug?.("Gemini retrying once after transient error");
          await sleep(1000);
          continue;
        }
        throw error;
      }

      const json = await response.json();
      const text = extractGeminiText(json);
      if (!text) {
        throw new Error("Gemini returned no text content.");
      }
      this.logger?.debug?.("Gemini request succeeded");
      return { raw: json, text };
    }

    throw lastError || new Error("Gemini request failed.");
  }
}
