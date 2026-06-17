function isRetryableError(error) {
  const status = Number(error?.status || 0);
  return status === 429 || status === 503;
}

export class FallbackLLMClient {
  constructor(clients = [], { logger = null } = {}) {
    this.clients = clients.filter(Boolean);
    this.logger = logger;
  }

  get enabled() {
    return this.clients.some((client) => client?.enabled);
  }

  async createResponse(options) {
    let lastError = null;

    for (const client of this.clients) {
      if (!client?.enabled) continue;
      try {
        this.logger?.debug?.(`Trying provider ${client.constructor?.name || "unknown"}`);
        return await client.createResponse(options);
      } catch (error) {
        lastError = error;
        if (!isRetryableError(error)) {
          throw error;
        }
        this.logger?.warn?.(`Provider ${client.constructor?.name || "unknown"} returned ${error.status}; trying next provider`);
      }
    }

    if (lastError) {
      throw lastError;
    }

    throw new Error("No LLM providers are configured.");
  }
}
