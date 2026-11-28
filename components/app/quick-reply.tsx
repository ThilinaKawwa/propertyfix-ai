"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Send, Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export type QuickReplyCategory =
  | "all"
  | "scheduling"
  | "status"
  | "info"
  | "emergency";

export interface QuickReplyTemplate {
  id: string;
  label: string;
  category: Exclude<QuickReplyCategory, "all">;
  text: string;
}

const CATEGORIES: { value: QuickReplyCategory; label: string }[] = [
  { value: "all", label: "All" },
  { value: "scheduling", label: "Scheduling" },
  { value: "status", label: "Status" },
  { value: "info", label: "Photos & Info" },
  { value: "emergency", label: "Emergency" },
];

function buildQuickReplies(context: {
  tenantName?: string | null;
  propertyLabel?: string | null;
  assignedContractorName?: string | null;
  trade?: string | null;
}): QuickReplyTemplate[] {
  const firstName = context.tenantName?.trim().split(/\s+/)[0] || null;
  const greeting = firstName ? `Hi ${firstName}, ` : "Hi, ";
  const tradeText = context.trade?.trim()
    ? context.trade.trim().toLowerCase()
    : "contractor";
  const propertyText = context.propertyLabel?.trim()
    ? ` at ${context.propertyLabel.trim()}`
    : "";
  const contractorText = context.assignedContractorName?.trim()
    ? context.assignedContractorName.trim()
    : `our ${tradeText}`;

  return [
    {
      id: "confirm-receipt",
      label: "Confirm receipt",
      category: "status",
      text: `${greeting}thanks for reporting this. We've reviewed your request${propertyText} and are arranging the right ${tradeText} — we'll update you shortly.`,
    },
    {
      id: "request-access",
      label: "Request access slots",
      category: "scheduling",
      text: `${greeting}could you share two time windows over the next 48 hours when our ${tradeText} can attend, or confirm if we have permission to release our office keys?`,
    },
    {
      id: "contractor-assigned",
      label: "Contractor assigned",
      category: "scheduling",
      text: `${greeting}good news — we've assigned ${contractorText} to this job. They will contact you directly to confirm their arrival window.`,
    },
    {
      id: "request-photos",
      label: "Request photo or video",
      category: "info",
      text: `${greeting}could you share a clear photo or short video of the issue (including any boiler error code or appliance model label if relevant)? That helps our contractor bring the right parts on the first visit.`,
    },
    {
      id: "landlord-approval",
      label: "Awaiting landlord sign-off",
      category: "status",
      text: `${greeting}we've sent the quote for this repair to the landlord for approval. We'll book the contractor visit as soon as we receive confirmation.`,
    },
    {
      id: "emergency-isolation",
      label: "Leak / safety guidance",
      category: "emergency",
      text: `${greeting}if water is actively leaking, please turn off the nearest isolation valve or main stopcock if it is safe to do so, place a container underneath, and keep electrical items clear while our engineer is arranged.`,
    },
    {
      id: "confirm-resolved",
      label: "Confirm repair complete",
      category: "status",
      text: `${greeting}${contractorText} let us know the work has been completed. Could you confirm everything is working properly so we can close this ticket?`,
    },
  ];
}

export function QuickReply({
  tenantName,
  propertyLabel,
  assignedContractorName,
  trade,
  disabled,
  selectedId,
  onSelect,
  onSendNow,
}: {
  tenantName?: string | null;
  propertyLabel?: string | null;
  assignedContractorName?: string | null;
  trade?: string | null;
  disabled?: boolean;
  selectedId?: string | null;
  onSelect: (template: QuickReplyTemplate) => void;
  onSendNow: (template: QuickReplyTemplate) => void;
}) {
  const [open, setOpen] = useState(true);
  const [category, setCategory] = useState<QuickReplyCategory>("all");

  const templates = useMemo(
    () =>
      buildQuickReplies({
        tenantName,
        propertyLabel,
        assignedContractorName,
        trade,
      }),
    [tenantName, propertyLabel, assignedContractorName, trade],
  );

  const visibleTemplates = useMemo(
    () =>
      category === "all"
        ? templates
        : templates.filter((t) => t.category === category),
    [templates, category],
  );

  return (
    <div className="rounded-xl border border-border bg-secondary/25 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground transition-colors hover:text-primary"
        >
          <Zap className="h-3.5 w-3.5 text-primary" />
          Quick reply
          <span className="font-normal text-muted-foreground tabular-nums">
            · {visibleTemplates.length}
          </span>
          {open ? (
            <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </button>

        {open && (
          <div
            role="tablist"
            aria-label="Filter quick replies by category"
            className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-secondary/80 p-0.5"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat.value)}
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-all",
                    active
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {open && (
        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
          {visibleTemplates.map((tpl) => {
            const isSelected = selectedId === tpl.id;
            return (
              <div
                key={tpl.id}
                className={cn(
                  "group flex items-start gap-2 rounded-lg border bg-card px-3 py-2 text-left transition-colors",
                  isSelected
                    ? "border-primary/50 bg-primary/[0.04]"
                    : "border-border hover:border-foreground/20 hover:bg-secondary/40",
                )}
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelect(tpl)}
                  className="min-w-0 flex-1 text-left disabled:opacity-50"
                >
                  <p className="truncate text-xs font-medium text-foreground">
                    {tpl.label}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                    {tpl.text}
                  </p>
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSendNow(tpl)}
                  title={`Send "${tpl.label}" immediately`}
                  aria-label={`Send quick reply: ${tpl.label}`}
                  className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary disabled:opacity-50"
                >
                  <Send className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
