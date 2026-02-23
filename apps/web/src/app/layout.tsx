import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Soluva — Real Problems, Surfaced",
  description:
    "AI-powered aggregator that collects public internet discussions, extracts real problems, and surfaces them as structured insights.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/80 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <a href="/" className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-soluva-600 text-sm font-bold text-white">
                S
              </div>
              <span className="text-xl font-bold text-gray-900">Soluva</span>
            </a>
            <p className="hidden text-sm text-gray-500 sm:block">
              Real Problems, Surfaced
            </p>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
