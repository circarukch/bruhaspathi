import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Bruhaspathi Institute of Biosciences — Inspire · Inquire · Innovate", template: "%s · Bruhaspathi Institute of Biosciences" },
  description:
    "Bruhaspathi Institute of Biosciences: browser-based molecular biology tools for labs and clinicians, and live classes in the biosciences. Sequence analysis, PCR primer design and qPCR gene expression; your data never leaves your computer.",
};

const nav = [
  { href: "/tools", label: "Tools" },
  { href: "/classes", label: "Classes" },
  { href: "/about", label: "About" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-line bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
            <Link href="/" className="flex shrink-0 items-center gap-2 sm:gap-3">
              <BrandMark />
            </Link>
            <nav className="-mx-2 flex items-center gap-1 text-sm sm:mx-0">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-2 py-1.5 text-muted hover:bg-brand-50 hover:text-ink sm:px-3">
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="mt-16 border-t border-line bg-white">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm text-muted sm:grid-cols-3">
            <div>
              <div className="font-semibold text-ink">Bruhaspathi Institute of Biosciences</div>
              <p className="mt-0.5 text-xs tracking-wide text-tagline">Inspire · Inquire · Innovate</p>
              <p className="mt-2">Life-science tools and live classes for labs, clinicians and students.</p>
            </div>
            <div className="flex flex-col gap-1">
              <Link href="/tools/sequence" className="hover:text-ink">Sequence toolkit</Link>
              <Link href="/tools/primers" className="hover:text-ink">PCR primer designer</Link>
              <Link href="/tools/qpcr" className="hover:text-ink">qPCR ΔΔCt calculator</Link>
            </div>
            <div className="flex flex-col gap-1">
              <Link href="/privacy" className="hover:text-ink">Privacy and data</Link>
              <Link href="/about" className="hover:text-ink">About and methods</Link>
              <p className="mt-2 text-xs">For research and education only. Not for diagnostic use.</p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}

function BrandMark() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-mark.webp" alt="" width={44} height={42} className="h-9 w-auto sm:h-11" />
      <span className="flex flex-col leading-none">
        <span className="text-lg font-semibold tracking-[0.06em] whitespace-nowrap text-brand-500 uppercase sm:text-xl">Bruhaspathi</span>
        <span className="mt-1 text-[10px] font-medium tracking-[0.12em] whitespace-nowrap text-brand-700 uppercase">Institute of Biosciences</span>
      </span>
    </>
  );
}
