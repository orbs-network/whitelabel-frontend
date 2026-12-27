function field(value: unknown, key: string): unknown {
  return value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
}

// Prefer exchange and wallet explanations. Never stringify a request or signed payload.
export function failureReason(error: unknown): string | undefined {
  const data = field(field(error, "response"), "data");
  const apiError = field(data, "error");
  const cause = field(error, "cause");
  const messages = [
    field(apiError, "message"), apiError, field(data, "message"), field(data, "reason"),
    field(error, "reason"), field(error, "shortMessage"), field(cause, "shortMessage"),
    field(cause, "message"), field(data, "code"), field(error, "message"), error,
  ];
  for (const value of messages) {
    if (typeof value !== "string") continue;
    const line = value.trim().split(/[\r\n]/, 1)[0];
    if (!line || "<{[".includes(line[0]) || /private[ _-]?key|authorization:|bearer |https?:\/\//i.test(line)) continue;
    const text = line.replace(/0x[\da-f]{64,}/gi, "…");
    if (/^[A-Z]+(?:_[A-Z]+)+$/.test(text)) return text[0] + text.slice(1).toLowerCase().replaceAll("_", " ");
    return text.length > 200 ? text.slice(0, 197) + "…" : text;
  }
  return undefined;
}

export function batchFailureReason(results: PromiseSettledResult<unknown>[]) {
  const reasons = new Set<string>();
  for (const result of results) {
    if (result.status !== "rejected") continue;
    const reason = failureReason(result.reason);
    if (reason) reasons.add(reason);
    if (reasons.size === 2) break;
  }
  return [...reasons].join(" · ") || undefined;
}
