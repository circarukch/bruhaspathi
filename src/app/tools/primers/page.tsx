import type { Metadata } from "next";
import PrimerTool from "./PrimerTool";

export const metadata: Metadata = {
  title: "PCR primer designer",
  description: "Design and check PCR primers: nearest-neighbour Tm (Primer3-compatible), GC clamp, dimers, hairpins and in-silico PCR. Runs in your browser.",
};

export default function Page() {
  return <PrimerTool />;
}
