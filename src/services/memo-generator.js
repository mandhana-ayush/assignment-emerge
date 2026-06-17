import { stripCodeFences } from "../lib/json.js";

function normalizeLines(items) {
  return Array.isArray(items) ? items.map((item) => String(item).trim()).filter(Boolean) : [];
}

function buildFallbackMemo(profile, analysis) {
  return `# ${profile.name}\n\n` +
    `**Call:** ${analysis.call}\n` +
    `**Score:** ${analysis.score}/100\n` +
    `**Thesis:** ${analysis.thesis}\n\n` +
    `## Snapshot\n` +
    `- Website: ${profile.website || "Not found"}\n` +
    `- Founders: ${profile.founders.length ? profile.founders.join(", ") : "Not found"}\n` +
    `- Source: ${profile.sourceUrl || "Not found"}\n` +
    `- Freshness / traction: ${profile.tractionSignal || profile.batch || "Not found"}\n\n` +
    `## Team\n` +
    `${analysis.team.summary || "Founder signal not found."}\n\n` +
    `## Product\n` +
    `${analysis.product.summary || profile.description || "Product description not found."}\n\n` +
    `## Market\n` +
    `${analysis.market.summary || `This looks like a ${analysis.market.label || "general software"} play.`}\n\n` +
    `## Risks / Open Questions\n` +
    `${normalizeLines(analysis.risks).map((item) => `- ${item}`).join("\n") || "- Need more context."}\n\n` +
    `## What Would Change My Mind\n` +
    `${normalizeLines(analysis.mindChanges).slice(0, 3).map((item) => `- ${item}`).join("\n")}\n`;
}

export class MemoGenerator {
  constructor({ client, modelMode = "openai" } = {}) {
    this.client = client;
    this.modelMode = modelMode;
  }

  buildSystemPrompt() {
    return [
      `You write concise partner-ready investment memos.`,
      `You must use the supplied analysis and company facts only.`,
      `Do not invent new facts.`,
      `Return markdown only, with these sections in order:`,
      `# Company name`,
      `Call and score line`,
      `## Snapshot`,
      `## Team`,
      `## Product`,
      `## Market`,
      `## Risks / Open Questions`,
      `## What Would Change My Mind`,
      `Keep it one-page and skim-friendly.`,
    ].join("\n");
  }

  buildUserPrompt(profile, analysis) {
    return [
      `Startup facts:`,
      JSON.stringify(profile, null, 2),
      ``,
      `Structured analysis:`,
      JSON.stringify(analysis, null, 2),
      ``,
      `Write a memo that ends with a clear call and the 2-3 things that would change your mind.`,
    ].join("\n");
  }

  async generate(profile, analysis) {
    if (!this.client?.enabled || this.modelMode === "mock") {
      return buildFallbackMemo(profile, analysis);
    }

    const { text } = await this.client.createResponse({
      system: this.buildSystemPrompt(),
      user: this.buildUserPrompt(profile, analysis),
      maxOutputTokens: 1200,
      temperature: 0.3,
    });

    const memo = stripCodeFences(text).trim();
    return memo || buildFallbackMemo(profile, analysis);
  }
}
