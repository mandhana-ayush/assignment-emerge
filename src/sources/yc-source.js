import { fetchJson, fetchText } from "../lib/fetch.js";
import { extractBlockText, extractMeta, extractTitle } from "../lib/html.js";
import { normalizeWhitespace } from "../lib/text.js";
import { StartupProfile } from "../models/startup.js";
import { QueryRelevanceRanker } from "../services/query-ranker.js";

const YC_BASE = "https://www.ycombinator.com";
const YC_BATCH_BASE = "https://yc-oss.github.io/api/batches";

const BATCH_ALIASES = {
  W25: "winter-2025",
  S25: "summer-2025",
  F25: "fall-2025",
  W26: "winter-2026",
  S26: "summer-2026",
  F26: "fall-2026",
  W24: "winter-2024",
  S24: "summer-2024",
  F24: "fall-2024",
  W23: "winter-2023",
  S23: "summer-2023",
  W22: "winter-2022",
  S22: "summer-2022",
  W21: "winter-2021",
  S21: "summer-2021",
};

function isCompanyPageUrl(url) {
  return /https:\/\/www\.ycombinator\.com\/companies\/[^/?#]+/i.test(url);
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value.map((item) => normalizeWhitespace(item)).filter(Boolean);
  if (typeof value === "string" && value.trim()) {
    return value.split(",").map((item) => normalizeWhitespace(item)).filter(Boolean);
  }
  return [];
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (Array.isArray(value) && value.length > 0) return value;
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

function normalizeBatchLabel(value) {
  if (!value) return "";
  const text = normalizeWhitespace(value);
  const alias = BATCH_ALIASES[text.toUpperCase()];
  if (alias) return alias;
  const longForm = text.toLowerCase().replace(/\s+/g, "-");
  const match = longForm.match(/^(winter|summer|spring|fall)-(\d{4})$/);
  return match ? `${match[1]}-${match[2]}` : longForm;
}

function parseBatch(record) {
  return normalizeBatchLabel(firstNonEmpty(record.batch, record.launchBatch, record.batchName, record.ycBatch));
}

function parseCompany(record) {
  const batch = parseBatch(record);
  const website = normalizeWhitespace(firstNonEmpty(record.website, record.url, record.homepage, record.companyWebsite));
  const description = normalizeWhitespace(firstNonEmpty(record.one_liner, record.oneLiner, record.shortDescription, record.description, record.long_description, record.longDescription, record.summary));
  const founders = normalizeArray(firstNonEmpty(record.founders, record.founderNames, record.people, record.teamMembers));
  const teamSignal = normalizeWhitespace(firstNonEmpty(record.teamSignal, record.team, record.founderBackground, record.foundersText));
  const tractionSignal = normalizeWhitespace([
    batch ? `YC batch ${batch}` : "",
    record.isHiring || record.hiring ? "Currently hiring" : "",
    record.top_company || record.topCompany || record.top ? "Top YC company" : "",
    record.app_video_public || record.appVideoPublic ? "Public application video" : "",
    record.demo_day_video_public || record.demoDayVideoPublic ? "Public demo day video" : "",
    record.status ? `Status: ${record.status}` : "",
  ].filter(Boolean).join(" | "));
  const sourceUrl = normalizeWhitespace(firstNonEmpty(record.url, record.ycUrl, record.profileUrl, website));

  return new StartupProfile({
    name: normalizeWhitespace(firstNonEmpty(record.name, record.companyName, record.slug, record.title, record.objectID)),
    website,
    description,
    founders,
    sourceUrl,
    sourceLabel: "YC batch API",
    tractionSignal,
    teamSignal,
    notes: normalizeWhitespace(firstNonEmpty(record.notes, record.tagline, (record.tags || []).join(", "))),
    batch,
    batchUrl: batch ? `${YC_BATCH_BASE}/${batch}.json` : "",
    websiteTitle: normalizeWhitespace(firstNonEmpty(record.name, record.companyName, record.title, record.slug)),
    websiteDescription: description,
  });
}

function dedupeProfiles(profiles) {
  const seen = new Set();
  const deduped = [];
  for (const profile of profiles) {
    const key = profile.website || profile.sourceUrl || profile.name;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(profile);
  }
  return deduped;
}

export class YCombinatorSource {
  constructor({
    fetchImpl = fetch,
    maxCandidates = 20,
    relevanceRanker = null,
    queryShortlistSize = 12,
    logger = null,
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.maxCandidates = maxCandidates;
    this.queryShortlistSize = queryShortlistSize;
    this.relevanceRanker = relevanceRanker || new QueryRelevanceRanker({ logger });
    this.logger = logger;
  }

  resolveBatchSlug(batch) {
    if (!batch) return "winter-2025";
    const normalized = normalizeWhitespace(batch);
    const alias = BATCH_ALIASES[normalized.toUpperCase()];
    if (alias) return alias;
    return normalizeBatchLabel(normalized);
  }

  batchUrl(batch) {
    return `${YC_BATCH_BASE}/${this.resolveBatchSlug(batch)}.json`;
  }

  async fetchBatch(batch) {
    const url = this.batchUrl(batch);
    this.logger?.info?.(`Fetching YC batch JSON: ${url}`);
    const data = await fetchJson(url, { fetchImpl: this.fetchImpl });
    if (!Array.isArray(data)) {
      throw new Error(`Expected YC batch API to return an array from ${url}`);
    }
    this.logger?.info?.(`Loaded ${data.length} YC records from batch ${batch || "W25"}`);
    return data;
  }

  async fetchCompanyPage(url, batch = "") {
    const html = await fetchText(url, { fetchImpl: this.fetchImpl });
    const blockText = extractBlockText(html, 6000);
    const name = normalizeWhitespace(extractTitle(html).replace(/\s+\|.*$/, "")) || url.split("/").pop();
    const description = extractMeta(html, "description") || extractMeta(html, "og:description") || "";
    return new StartupProfile({
      name,
      website: url,
      description,
      founders: [],
      sourceUrl: url,
      sourceLabel: "Y Combinator company page",
      tractionSignal: batch ? `YC batch ${batch}` : "",
      batch,
      batchUrl: batch ? this.batchUrl(batch) : "",
      websiteTitle: extractTitle(html),
      websiteDescription: extractMeta(html, "description") || extractMeta(html, "og:description"),
      websiteText: blockText,
    });
  }

  relevanceScore(profile, query) {
    const text = [
      profile.name,
      profile.description,
      profile.websiteDescription,
      profile.websiteText,
      profile.teamSignal,
      profile.tractionSignal,
      profile.notes,
      profile.batch,
    ].join(" ").toLowerCase();
    const terms = normalizeWhitespace(query).toLowerCase().split(" ").filter(Boolean);
    if (terms.length === 0) return 0;
    return terms.reduce((score, term) => score + (text.includes(term) ? 1 : 0), 0);
  }

  async discover({ query = "", batch = "", urls = [] } = {}) {
    if (urls.length > 0) {
      this.logger?.info?.(`Using direct URLs: ${urls.length}`);
      const direct = [];
      for (const url of urls) {
        if (isCompanyPageUrl(url)) {
          direct.push(await this.fetchCompanyPage(url));
        } else {
          direct.push(new StartupProfile({
            name: url,
            website: url,
            sourceUrl: url,
            sourceLabel: "direct URL",
          }));
        }
      }
      return direct.slice(0, this.maxCandidates);
    }

    const records = await this.fetchBatch(batch || "W25");
    const profiles = dedupeProfiles(records.map((record) => parseCompany(record)));

    if (!query) {
      this.logger?.info?.(`No query provided; returning first ${Math.min(profiles.length, this.maxCandidates)} companies`);
      return profiles.slice(0, this.maxCandidates);
    }

    const keywordRanked = profiles
      .map((profile) => ({ profile, score: this.relevanceScore(profile, query) }))
      .sort((a, b) => b.score - a.score);
    const shortlist = keywordRanked.slice(0, Math.min(this.queryShortlistSize, keywordRanked.length)).map((item) => item.profile);
    this.logger?.info?.(`Keyword shortlist selected ${shortlist.length}/${profiles.length} YC companies for "${query}"`);

    if (this.relevanceRanker?.enabled && shortlist.length > 0) {
      try {
        const aiRanked = await this.relevanceRanker.rank({ query, profiles: shortlist });
        if (aiRanked.length > 0) {
          this.logger?.info?.(`AI reranker reordered ${aiRanked.length} YC companies for "${query}"`);
          return aiRanked.slice(0, this.maxCandidates);
        }
      } catch (error) {
        this.logger?.warn?.(`AI reranker failed for "${query}"; using keyword ranking instead: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    const fallbackRanked = keywordRanked.map((item) => item.profile);
    const filtered = fallbackRanked.filter(Boolean);
    if (filtered.some((profile) => this.relevanceScore(profile, query) > 0)) {
      this.logger?.info?.(`Returning keyword-ranked YC companies for "${query}"`);
      return filtered.slice(0, this.maxCandidates);
    }

    this.logger?.warn?.(`No YC companies matched query "${query}"; falling back to unfiltered batch order`);
    return profiles.slice(0, this.maxCandidates);
  }
}
