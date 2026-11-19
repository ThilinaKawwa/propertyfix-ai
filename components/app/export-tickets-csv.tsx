"use client";

import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export interface TicketExportRow {
  id: string;
  title: string;
  property: string;
  landlord: string;
  status: string;
  urgency: string;
  trade: string;
  risk: string;
  estimatedCost: string;
  contractor: string;
  channel: string;
  tenantName: string;
  tenantContact: string;
  accessNotes: string;
  summary: string;
  createdAt: string;
  updatedAt: string;
}

const HEADERS: { key: keyof TicketExportRow; label: string }[] = [
  { key: "id", label: "Ticket ID" },
  { key: "title", label: "Title" },
  { key: "property", label: "Property" },
  { key: "landlord", label: "Landlord" },
  { key: "status", label: "Status" },
  { key: "urgency", label: "Urgency" },
  { key: "trade", label: "Trade" },
  { key: "risk", label: "Risk" },
  { key: "estimatedCost", label: "Estimated Cost" },
  { key: "contractor", label: "Contractor" },
  { key: "channel", label: "Channel" },
  { key: "tenantName", label: "Tenant Name" },
  { key: "tenantContact", label: "Tenant Contact" },
  { key: "accessNotes", label: "Access Notes" },
  { key: "summary", label: "Summary" },
  { key: "createdAt", label: "Created At" },
  { key: "updatedAt", label: "Updated At" },
];

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function buildCsv(rows: TicketExportRow[]): string {
  const headerLine = HEADERS.map((h) => escapeCsvCell(h.label)).join(",");
  const dataLines = rows.map((row) =>
    HEADERS.map((h) => escapeCsvCell(row[h.key] ?? "")).join(","),
  );
  // Prefix UTF-8 BOM so Excel opens special characters cleanly.
  return "\uFEFF" + [headerLine, ...dataLines].join("\r\n");
}

export function ExportTicketsCsv({ rows }: { rows: TicketExportRow[] }) {
  function handleExport() {
    if (rows.length === 0) return;

    const csv = buildCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);

    const link = document.createElement("a");
    link.href = url;
    link.download = `maintenance-tickets-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    toast.success(
      `Exported ${rows.length} ticket${rows.length === 1 ? "" : "s"} to CSV`,
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleExport}
      disabled={rows.length === 0}
      className="gap-2"
    >
      <Download className="h-3.5 w-3.5" />
      Export to CSV
    </Button>
  );
}
