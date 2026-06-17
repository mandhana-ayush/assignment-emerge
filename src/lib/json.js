export function stripCodeFences(value) {
  const text = String(value || "").trim();
  return text
    .replace(/^```(?:json|markdown|md)?\s*/i, "")
    .replace(/```$/i, "")
    .trim();
}

export function safeJsonParse(value) {
  const text = stripCodeFences(value);
  try {
    return JSON.parse(text);
  } catch {
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first >= 0 && last > first) {
      return JSON.parse(text.slice(first, last + 1));
    }
    throw new Error("Could not parse JSON response from model.");
  }
}
