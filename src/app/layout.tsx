import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { SimuHubLogo } from "@/components/brand/simuhub-logo";
import { NavAuth } from "@/components/nav/nav-auth";
import { DesktopNavLinks } from "@/components/nav/primary-nav";
import { ProfileSearchButton } from "@/components/nav/profile-search-button";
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

const SITE_DESCRIPTION =
  "El rejunte de los pibes: clips, audios, encuestas, bardo en un solo lugar.";

export const metadata: Metadata = {
  metadataBase: new URL("https://simuhub.vercel.app"),
  title: {
    default: "SimuHub",
    template: "%s · SimuHub",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "SimuHub",
    locale: "es_AR",
    title: "SimuHub",
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary",
    title: "SimuHub",
    description: SITE_DESCRIPTION,
  },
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
      <body className="flex min-h-dvh flex-col bg-bg pb-[env(safe-area-inset-bottom)] text-fg selection:bg-accent selection:text-on-accent">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />

        <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
          <nav
            aria-label="Navegación principal"
            className="mx-auto flex h-13 w-full max-w-5xl items-center justify-between gap-2 px-3.5 sm:h-14 sm:px-6"
          >
            <div className="flex min-w-0 shrink-0 items-center gap-4">
              <Link
                href="/"
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg text-fg transition-[transform,opacity] duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:min-h-0 sm:gap-2"
              >
                <SimuHubLogo
                  size={24}
                  className="shrink-0 text-fg sm:h-7 sm:w-7"
                />
                <span className="shrink-0 text-base font-bold tracking-tight text-fg sm:text-lg">
                  Simu<span className="text-accent">Hub</span>
                </span>
              </Link>

              <Suspense
                fallback={
                  <div
                    className="hidden h-9 w-56 md:block"
                    aria-hidden="true"
                  />
                }
              >
                <DesktopNavLinks />
              </Suspense>
            </div>

            <div className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
              <ThemeToggle />
              <ProfileSearchButton />
              <Suspense
                fallback={
                  <div
                    className="h-10 w-20 shrink-0 sm:h-9 sm:w-28"
                    aria-hidden="true"
                  />
                }
              >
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
