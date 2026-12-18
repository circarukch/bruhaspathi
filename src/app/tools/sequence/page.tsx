import type { Metadata } from "next";
import SequenceTool from "./SequenceTool";

export const metadata: Metadata = {
  title: "DNA and protein sequence toolkit",
  description: "Reverse complement, translation, ORF finder, restriction sites, GC content, molecular weight and pI. Runs in your browser.",
};

export default function Page() {
  return <SequenceTool />;
}
