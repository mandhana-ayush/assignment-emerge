import { safeJsonParse } from "../lib/json.js";
import { normalizeWhitespace, truncateWords } from "../lib/text.js";

function normalizeCandidateContext(profile, id) {
  return {
    id,
    name: profile.name,
    batch: profile.batch || "",
    website: profile.website || "",
    description: profile.description || "",
    founders: Array.isArray(profile.founders) ? profile.founders : [],
    sourceLabel: profile.sourceLabel || "",
    sourceUrl: profile.sourceUrl || "",
    teamSignal: profile.teamSignal || "",
    tractionSignal: profile.tractionSignal || "",
    notes: profile.notes || "",
    websiteTitle: profile.websiteTitle || "",
    websiteDescription: profile.websiteDescription || "",
    websiteTextExcerpt: truncateWords(profile.websiteText || "", 120),
  };
}

function normalizeRankEntry(entry) {
  return {
    id: normalizeWhitespace(entry?.id || ""),
    score: Number(entry?.score ?? 0),
    reason: normalizeWhitespace(entry?.reason || ""),
  };
}

export class QueryRelevanceRanker {
  constructor({ client, logger = null, shortlistSize = 12 } = {}) {
    this.client = client;
    this.logger = logger;
    this.shortlistSize = shortlistSize;
  }

  get enabled() {
    return Boolean(this.client?.enabled);
  }

  buildSystemPrompt() {
    return [
      "You are ranking YC startups for relevance to a founder/investor search query.",
      "Use only the supplied company context.",
      "Score each candidate from 0 to 100 for how well it matches the query.",
      "Be generous with semantic matches, not just exact keyword overlap.",
      "Return only valid JSON with this shape:",
      "{\"ranked\":[{\"id\":\"string\",\"score\":0,\"reason\":\"string\"}]}",
      "Preserve the candidate ids exactly as provided.",
    ].join("\n");
  }

  buildUserPrompt(query, profiles) {
    const candidates = profiles.map((profile, index) => normalizeCandidateContext(profile, String(index + 1)));
    return [
      `Query: ${query}`,
      `Candidates:`,
      JSON.stringify(candidates, null, 2),
      ``,
      `Instructions:`,
      `- Rank every candidate provided.`,
      `- Higher scores mean stronger semantic fit to the query.`,
      `- Prefer companies that directly solve the intent behind the query.`,
      `- Give a short reason for each score.`,
      `- Do not invent facts outside the candidate context.`,
    ].join("\n");
  }

  async rank({ query, profiles }) {
    if (!this.enabled || !query || !Array.isArray(profiles) || profiles.length === 0) {
      return profiles || [];
    }

    this.logger?.debug?.(`AI reranking ${profiles.length} YC candidates for query="${query}"`);
    const { text } = await this.client.createResponse({
      system: this.buildSystemPrompt(),
      user: this.buildUserPrompt(query, profiles),
      maxOutputTokens: 1200,
      temperature: 0.1,
      responseMimeType: "application/json",
    });

    const parsed = safeJsonParse(text);
    const ranked = Array.isArray(parsed?.ranked) ? parsed.ranked.map(normalizeRankEntry).filter((item) => item.id) : [];
    const byId = new Map(ranked.map((entry) => [entry.id, entry]));
    return profiles
      .map((profile, index) => {
        const entry = byId.get(String(index + 1));
        return {
          profile,
          score: entry?.score ?? 0,
          reason: entry?.reason || "",
        };
      })
      .sort((a, b) => b.score - a.score)
      .map((item) => item.profile);
  }
}
