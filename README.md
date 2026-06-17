# Assignment Emergence

End-to-end JavaScript pipeline for the take-home assignment.

## What it does

1. Takes a seed input as a YC batch, a topic query, or a list of startup URLs.
2. Sourcing is done from the public YC OSS batch APIs, for example `winter-2025.json`.
3. The startup facts are fed into the configured LLM provider with a thesis-specific prompt.
4. The model produces structured analysis and memo text.
5. The pipeline writes committed artifacts so reviewers can inspect the output without rerunning anything.

## Thesis

`AI-native B2B tools with a real workflow wedge`

I bias toward startups that:

- Replace a repetitive, high-cost workflow
- Have a clear buyer and distribution story
- Show technical depth
- Have a freshness or traction signal

## Environment

For live analysis and memo generation, set:

```bash
export OPENAI_API_KEY=...
export OPENAI_MODEL=gpt-4o-mini
export GEMINI_API_KEY=...
export GEMINI_MODEL=gemini-3.5-flash
export LLM_PROVIDER=auto
```

`OPENAI_MODEL` is configurable if you want to swap in a different model.
`LLM_PROVIDER` can be `auto`, `openai`, or `gemini`.
With `auto`, the pipeline uses OpenAI when available, otherwise Gemini when available, otherwise it falls back to mock output.
See [`.env.example`](./.env.example) for the expected variables.

You can also override the provider per run:

```bash
node src/cli.js run --provider gemini --batch W25 --out outputs/yc-w25
```

## Run It

Use a YC batch:

```bash
node src/cli.js run --batch W25 --out outputs/yc-w25
```

The default `npm start` now runs the live YC batch path for `W25`.

Use a topic query:

```bash
node src/cli.js run --query "AI agents for SMBs" --out outputs/topic-run
```

Use a URL list:

```bash
node src/cli.js run --urls https://example.com,https://example2.com --out outputs/url-run
```

If you only want a local fixture run, pass a file:

```bash
node src/cli.js run --seed-file path/to/seed.json --out outputs/local-demo
```

## Output Layout

- `manifest.json` contains the run metadata and per-company summary.
- `summary.txt` is a quick skim list of calls and scores.
- `memos/*.md` are the one-page startup memos.

## Workflow Diagram

```mermaid
flowchart TD
  A["User runs pipeline"] --> B["CLI parses args and loads .env"]
  B --> C["StartupPipeline"]
  C --> D["YC sourcing"]
  D --> E["Fetch YC batch JSON"]
  E --> F["Normalize YC companies into StartupProfile objects"]
  F --> G["Query shortlist"]
  G --> H["Keyword shortlist"]
  H --> I["AI semantic rerank"]
  I --> J["Selected companies"]

  J --> K["StartupAnalyst"]
  K --> L["Send structured company context + thesis to LLM"]
  L --> M["Structured analysis JSON"]

  M --> N["MemoGenerator"]
  N --> O["Send analysis + company context to LLM"]
  O --> P["Markdown memo"]

  P --> Q["RunArtifactWriter"]
  Q --> R["Write manifest.json"]
  Q --> S["Write summary.txt"]
  Q --> T["Write memos/*.md"]

  R --> U["Outputs committed to repo"]
  S --> U
  T --> U

  U --> V["Reviewer reads outputs without rerunning"]
  V --> W["Build a picture of how the pipeline works"]
```

## AI Workflow Visibility

This repo keeps the reasoning trail visible in two ways:

- [`docs/AI_WORKFLOW.md`](./docs/AI_WORKFLOW.md) records the implementation decisions and scoping tradeoffs.
- The generated artifacts show the exact pipeline outputs.

## Test

```bash
npm test
```

The test suite is intentionally removed for now and will be restored later.
