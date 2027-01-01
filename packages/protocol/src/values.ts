/** What came from elsewhere, to look for its fields: one without any for what has none. */
export const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
