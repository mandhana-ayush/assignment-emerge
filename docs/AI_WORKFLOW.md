# AI Workflow Notes

This repo was built with Codex as the implementation assistant.

## Build decisions

- I refactored the app into small classes: YC sourcing, LLM analysis, memo generation, and artifact writing.
- I kept sourcing focused on one public source family, the YC OSS batch APIs, so the scope stays tight and traceable.
- I feed the model a structured context bundle instead of asking for generic summaries.
- I keep the output shape strict so the memo and score are grounded in the same thesis every time.
- I added a small LLM factory so OpenAI and Gemini can be swapped without changing the pipeline.
- I kept the ability to point the pipeline at any local seed file when needed.

## What the pipeline shows

- The sourcing stage discovers startups from the YC OSS batch JSON API and filters them by query inputs when needed.
- The analysis stage asks the model for structured JSON.
- The memo stage turns that JSON into a partner-ready memo.
- The manifest and summary files preserve the run output for review.

## What I intentionally cut

- No job queue
- No vector database
- No frontend
- No overbuilt orchestration layer

The assignment asked for a narrow internal pipeline, so I kept the code focused on the triage layer.
