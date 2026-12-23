import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { CosmicCanvasProvider } from "@/components/motion/CosmicCanvas";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TopNav } from "@/components/TopNav";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Googol — Rarity Trivia, Without the Broken Lists",
  description:
    "Daily & unlimited rarity trivia powered by real Wikidata facts, transparent Empirical Bayes scoring, forgiving matching, zero ads, and free unlimited play.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  interactiveWidget: "resizes-content",
  themeColor: "#060811",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="cosmic-bg relative min-h-dvh antialiased">
        <ThemeProvider>
          <CosmicCanvasProvider>
            <div className="relative z-10 flex min-h-dvh flex-col">
              <TopNav />
              <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pb-12 pt-4 sm:px-6 sm:pt-6">
                {children}
              </main>
              <footer className="mx-auto w-full max-w-5xl border-t border-[var(--hairline)] px-4 py-7 text-center font-mono-num text-[11px] tracking-wide text-[var(--text-soft)]">
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
                  <span className="font-semibold text-[var(--text-muted)]">GOOGOL (10¹⁰⁰)</span>
                  <span className="opacity-40">·</span>
                  <span>Zero ads · Free Unlimited</span>
                  <span className="opacity-40">·</span>
                  <span>Grounded in Wikidata &amp; Wikimedia Pageviews</span>
                </div>
              </footer>
            </div>
          </CosmicCanvasProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
