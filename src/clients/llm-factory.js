import { OpenAIClient } from "./openai-client.js";
import { GeminiClient } from "./gemini-client.js";
import { FallbackLLMClient } from "./fallback-llm-client.js";

function hasClient(client) {
  return Boolean(client?.enabled);
}

export function createLLMClient({
  provider = "auto",
  openai = {},
  gemini = {},
  logger = null,
} = {}) {
  const openaiClient = new OpenAIClient({ ...openai, logger });
  const geminiClient = new GeminiClient({ ...gemini, logger });
  const fallbackClient = new FallbackLLMClient([openaiClient, geminiClient], { logger });

  const normalizedProvider = String(provider || "auto").toLowerCase();
  if (normalizedProvider === "openai") {
    if (hasClient(openaiClient)) return openaiClient;
    return openaiClient;
  }
  if (normalizedProvider === "gemini") {
    if (hasClient(geminiClient)) return geminiClient;
    return geminiClient;
  }

  if (hasClient(geminiClient) && hasClient(openaiClient)) {
    return fallbackClient;
  }
  if (hasClient(geminiClient)) return geminiClient;
  if (hasClient(openaiClient)) return openaiClient;
  return fallbackClient;
}
