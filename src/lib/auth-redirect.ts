// Acepta solo paths relativos internos. Evita open redirects como
// "//evil.com", "/\evil.com" o URLs absolutas.
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) {
    return "/";
  }

  if (!raw.startsWith("/") || raw.startsWith("//")) {
    return "/";
  }

  // Los navegadores normalizan "\" a "/" y tratan tabs/saltos como ignorables.
  if (/[\\\r\n\t]/.test(raw)) {
    return "/";
  }

  return raw;
}
