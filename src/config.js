export const thesis = {
  name: "AI-native B2B tools with a real workflow wedge",
  description:
    "Prioritize startups that replace a repetitive, high-cost workflow, have a clear buyer, show technical depth, and can demonstrate traction or freshness. Be skeptical of generic wrappers, vague platforms, and consumer products without a strong wedge.",
};

export const pipelineDefaults = {
  outputDir: "outputs/latest",
  maxCandidates: 10,
  ycBatch: "W25",
  llmProvider: process.env.LLM_PROVIDER || "gemini",
  openaiModel: process.env.OPENAI_MODEL || "gpt-4o-mini",
  openaiBaseUrl: process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash-lite",
  geminiBaseUrl: process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta",
};
