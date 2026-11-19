import Link from "next/link";
import type { Metadata } from "next";
import {
  Inbox,
  Clock3,
  AlertTriangle,
  CheckCircle2,
  Zap,
} from "lucide-react";
import {
  getDashboardMetrics,
  getSessionContext,
  listContractors,
  listProperties,
} from "@/lib/db/queries";
import {
  TicketsTable,
  type TicketListItem,
} from "@/components/app/tickets-table";
import { formatCurrency, statusLabel, urgencyLabel } from "@/lib/format";
import {
  buildTriageInsights,
  extractTicketIssueTags,
} from "@/lib/triage-insights";

export const metadata: Metadata = { title: "Tickets" };

export default async function DashboardPage() {
  const [
    { open, pending, urgent, resolved, tickets },
    properties,
    contractors,
    { agency },
  ] = await Promise.all([
    getDashboardMetrics(),
    listProperties(),
    listContractors(),
    getSessionContext(),
  ]);

  const propMap = new Map(properties.map((p) => [p.id, p]));
  const contractorMap = new Map(contractors.map((c) => [c.id, c]));
  const insights = buildTriageInsights(tickets);

  const ticketItems: TicketListItem[] = tickets.map((t) => {
    const prop = propMap.get(t.property_id);
    const contractor =
      (t.assigned_contractor_id && contractorMap.get(t.assigned_contractor_id)) ||
      (t.suggested_contractor_id && contractorMap.get(t.suggested_contractor_id)) ||
      null;
    const propertyLabel = prop
      ? `${prop.unit_label ? `${prop.unit_label} · ` : ""}${prop.address_line}`
      : "Unknown property";
    const title = t.title ?? "New maintenance report";

    return {
      id: t.id,
      title,
      propertyLabel,
      addressLine: prop?.address_line ?? "",
      unitLabel: prop?.unit_label ?? null,
      tenantName: t.tenant_name,
      channel: t.channel,
      urgency: t.urgency,
      status: t.status,
      autoDispatched: Boolean(t.auto_dispatched),
      managerApproved: Boolean(t.manager_approved),
      estimatedCost:
        typeof t.estimated_cost === "number" && Number.isFinite(t.estimated_cost)
          ? t.estimated_cost
          : null,
      issueTags: extractTicketIssueTags(t),
      createdAt: t.created_at,
      exportRow: {
        id: t.id,
        title,
        property: propertyLabel,
        landlord: prop?.landlord_name ?? prop?.landlord_email ?? "",
        status: statusLabel[t.status] ?? t.status,
        urgency: t.urgency ? urgencyLabel(t.urgency) : "",
        trade: t.trade ?? "",
        risk: t.risk ?? "",
        estimatedCost:
          typeof t.estimated_cost === "number" &&
          Number.isFinite(t.estimated_cost)
            ? formatCurrency(t.estimated_cost)
            : "",
        contractor: contractor ? `${contractor.name} (${contractor.trade})` : "",
        channel: t.channel,
        tenantName: t.tenant_name ?? "",
        tenantContact: t.tenant_contact ?? prop?.tenant_phone ?? "",
        accessNotes: t.access_notes ?? "",
        summary: t.summary ?? "",
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      },
    };
  });

  const cards = [
    { label: "Open jobs", value: open, icon: Inbox, tone: "text-foreground" },
    { label: "Awaiting approval", value: pending, icon: Clock3, tone: "text-amber-600" },
    { label: "Urgent", value: urgent, icon: AlertTriangle, tone: "text-red-600" },
    { label: "Resolved", value: resolved, icon: CheckCircle2, tone: "text-primary" },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Maintenance tickets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every reported issue, triaged and ready for action.
          </p>
        </div>
        <Link
          href="/dashboard/settings"
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
        >
          <Zap
            className={`h-3.5 w-3.5 ${
              agency?.auto_dispatch_enabled ? "text-primary" : "text-muted-foreground"
            }`}
          />
          Auto-dispatch: {agency?.auto_dispatch_enabled ? "On" : "Off"}
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{c.label}</span>
              <c.icon className={`h-4 w-4 ${c.tone}`} />
            </div>
            <div className="mt-3 text-3xl font-semibold tracking-[-0.03em] tabular-nums">
              {c.value}
            </div>
          </div>
        ))}
      </div>

      <TicketsTable
        items={ticketItems}
        hasProperties={properties.length > 0}
        insights={insights}
      />
    </div>
  );
}
