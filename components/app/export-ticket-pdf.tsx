"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { TicketPdfReportData } from "@/lib/pdf/ticket-summary-pdf";

export function ExportTicketPdf({ data }: { data: TicketPdfReportData }) {
  const [generating, setGenerating] = useState(false);

  async function handleDownload() {
    if (generating) return;
    setGenerating(true);
    try {
      const { downloadTicketSummaryPdf } = await import(
        "@/lib/pdf/ticket-summary-pdf"
      );
      const filename = downloadTicketSummaryPdf(data);
      toast.success(`Downloaded PDF report (${filename})`);
    } catch (err) {
      console.error("[pdf] Failed to generate ticket summary PDF:", err);
      toast.error("Could not generate PDF summary. Please try again.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleDownload}
      disabled={generating}
      className="gap-1.5 whitespace-nowrap"
    >
      {generating ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <FileDown className="h-3.5 w-3.5" />
      )}
      {generating ? "Generating PDF…" : "Download PDF report"}
    </Button>
  );
}
