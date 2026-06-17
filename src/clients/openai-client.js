function extractResponseText(payload) {
  if (!payload) return "";
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  const chunks = [];
  for (const item of payload.output || []) {
    if (!item || !Array.isArray(item.content)) continue;
    for (const content of item.content) {
      if (!content) continue;
      if (typeof content.text === "string") chunks.push(content.text);
      if (typeof content.value === "string") chunks.push(content.value);
    }
  }
  return chunks.join("").trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class OpenAIClient {
  constructor({
    apiKey = process.env.OPENAI_API_KEY || "",
    baseUrl = "https://api.openai.com/v1",
    model = process.env.OPENAI_MODEL || "gpt-4o-mini",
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

  async createResponse({ system, user, maxOutputTokens = 1200, temperature = 0.2 }) {
    if (!this.enabled) {
      throw new Error("OPENAI_API_KEY is required for live analysis and memo generation.");
    }

    this.logger?.debug?.(`OpenAI request -> model=${this.model} max_output_tokens=${maxOutputTokens}`);
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await this.fetchImpl(`${this.baseUrl}/responses`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          input: [
            {
              role: "system",
              content: [{ type: "input_text", text: system }],
            },
            {
              role: "user",
              content: [{ type: "input_text", text: user }],
            },
          ],
          temperature,
          max_output_tokens: maxOutputTokens,
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        const error = new Error(`OpenAI request failed with HTTP ${response.status}: ${body}`);
        error.status = response.status;
        error.provider = "openai";
        error.body = body;
        lastError = error;
        this.logger?.warn?.(`OpenAI HTTP ${response.status} on attempt ${attempt + 1}`);
        if ((response.status === 429 || response.status === 503) && attempt === 0) {
          this.logger?.debug?.("OpenAI retrying once after transient error");
          await sleep(1000);
          continue;
        }
        throw error;
      }

      const json = await response.json();
      const text = extractResponseText(json);
      if (!text) {
        throw new Error("OpenAI returned no text content.");
      }
      this.logger?.debug?.("OpenAI request succeeded");
      return { raw: json, text };
    }

    throw lastError || new Error("OpenAI request failed.");
  }
}
