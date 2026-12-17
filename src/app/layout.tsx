import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono-face", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Bruhaspathi — Life-science tools and live classes", template: "%s · Bruhaspathi" },
  description:
    "Browser-based molecular biology tools for labs and clinicians: sequence analysis, PCR primer design and qPCR gene expression. Your data never leaves your computer.",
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
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <Logo />
              <span className="text-lg">Bruhaspathi</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-3 py-1.5 text-muted hover:bg-brand-50 hover:text-ink">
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
              <div className="font-semibold text-ink">Bruhaspathi</div>
              <p className="mt-1">Life-science tools and live classes for labs, clinicians and students.</p>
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

function Logo() {
  // A stylised double helix inside a circle
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="var(--color-brand-600)" />
      <path d="M11 6c0 7 10 7 10 10s-10 3-10 10" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M21 6c0 7-10 7-10 10s10 3 10 10" stroke="#a9d6d0" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M13 10h6M13 22h6" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
