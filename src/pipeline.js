import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pipelineDefaults, thesis } from "./config.js";
import { FileSource } from "./sources/file-source.js";
import { YCombinatorSource } from "./sources/yc-source.js";
import { createLLMClient } from "./clients/llm-factory.js";
import { StartupAnalyst } from "./services/startup-analyst.js";
import { MemoGenerator } from "./services/memo-generator.js";
import { QueryRelevanceRanker } from "./services/query-ranker.js";
import { slugify } from "./lib/text.js";
import { createLogger } from "./lib/logger.js";

export class RunArtifactWriter {
  constructor({ outputDir = pipelineDefaults.outputDir } = {}) {
    this.outputDir = outputDir;
  }

  write({ items, input, thesisName }) {
    mkdirSync(join(this.outputDir, "memos"), { recursive: true });
    const manifest = {
      generatedAt: new Date().toISOString(),
      thesis: thesisName,
      input,
      outputDir: this.outputDir,
      count: items.length,
      items: items.map((item) => ({
        name: item.profile.name,
        slug: slugify(item.profile.name),
        score: item.analysis.score,
        call: item.analysis.call,
        website: item.profile.website || "",
        source: item.profile.sourceUrl || "",
      })),
    };

    writeFileSync(join(this.outputDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
    writeFileSync(
      join(this.outputDir, "summary.txt"),
      items.map((item) => `${item.analysis.call.padEnd(13)} ${String(item.analysis.score).padStart(3)}  ${item.profile.name}`).join("\n") + "\n",
      "utf8",
    );

    for (const item of items) {
      const path = join(this.outputDir, "memos", `${slugify(item.profile.name)}.md`);
      writeFileSync(path, item.memo, "utf8");
      item.memoPath = path;
    }

    return manifest;
  }
}

export class StartupPipeline {
  constructor({
    ycSource = null,
    fileSource = new FileSource(),
    llmProvider = pipelineDefaults.llmProvider,
    openaiConfig = {},
    geminiConfig = {},
    llmClient = null,
    analyst = null,
    memoGenerator = null,
    writer = new RunArtifactWriter({ outputDir: pipelineDefaults.outputDir }),
    thesisConfig = thesis,
    logger = createLogger(),
  } = {}) {
    this.logger = logger;
    this.fileSource = fileSource;
    this.llmClient =
      llmClient ||
      createLLMClient({
        provider: llmProvider,
        openai: { model: pipelineDefaults.openaiModel, baseUrl: pipelineDefaults.openaiBaseUrl, ...openaiConfig },
        gemini: { model: pipelineDefaults.geminiModel, baseUrl: pipelineDefaults.geminiBaseUrl, ...geminiConfig },
        logger,
      });
    this.ycSource =
      ycSource ||
      new YCombinatorSource({
        maxCandidates: pipelineDefaults.maxCandidates,
        relevanceRanker: new QueryRelevanceRanker({ client: this.llmClient, logger }),
        logger,
      });
    if (this.ycSource && !this.ycSource.relevanceRanker) {
      this.ycSource.relevanceRanker = new QueryRelevanceRanker({ client: this.llmClient, logger });
    }
    this.analyst = analyst || new StartupAnalyst({ client: this.llmClient, thesis: thesisConfig });
    this.memoGenerator = memoGenerator || new MemoGenerator({ client: this.llmClient });
    this.writer = writer;
    this.thesis = thesisConfig;
    this.providerLabel = llmProvider;
  }

  async resolveProfiles({ query = "", batch = "", urls = [], seedFile = "" } = {}) {
    if (seedFile) {
      this.logger.info(`Loading seed file: ${seedFile}`);
      return this.fileSource.load(seedFile);
    }
    this.logger.info(`Fetching YC data for batch=${batch || pipelineDefaults.ycBatch}${query ? ` query="${query}"` : ""}`);
    return this.ycSource.discover({ query, batch, urls });
  }

  async run({ query = "", batch = pipelineDefaults.ycBatch, urls = [], seedFile = "", limit = pipelineDefaults.maxCandidates, outputDir = this.writer.outputDir } = {}) {
    const startedAt = Date.now();
    this.logger.info(`Run started with provider=${this.providerLabel || this.llmClient?.constructor?.name || "none"}`);
    const profiles = await this.resolveProfiles({ query, batch, urls, seedFile });
    const selected = profiles.slice(0, limit);
    this.logger.info(`Selected ${selected.length} profiles from ${profiles.length} discovered`);
    const items = [];

    for (let index = 0; index < selected.length; index += 1) {
      const profile = selected[index];
      this.logger.info(`Processing ${index + 1}/${selected.length}: ${profile.name}`);
      const itemStartedAt = Date.now();
      const analysis = await this.analyst.analyze(profile);
      this.logger.debug(`Analysis complete for ${profile.name} in ${Date.now() - itemStartedAt}ms`);
      const memo = await this.memoGenerator.generate(profile, analysis);
      this.logger.debug(`Memo complete for ${profile.name} in ${Date.now() - itemStartedAt}ms`);
      items.push({ profile, analysis, memo });
    }

    const writer = outputDir === this.writer.outputDir ? this.writer : new RunArtifactWriter({ outputDir });
    this.logger.info(`Writing artifacts to ${outputDir}`);
    const manifest = writer.write({
      items,
      input: { query, batch, urls, seedFile, limit },
      thesisName: this.thesis.name,
    });
    this.logger.info(`Run finished in ${Date.now() - startedAt}ms`);

    return { thesis: this.thesis.name, input: { query, batch, urls, seedFile, limit }, outputDir, items, manifest };
  }
}
