export function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value === null ? undefined : value;
  }

  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}
