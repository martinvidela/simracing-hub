const SHORT_MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

/**
 * Formatea una fecha como tiempo relativo compacto o `DD-mes` pasado una semana.
 */
export function formatCompactDate(value: Date | string, nowMs: number): string {
  const date = value instanceof Date ? value : new Date(value);
  const diffMs = Math.max(0, nowMs - date.getTime());
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) {
    return "ahora";
  }
  if (diffMin < 60) {
    return `${diffMin} m`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `${diffHours} h`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `${diffDays} d`;
  }
  const day = String(date.getDate()).padStart(2, "0");
  const month = SHORT_MONTHS[date.getMonth()] ?? "ene";
  return `${day}-${month}`;
}
