// Etiqueta discreta del origen del estado de stream (sin dependencias de Prisma).
export function formatStreamSource(source: string | null | undefined): string {
  return source === "TWITCH_WEBHOOK" ? "AUTO · TWITCH" : "MANUAL";
}
