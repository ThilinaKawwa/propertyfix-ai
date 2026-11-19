import { ShieldCheck, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  statusClass,
  statusLabel,
  urgencyClass,
  urgencyLabel,
} from "@/lib/format";
import type { TicketStatus, Urgency } from "@/lib/types";

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        statusClass[status],
      )}
    >
      {statusLabel[status]}
    </span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: Urgency | null }) {
  if (!urgency)
    return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        urgencyClass[urgency],
      )}
    >
      {urgencyLabel(urgency)}
    </span>
  );
}

export function AutoDispatchApprovalBadge({
  autoDispatched,
  managerApproved,
}: {
  autoDispatched?: boolean;
  managerApproved?: boolean;
}) {
  if (!autoDispatched) return null;

  if (!managerApproved) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        <Zap className="h-3 w-3" />
        Auto · Needs approval
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
      <ShieldCheck className="h-3 w-3" />
      Auto · Approved
    </span>
  );
}
