import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-black text-white selection:bg-[#7B2FFF] selection:text-white">
        <header className="sticky top-0 z-40 border-b border-[#7B2FFF]/30 bg-black/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2FFF]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#7B2FFF] font-mono text-xs font-black text-white">
                S
              </span>
              <span className="text-lg font-bold tracking-tight text-white">
                Simu<span className="text-[#7B2FFF]">Hub</span>
              </span>
            </Link>

            <span className="hidden font-mono text-[11px] uppercase tracking-widest text-white/50 sm:inline">
              Telemetry // Community
            </span>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
