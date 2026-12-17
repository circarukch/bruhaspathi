import type { Metadata } from "next";
import QpcrTool from "./QpcrTool";

export const metadata: Metadata = {
  title: "qPCR gene expression calculator (ΔΔCt)",
  description: "Relative gene expression from qPCR Ct values: Livak 2^-ΔΔCt and Pfaffl efficiency-corrected, multiple reference genes, replicate QC and statistics. Runs in your browser.",
};

export default function Page() {
  return <QpcrTool />;
}
