import { normalizeWhitespace } from "../lib/text.js";

export class StartupProfile {
  constructor({
    name,
    website = "",
    description = "",
    founders = [],
    sourceUrl = "",
    sourceLabel = "",
    tractionSignal = "",
    teamSignal = "",
    notes = "",
    batch = "",
    batchUrl = "",
    websiteTitle = "",
    websiteDescription = "",
    websiteText = "",
    fetchError = "",
  }) {
    this.name = normalizeWhitespace(name || "Unnamed startup");
    this.website = normalizeWhitespace(website);
    this.description = normalizeWhitespace(description);
    this.founders = Array.isArray(founders) ? founders.map((item) => normalizeWhitespace(item)).filter(Boolean) : [];
    this.sourceUrl = normalizeWhitespace(sourceUrl);
    this.sourceLabel = normalizeWhitespace(sourceLabel);
    this.tractionSignal = normalizeWhitespace(tractionSignal);
    this.teamSignal = normalizeWhitespace(teamSignal);
    this.notes = normalizeWhitespace(notes);
    this.batch = normalizeWhitespace(batch);
    this.batchUrl = normalizeWhitespace(batchUrl);
    this.websiteTitle = normalizeWhitespace(websiteTitle);
    this.websiteDescription = normalizeWhitespace(websiteDescription);
    this.websiteText = normalizeWhitespace(websiteText);
    this.fetchError = normalizeWhitespace(fetchError);
  }

  static fromSeed(seed, sourceLabel = "seed") {
    if (typeof seed === "string") {
      return new StartupProfile({ name: seed, sourceLabel });
    }
    return new StartupProfile({
      name: seed.name || seed.company || seed.startup || "Unnamed startup",
      website: seed.website || seed.url || "",
      description: seed.description || seed.summary || "",
      founders: seed.founders || [],
      sourceUrl: seed.sourceUrl || seed.source || seed.website || "",
      sourceLabel: seed.sourceLabel || sourceLabel,
      tractionSignal: seed.tractionSignal || seed.signal || seed.freshness || "",
      teamSignal: seed.teamSignal || seed.team || "",
      notes: seed.notes || "",
      batch: seed.batch || "",
      batchUrl: seed.batchUrl || "",
    });
  }

  with(partial) {
    return new StartupProfile({ ...this, ...partial });
  }

  toAnalysisContext() {
    return {
      name: this.name,
      website: this.website,
      description: this.description,
      founders: this.founders,
      sourceUrl: this.sourceUrl,
      sourceLabel: this.sourceLabel,
      tractionSignal: this.tractionSignal,
      teamSignal: this.teamSignal,
      notes: this.notes,
      batch: this.batch,
      batchUrl: this.batchUrl,
      websiteTitle: this.websiteTitle,
      websiteDescription: this.websiteDescription,
      websiteText: this.websiteText,
      fetchError: this.fetchError,
    };
  }
}
