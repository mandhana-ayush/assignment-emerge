#!/usr/bin/env node
import { loadLocalEnv } from "./lib/env.js";
import { createLogger } from "./lib/logger.js";
import { StartupPipeline } from "./pipeline.js";
import { pipelineDefaults } from "./config.js";

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      args._.push(token);
      continue;
    }

    const [key, inlineValue] = token.slice(2).split("=");
    if (inlineValue !== undefined) {
      args[key] = inlineValue;
      continue;
    }

    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function parseList(value) {
  if (!value) return [];
  return String(value).split(",").map((item) => item.trim()).filter(Boolean);
}

async function main() {
  loadLocalEnv();
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || "run";
  if (command !== "run") {
    console.error(`Unknown command: ${command}`);
    process.exitCode = 1;
    return;
  }

  const provider = args.provider || pipelineDefaults.llmProvider;
  const verbose = Boolean(args.verbose || args.v);
  const query = args.query || "";
  const batch = args.batch || "";
  const urls = parseList(args.urls);
  const seedFile = args["seed-file"] || "";
  const outputDir = args.out || pipelineDefaults.outputDir;
  const limit = Number(args.limit || pipelineDefaults.maxCandidates);
  const logger = createLogger({ verbose });

  if (!seedFile && !query && !batch && urls.length === 0) {
    console.error("Provide --query, --batch, --urls, or --seed-file.");
    process.exitCode = 1;
    return;
  }

  logger.info(`Using provider=${provider} batch=${batch || pipelineDefaults.ycBatch} limit=${limit}${query ? ` query="${query}"` : ""}`);
  const run = await new StartupPipeline({ llmProvider: provider, logger }).run({ query, batch, urls, seedFile, limit, outputDir });
  console.log(`Wrote ${run.items.length} memos to ${outputDir}`);
  console.log(run.items.map((item) => `${item.analysis.call.padEnd(13)} ${String(item.analysis.score).padStart(3)}  ${item.profile.name}`).join("\n"));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exitCode = 1;
});
