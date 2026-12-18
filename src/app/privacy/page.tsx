import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy and data" };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10 text-[15px] leading-relaxed">
      <h1 className="text-3xl font-semibold tracking-tight">Privacy and your data</h1>
      <p className="mt-3">
        <strong>Your lab files stay on your computer.</strong> When you open a FASTA file or a Ct table, the browser reads
        it and every calculation runs in the page itself. The file is not sent to Bruhaspathi or anyone else, and it is
        gone when you close the tab.
      </p>
      <p className="mt-3 text-muted">
        Even so, remove patient names and identifiers from files before you analyse them, as you would with any software.
      </p>
      <p className="mt-3 text-muted">
        A full privacy policy covering accounts, class bookings and payments will be published before those features go
        live.
      </p>
    </article>
  );
}
