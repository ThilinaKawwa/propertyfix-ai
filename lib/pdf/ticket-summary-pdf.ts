import { jsPDF } from "jspdf";
import {
  formatCurrency,
  formatDateTime,
  statusLabel,
  urgencyLabel,
} from "@/lib/format";
import type {
  Attachment,
  Contractor,
  Property,
  Ticket,
  TicketMessage,
} from "@/lib/types";

export interface TicketPdfReportData {
  agencyName: string;
  ticket: Ticket;
  property: Property | null;
  assignedContractor: Contractor | null;
  suggestedContractor: Contractor | null;
  messages: TicketMessage[];
  attachments: Attachment[];
  activity: { actor: string; action: string; meta: unknown; created_at: string }[];
}

const COLORS = {
  ink: [11, 18, 32] as const,
  slate: [71, 85, 105] as const,
  muted: [100, 116, 139] as const,
  border: [226, 232, 240] as const,
  surface: [248, 250, 252] as const,
  primary: [14, 124, 102] as const,
  primarySoft: [230, 243, 239] as const,
  urgentBg: [254, 226, 226] as const,
  urgentText: [185, 28, 28] as const,
  amberBg: [254, 243, 199] as const,
  amberText: [146, 64, 14] as const,
  white: [255, 255, 255] as const,
};

/**
 * Normalizes typography characters outside WinAnsiEncoding so jsPDF's built-in
 * Helvetica font renders crisp text without glyph corruption (preserves £).
 */
function sanitizePdfText(value: string | null | undefined): string {
  if (!value) return "-";
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00B7/g, "|")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, "");
}

function formatFullDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function humanizeAction(action: string): string {
  const clean = action.replace(/_/g, " ").trim();
  if (!clean) return "Update";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function speakerLabel(role: TicketMessage["role"], tenantName: string | null): string {
  switch (role) {
    case "tenant":
      return tenantName?.trim() || "Tenant";
    case "manager":
      return "Property Manager";
    case "ai":
      return "AI Triage Assistant";
    case "system":
      return "System";
    default:
      return "Update";
  }
}

function buildFilename(ticket: Ticket): string {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const slug = (ticket.title ?? "ticket")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `maintenance-report-${slug || ticket.id.slice(0, 8)}-${dateStamp}.pdf`;
}

/**
 * Builds a clean, multi-page A4 PDF summary of a maintenance ticket suitable
 * for landlord updates and insurance claim documentation. Intentionally excludes
 * agency-private internal notes.
 */
export function generateTicketSummaryPdf(data: TicketPdfReportData): {
  blob: Blob;
  filename: string;
} {
  const {
    agencyName,
    ticket,
    property,
    assignedContractor,
    suggestedContractor,
    messages,
    attachments,
    activity,
  } = data;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const footerReserved = 18;
  const maxY = pageHeight - footerReserved;

  const shortRef = ticket.id.toUpperCase().slice(0, 16);
  const generatedAt = formatFullDateTime(new Date().toISOString());
  const propertyLabel = property
    ? `${property.unit_label ? `${property.unit_label}, ` : ""}${property.address_line}`
    : "Property on file";
  const contractor = assignedContractor ?? suggestedContractor;

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > maxY) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionTitle = (title: string) => {
    ensureSpace(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(sanitizePdfText(title), marginX, y);
    y += 2.2;
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.3);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5.5;
  };

  // --- Top Executive Header Banner ---
  doc.setFillColor(...COLORS.ink);
  doc.rect(0, 0, pageWidth, 34, "F");
  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, pageWidth, 2.2, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(148, 224, 206);
  doc.text(
    sanitizePdfText(agencyName.toUpperCase() || "PROPERTYFIX AI"),
    marginX,
    11,
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...COLORS.white);
  doc.text("Maintenance Ticket Summary Report", marginX, 19.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    "Prepared for Landlord & Insurance Documentation",
    marginX,
    26.5,
  );

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.white);
  doc.text(`Ref: ${sanitizePdfText(shortRef)}`, pageWidth - marginX, 14, {
    align: "right",
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Generated: ${sanitizePdfText(generatedAt)}`,
    pageWidth - marginX,
    20,
    { align: "right" },
  );

  y = 43;

  // --- Title & Status / Urgency Badges ---
  const issueTitle = sanitizePdfText(ticket.title ?? "Maintenance report");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.ink);
  const titleLines = doc.splitTextToSize(issueTitle, contentWidth - 58);
  doc.text(titleLines, marginX, y);

  // Status + Urgency badges aligned right
  const statusText = sanitizePdfText(statusLabel[ticket.status] ?? ticket.status);
  const urgencyText = ticket.urgency
    ? sanitizePdfText(`Urgency: ${urgencyLabel(ticket.urgency)}`)
    : "Urgency: Unset";

  const drawPill = (
    text: string,
    rightX: number,
    topY: number,
    bg: readonly [number, number, number],
    fg: readonly [number, number, number],
  ) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const w = doc.getTextWidth(text) + 6;
    doc.setFillColor(...bg);
    doc.roundedRect(rightX - w, topY - 4.4, w, 6.2, 1.8, 1.8, "F");
    doc.setTextColor(...fg);
    doc.text(text, rightX - w + 3, topY);
    return w;
  };

  const statusBg =
    ticket.status === "resolved" ? COLORS.primarySoft : COLORS.surface;
  const statusFg =
    ticket.status === "resolved" ? COLORS.primary : COLORS.ink;
  drawPill(statusText, pageWidth - marginX, y, statusBg, statusFg);

  const urgencyBg =
    ticket.urgency === "urgent"
      ? COLORS.urgentBg
      : ticket.urgency === "medium"
        ? COLORS.amberBg
        : COLORS.surface;
  const urgencyFg =
    ticket.urgency === "urgent"
      ? COLORS.urgentText
      : ticket.urgency === "medium"
        ? COLORS.amberText
        : COLORS.slate;
  drawPill(urgencyText, pageWidth - marginX, y + 7.5, urgencyBg, urgencyFg);

  y += Math.max(titleLines.length * 5.8, 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.slate);
  const propLines = doc.splitTextToSize(
    sanitizePdfText(propertyLabel),
    contentWidth - 58,
  );
  doc.text(propLines, marginX, y);
  y += Math.max(propLines.length * 4.5 + 5, 11);

  // --- Key Metadata & Financial Summary Card ---
  const estimatedCostStr =
    typeof ticket.estimated_cost === "number" &&
    Number.isFinite(ticket.estimated_cost)
      ? formatCurrency(ticket.estimated_cost)
      : "Not estimated";

  const landlordDisplay = property
    ? [property.landlord_name, property.landlord_email]
        .filter(Boolean)
        .join(" | ") || "Not listed"
    : "Not listed";

  const tenantDisplay =
    [ticket.tenant_name, ticket.tenant_contact ?? property?.tenant_phone]
      .filter(Boolean)
      .join(" | ") || "Not listed";

  const contractorDisplay = contractor
    ? [
        `${contractor.name} (${contractor.trade})`,
        contractor.phone || contractor.email,
      ]
        .filter(Boolean)
        .join(" | ")
    : "Unassigned";

  const metadataRows: [string, string, string, string][] = [
    [
      "REPORTED",
      formatFullDateTime(ticket.created_at),
      "LAST UPDATED",
      formatFullDateTime(ticket.updated_at),
    ],
    [
      "TRADE",
      ticket.trade ?? "General maintenance",
      "PRIMARY RISK",
      ticket.risk ?? "Standard",
    ],
    [
      "ESTIMATED COST",
      estimatedCostStr,
      "INTAKE CHANNEL",
      ticket.channel === "whatsapp" ? "WhatsApp" : "Web portal",
    ],
    [
      "LANDLORD",
      landlordDisplay,
      "TENANT",
      tenantDisplay,
    ],
    [
      assignedContractor ? "ASSIGNED CONTRACTOR" : "SUGGESTED CONTRACTOR",
      contractorDisplay,
      "ACCESS NOTES",
      ticket.access_notes ?? "No specific access notes",
    ],
  ];

  const colWidth = (contentWidth - 10) / 2;
  const col1X = marginX + 4;
  const col2X = marginX + 4 + colWidth + 4;

  // Measure box height dynamically so no cell text ever clips or overflows.
  const measuredRows = metadataRows.map(([l1, v1, l2, v2]) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const leftLines = doc.splitTextToSize(sanitizePdfText(v1), colWidth - 2);
    const rightLines = doc.splitTextToSize(sanitizePdfText(v2), colWidth - 2);
    const rowHeight = Math.max(leftLines.length, rightLines.length) * 4 + 6.5;
    return { l1, leftLines, l2, rightLines, rowHeight };
  });

  const totalBoxHeight =
    measuredRows.reduce((sum, r) => sum + r.rowHeight, 0) + 5;
  ensureSpace(totalBoxHeight + 6);

  doc.setFillColor(...COLORS.surface);
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentWidth, totalBoxHeight, 2.5, 2.5, "FD");

  let boxY = y + 5.5;
  for (let idx = 0; idx < measuredRows.length; idx++) {
    const r = measuredRows[idx];
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...COLORS.muted);
    doc.text(r.l1, col1X, boxY);
    doc.text(r.l2, col2X, boxY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(r.leftLines, col1X, boxY + 3.8);
    doc.text(r.rightLines, col2X, boxY + 3.8);

    boxY += r.rowHeight;
    if (idx < measuredRows.length - 1) {
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.2);
      doc.line(marginX + 4, boxY - 2.4, pageWidth - marginX - 4, boxY - 2.4);
    }
  }

  y += totalBoxHeight + 8;

  // --- Incident & Triage Summary ---
  drawSectionTitle("Incident & Triage Summary");

  const writeParagraph = (
    heading: string | null,
    body: string,
    shaded = false,
  ) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const innerWidth = shaded ? contentWidth - 8 : contentWidth;
    const lines = doc.splitTextToSize(sanitizePdfText(body), innerWidth);
    const blockHeight = lines.length * 4.4 + (heading ? 6 : 0) + (shaded ? 7 : 3);
    ensureSpace(blockHeight + 2);

    if (shaded) {
      doc.setFillColor(...COLORS.primarySoft);
      doc.roundedRect(marginX, y - 2, contentWidth, blockHeight, 2, 2, "F");
      y += 2.5;
    }

    const textX = shaded ? marginX + 4 : marginX;
    if (heading) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      const headingColor: readonly [number, number, number] = shaded
        ? COLORS.primary
        : COLORS.muted;
      doc.setTextColor(headingColor[0], headingColor[1], headingColor[2]);
      doc.text(sanitizePdfText(heading.toUpperCase()), textX, y);
      y += 4.5;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.ink);
    doc.text(lines, textX, y);
    y += lines.length * 4.4 + (shaded ? 5 : 4.5);
  };

  writeParagraph(
    "Triage overview",
    ticket.summary ?? "No triage summary recorded for this ticket.",
  );

  if (ticket.dispatch_message) {
    writeParagraph("Contractor job brief", ticket.dispatch_message);
  }

  if (ticket.landlord_summary) {
    writeParagraph("Landlord resolution summary", ticket.landlord_summary, true);
  }

  // --- Evidence / Attachments ---
  if (attachments.length > 0) {
    drawSectionTitle("Supporting Evidence on File");
    const photoCount = attachments.filter((a) => !a.mime?.startsWith("video")).length;
    const videoCount = attachments.filter((a) => a.mime?.startsWith("video")).length;
    const parts = [
      photoCount > 0 ? `${photoCount} photo${photoCount === 1 ? "" : "s"}` : null,
      videoCount > 0 ? `${videoCount} video${videoCount === 1 ? "" : "s"}` : null,
    ]
      .filter(Boolean)
      .join(" and ");

    writeParagraph(
      null,
      `This maintenance record includes ${parts} submitted by the tenant and archived securely in PropertyFix AI.`,
    );
  }

  // --- Chronological Status & Audit Trail ---
  drawSectionTitle("Status History & Audit Trail");

  const drawAuditTableHeader = () => {
    ensureSpace(12);
    doc.setFillColor(...COLORS.surface);
    doc.rect(marginX, y - 3.5, contentWidth, 6.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text("DATE & TIME", marginX + 2, y);
    doc.text("ACTOR", marginX + 44, y);
    doc.text("EVENT", marginX + 74, y);
    y += 5;
  };

  if (activity.length === 0) {
    writeParagraph(null, "No audit events logged yet.");
  } else {
    drawAuditTableHeader();
    for (let i = 0; i < activity.length; i++) {
      const entry = activity[i];
      const eventText = sanitizePdfText(humanizeAction(entry.action));
      const actorText = sanitizePdfText(
        entry.actor.charAt(0).toUpperCase() + entry.actor.slice(1),
      );
      const timeText = sanitizePdfText(formatDateTime(entry.created_at));

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      const eventLines = doc.splitTextToSize(eventText, contentWidth - 76);
      const rowH = Math.max(eventLines.length * 4.1 + 2.5, 6.2);

      if (y + rowH > maxY) {
        doc.addPage();
        y = 18;
        drawAuditTableHeader();
      }

      if (i % 2 === 1) {
        doc.setFillColor(251, 252, 253);
        doc.rect(marginX, y - 3.3, contentWidth, rowH, "F");
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...COLORS.muted);
      doc.text(timeText, marginX + 2, y);
      doc.setTextColor(...COLORS.slate);
      doc.text(actorText, marginX + 44, y);
      doc.setTextColor(...COLORS.ink);
      doc.text(eventLines, marginX + 74, y);

      y += rowH;
    }
    y += 4;
  }

  // --- Tenant Communication Log ---
  if (messages.length > 0) {
    drawSectionTitle("Communication Transcript");
    for (const msg of messages) {
      const speaker = sanitizePdfText(speakerLabel(msg.role, ticket.tenant_name));
      const ts = sanitizePdfText(formatDateTime(msg.created_at));
      const bodyLines = doc.splitTextToSize(
        sanitizePdfText(msg.content),
        contentWidth - 6,
      );
      const blockH = bodyLines.length * 4.2 + 7.5;
      ensureSpace(blockH + 2);

      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.25);
      doc.line(marginX, y - 2, marginX, y + blockH - 5.5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      const speakerColor: readonly [number, number, number] =
        msg.role === "tenant" ? COLORS.ink : COLORS.primary;
      doc.setTextColor(speakerColor[0], speakerColor[1], speakerColor[2]);
      doc.text(speaker, marginX + 3.5, y);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.muted);
      doc.text(ts, pageWidth - marginX, y, { align: "right" });

      y += 4;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...COLORS.slate);
      doc.text(bodyLines, marginX + 3.5, y);
      y += bodyLines.length * 4.2 + 4;
    }
  }

  // --- Running Footer across all pages ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageHeight - 10;
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerY - 4, pageWidth - marginX, footerY - 4);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      sanitizePdfText(
        `${agencyName || "PropertyFix AI"} | Confidential Landlord & Insurance Report`,
      ),
      marginX,
      footerY,
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - marginX,
      footerY,
      { align: "right" },
    );
  }

  const blob = doc.output("blob");
  const filename = buildFilename(ticket);
  return { blob, filename };
}

export function downloadTicketSummaryPdf(data: TicketPdfReportData): string {
  const { blob, filename } = generateTicketSummaryPdf(data);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
