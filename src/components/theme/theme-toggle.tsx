"use client";

export function ThemeToggle() {
  function handleToggle() {
    const root = document.documentElement;
    const nextTheme = root.dataset.theme === "light" ? "dark" : "light";

    root.dataset.theme = nextTheme;

    try {
      localStorage.setItem("simuhub-theme", nextTheme);
    } catch {
      // localStorage puede estar bloqueado (modo privado): el tema aplica igual.
    }
  }

  // Los íconos se alternan por CSS según html[data-theme], así el primer
  // render coincide en servidor y cliente (sin mismatch de hidratación).
  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label="Cambiar entre tema oscuro y claro"
      title="Cambiar tema"
      className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg text-muted transition-[transform,opacity,color,background-color] duration-150 hover:bg-surface-2/60 hover:text-fg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9"
    >
      {/* Sol: visible en tema oscuro (click => claro) */}
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className="block [[data-theme=light]_&]:hidden"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </svg>

      {/* Luna: visible en tema claro (click => oscuro) */}
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className="hidden [[data-theme=light]_&]:block"
      >
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    </button>
  );
}
