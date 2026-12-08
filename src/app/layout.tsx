import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { SimuHubLogo } from "@/components/brand/simuhub-logo";
import { NavAuth } from "@/components/nav/nav-auth";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SimuHub | Telemetría de Comunidad",
  description: "SimuHub: comunidad de simracing con clips, setups y radar en vivo.",
};

// Se ejecuta antes del primer paint para evitar el "flash" de tema incorrecto.
const themeInitScript = `try{var t=localStorage.getItem("simuhub-theme");document.documentElement.dataset.theme=(t==="light"||t==="dark")?t:"dark"}catch(e){document.documentElement.dataset.theme="dark"}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg text-fg selection:bg-accent selection:text-on-accent">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />

        <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
          <nav
            aria-label="Navegación principal"
            className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4"
          >
            <div className="flex items-center gap-5">
              <Link
                href="/"
                className="flex items-center gap-2 text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <SimuHubLogo size={28} className="shrink-0 text-fg" />
                <span className="text-lg font-bold tracking-tight text-fg">
                  Simu<span className="text-accent">Hub</span>
                </span>
              </Link>

              <Link
                href="/twitch"
                className="font-mono text-xs font-semibold uppercase tracking-wider text-muted transition hover:text-fg"
              >
                Twitch
              </Link>

              <Link
                href="/comisarios"
                className="font-mono text-xs font-semibold uppercase tracking-wider text-muted transition hover:text-fg"
              >
                Comisarios
              </Link>

              <Link
                href="/news"
                className="font-mono text-xs font-semibold uppercase tracking-wider text-muted transition hover:text-fg"
              >
                News
              </Link>
              <Link
                href="/play"
                className="font-mono text-xs font-semibold uppercase tracking-wider text-muted transition hover:text-fg"
              >
                Jugar
              </Link>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Suspense fallback={<div className="h-8 w-24" aria-hidden="true" />}>
                <NavAuth />
              </Suspense>
            </div>
          </nav>
        </header>

        {children}
      </body>
    </html>
  );
}
