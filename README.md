# Bruhaspathi

Life-science tools and live classes for hospital and private labs, clinicians, researchers and students.

All tools run **entirely in the browser**: lab files are read locally and never uploaded. Every tool has a mode for real
data and a demo/simulation mode for teaching. For research and education only, not for diagnostic use.

## Tools

| Tool | Route | Methods |
|---|---|---|
| DNA/protein sequence toolkit | `/tools/sequence` | FASTA parsing, reverse complement, six-frame translation (NCBI table 1), ORF finder, restriction sites, IUPAC motif search, OligoCalc MW, ProtParam MW, EMBOSS pI, Pace extinction coefficient |
| PCR primer designer | `/tools/primers` | SantaLucia 1998 nearest-neighbour Tm with salt and Mg²⁺ (von Ahsen) correction, tested against Primer3; GC clamp, dimer and hairpin screens, in-silico PCR, ranked pair design |
| qPCR expression calculator | `/tools/qpcr` | Livak 2^-ΔΔCt, Pfaffl efficiency correction, multiple reference genes, replicate QC, Welch t-test, standard-curve efficiency, Ct simulator |

The science code lives in `src/lib/bio/` as pure TypeScript with unit tests in `src/lib/bio/__tests__/`.

## Develop

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests (vitest)
npm run lint
npm run build
```

Built with Next.js (App Router), React, TypeScript and Tailwind CSS. All pages are static, so the site can be hosted on
Vercel, Netlify, Cloudflare Pages or any Node host.

## Roadmap

1. Starter tools (this release)
2. Accounts and a dashboard to save analyses
3. Live classes: booking, scheduling, video links, payments (Stripe, Razorpay for UPI)
4. Launch on the production domain with legal pages
