export function memoMarkdown(profile, analysis) {
  const founders = profile.founders?.length ? profile.founders.join(", ") : "Not found";
  const source = profile.sourceUrl || profile.batchUrl || "Not found";
  const freshness = profile.tractionSignal || (profile.batch ? `YC batch ${profile.batch}` : "Not found");

  return `# ${profile.name}\n\n` +
    `**Call:** ${analysis.call}\n` +
    `**Score:** ${analysis.score}/100\n` +
    `**Thesis:** ${analysis.thesis}\n\n` +
    `## Snapshot\n` +
    `- Website: ${profile.website || "Not found"}\n` +
    `- Founders: ${founders}\n` +
    `- Source: ${source}\n` +
    `- Freshness / traction: ${freshness}\n\n` +
    `## Team\n` +
    `${analysis.team.summary || "Founder signal not found."}\n\n` +
    `## Product\n` +
    `${analysis.product.summary || profile.description || "Product description not found."}\n\n` +
    `## Market\n` +
    `${analysis.market.summary || `This looks like a ${analysis.market.label || "general software"} play.`}\n\n` +
    `## Risks / Open Questions\n` +
    `${(analysis.risks || []).map((item) => `- ${item}`).join("\n") || "- Need more context."}\n\n` +
    `## What Would Change My Mind\n` +
    `${(analysis.mindChanges || []).slice(0, 3).map((item) => `- ${item}`).join("\n") || "- Need more context."}\n`;
}
