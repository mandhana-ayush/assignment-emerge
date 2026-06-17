import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { StartupProfile } from "../models/startup.js";

export class FileSource {
  constructor({ sourceLabel = "fixture file" } = {}) {
    this.sourceLabel = sourceLabel;
  }

  load(seedPath) {
    const abs = resolve(seedPath);
    const raw = readFileSync(abs, "utf8");
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return parsed.map((record) => StartupProfile.fromSeed(record, this.sourceLabel));
    }

    if (Array.isArray(parsed.companies)) {
      return parsed.companies.map((record) => StartupProfile.fromSeed(record, this.sourceLabel));
    }

    if (Array.isArray(parsed.urls)) {
      return parsed.urls.map((url) => StartupProfile.fromSeed({ website: url, sourceUrl: url }, this.sourceLabel));
    }

    throw new Error(`Unsupported seed format in ${seedPath}`);
  }
}
