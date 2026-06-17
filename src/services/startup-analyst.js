import { safeJsonParse } from "../lib/json.js";
import { normalizeWhitespace, truncateWords } from "../lib/text.js";

function textScore(text, terms) {
  const haystack = normalizeWhitespace(text).toLowerCase();
  return terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0);
}

function heuristicMarket(profile) {
  const text = [
    profile.name,
    profile.description,
    profile.websiteDescription,
    profile.websiteText,
    profile.notes,
  ].join(" ");
  if (textScore(text, ["legal", "attorney", "law", "contract"])) return "legal";
  if (textScore(text, ["recruit", "hiring", "candidate", "talent"])) return "recruiting";
  if (textScore(text, ["code", "developer", "engineering", "repo", "ide", "editor", "framework"])) return "coding/devtools";
  if (textScore(text, ["support", "ticket", "operations", "ops"])) return "support / ops";
  if (textScore(text, ["finance", "accounting", "payments", "billing"])) return "finance";
  if (textScore(text, ["health", "clinic", "patient", "medical"])) return "healthcare";
  if (textScore(text, ["voice", "video", "presentation", "audio", "creator"])) return "creative / media";
  return "general software";
}

function heuristicScore(profile) {
  const market = heuristicMarket(profile);
  let score = 35;
  if (market === "coding/devtools") score += 18;
  if (market === "legal" || market === "recruiting" || market === "finance" || market === "healthcare") score += 20;
  if (profile.founders.length >= 2) score += 8;
  if (profile.teamSignal) score += 8;
  if (profile.tractionSignal) score += 10;
  if (textScore(profile.description + profile.websiteDescription, ["automate", "assistant", "workflow", "agent", "platform"])) score += 8;
  return Math.max(0, Math.min(100, score));
}

function heuristicCall(score) {
  if (score >= 65) return "Take a meeting";
  if (score >= 50) return "Watch";
  return "Pass";
}

function normalizeAnalysis(profile, parsed) {
  const market = parsed.market || {};
  return {
    thesis: parsed.thesis || "AI-native B2B tools with a real workflow wedge",
    team: {
      summary: normalizeWhitespace(parsed.team?.summary || ""),
      score: Number(parsed.team?.score ?? 0),
    },
    product: {
      summary: normalizeWhitespace(parsed.product?.summary || ""),
      score: Number(parsed.product?.score ?? 0),
    },
    market: {
      summary: normalizeWhitespace(parsed.market?.summary || ""),
      label: normalizeWhitespace(market.label || "general software"),
      score: Number(parsed.market?.score ?? 0),
    },
    risks: Array.isArray(parsed.risks) ? parsed.risks.map((item) => normalizeWhitespace(item)).filter(Boolean) : [],
    score: Number(parsed.score ?? 0),
    call: parsed.call || heuristicCall(Number(parsed.score ?? 0)),
    mindChanges: Array.isArray(parsed.mindChanges) ? parsed.mindChanges.map((item) => normalizeWhitespace(item)).filter(Boolean) : [],
    sourceNotes: normalizeWhitespace(parsed.sourceNotes || ""),
    summary: normalizeWhitespace(parsed.summary || ""),
  };
}

export class StartupAnalyst {
  constructor({ client, thesis, modelMode = "openai" } = {}) {
    this.client = client;
    this.thesis = thesis;
    this.modelMode = modelMode;
  }

  buildSystemPrompt() {
    return [
      `You are an internal venture analyst for a seed-stage VC firm.`,
      `Use the provided startup facts and the firm's thesis to produce a sharp, skeptical analysis.`,
      `Do not write generic startup commentary.`,
      `Return only valid JSON with this exact shape:`,
      `{"thesis":"string","team":{"summary":"string","score":0},"product":{"summary":"string","score":0},"market":{"label":"string","summary":"string","score":0},"risks":["string"],"score":0,"call":"Pass|Watch|Take a meeting","mindChanges":["string"],"sourceNotes":"string","summary":"string"}.`,
      `Score on a 0-100 scale against the thesis.`,
      `The call must be one of Pass, Watch, or Take a meeting.`,
    ].join("\n");
  }

  buildUserPrompt(profile) {
    const facts = [
      `Thesis: ${this.thesis.name}`,
      `Thesis description: ${this.thesis.description}`,
      `Startup name: ${profile.name}`,
      `Website: ${profile.website || "N/A"}`,
      `Batch: ${profile.batch || "N/A"}`,
      `Source URL: ${profile.sourceUrl || "N/A"}`,
      `Source label: ${profile.sourceLabel || "N/A"}`,
      `Founders: ${profile.founders.length ? profile.founders.join(", ") : "Not found"}`,
      `One-line description: ${profile.description || "Not found"}`,
      `Team signal: ${profile.teamSignal || "Not found"}`,
      `Freshness / traction signal: ${profile.tractionSignal || "Not found"}`,
      `Additional notes: ${profile.notes || "Not found"}`,
      `Homepage title: ${profile.websiteTitle || "Not found"}`,
      `Homepage description: ${profile.websiteDescription || "Not found"}`,
      `Homepage text excerpt: ${truncateWords(profile.websiteText || "", 250) || "Not found"}`,
      `Homepage fetch error: ${profile.fetchError || "None"}`,
      ``,
      `Instructions:`,
      `- Be specific and opinionated.`,
      `- Explain the product in plain English.`,
      `- Make the market analysis concrete, including why now and competitive context.`,
      `- State the biggest risks or open questions honestly.`,
      `- Use the thesis to justify the score.`,
      `- If information is missing, say so instead of inventing it.`,
    ];
    return facts.join("\n");
  }

  async analyze(profile) {
    if (!this.client?.enabled || this.modelMode === "mock") {
      return this.mockAnalyze(profile);
    }

    const { text } = await this.client.createResponse({
      system: this.buildSystemPrompt(),
      user: this.buildUserPrompt(profile),
      maxOutputTokens: 1400,
      temperature: 0.2,
      responseMimeType: "application/json",
    });

    const parsed = safeJsonParse(text);
    return normalizeAnalysis(profile, parsed);
  }

  mockAnalyze(profile) {
    const market = heuristicMarket(profile);
    const score = heuristicScore(profile);
    const call = heuristicCall(score);
    const teamScore = Math.min(100, 40 + (profile.founders.length >= 2 ? 10 : 0) + (profile.teamSignal ? 10 : 0));
    const productScore = Math.min(100, 45 + (profile.description ? 15 : 0) + (profile.websiteDescription ? 10 : 0));
    const marketScore = Math.min(100, market === "coding/devtools" ? 70 : market === "general software" ? 45 : 60);
    return {
      thesis: this.thesis.name,
      team: {
        summary: profile.founders.length ? `Founders: ${profile.founders.join(", ")}` : "Founder signal not found.",
        score: teamScore,
      },
      product: {
        summary: profile.description || profile.websiteDescription || "Product description not found.",
        score: productScore,
      },
      market: {
        label: market,
        summary: `This looks like a ${market} play.`,
        score: marketScore,
      },
      risks: [
        profile.fetchError ? `Homepage fetch issue: ${profile.fetchError}` : "Need stronger evidence of pull or distribution.",
      ],
      score,
      call,
      mindChanges: [
        "Clearer evidence of real customer pull",
        "More founder depth or prior relevant experience",
        "A sharper product wedge than the homepage currently suggests",
      ],
      sourceNotes: profile.batch ? `YC batch ${profile.batch}` : profile.sourceLabel,
      summary: `${profile.name} is a ${market} company with a ${call.toLowerCase()} recommendation.`,
    };
  }
}
