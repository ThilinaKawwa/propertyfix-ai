import {
  Bot,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Inbox,
  Send,
} from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Ticket, TicketStatus } from "@/lib/types";

interface ActivityEntry {
  actor: string;
  action: string;
  meta: unknown;
  created_at: string;
}

interface StageConfig {
  key: TicketStatus;
  label: string;
  icon: React.ElementType;
  matchActions: string[];
}

const STAGES: StageConfig[] = [
  {
    key: "intake",
    label: "Reported",
    icon: Inbox,
    matchActions: [
      "started_report",
      "reported_via_web",
      "reported_via_whatsapp",
      "status_changed_to_intake",
    ],
  },
  {
    key: "pending_approval",
    label: "Triaged",
    icon: Bot,
    matchActions: ["triaged_ticket", "status_changed_to_pending_approval"],
  },
  {
    key: "dispatched",
    label: "Dispatched",
    icon: Send,
    matchActions: [
      "approved_dispatch",
      "auto_dispatched",
      "status_changed_to_dispatched",
    ],
  },
  {
    key: "confirmed",
    label: "Confirmed",
    icon: CalendarCheck,
    matchActions: ["confirmed_attendance", "status_changed_to_confirmed"],
  },
  {
    key: "resolved",
    label: "Resolved",
    icon: CheckCircle2,
    matchActions: ["resolved", "status_changed_to_resolved"],
  },
];

const STATUS_ORDER: TicketStatus[] = [
  "intake",
  "pending_approval",
  "dispatched",
  "confirmed",
  "resolved",
];

function formatDuration(startIso: string, endIso: string): string | null {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;

  const totalMins = Math.round((end - start) / 60_000);
  if (totalMins < 1) return "<1m";
  if (totalMins < 60) return `${totalMins}m`;

  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs < 24) {
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }

  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h` : `${days}d`;
}

function findStageActivity(
  stage: StageConfig,
  activity: ActivityEntry[],
): ActivityEntry | null {
  for (const entry of activity) {
    if (stage.matchActions.includes(entry.action)) {
      return entry;
    }
    if (
      entry.meta &&
      typeof entry.meta === "object" &&
      "status" in entry.meta &&
      (entry.meta as { status?: string }).status === stage.key
    ) {
      return entry;
    }
  }
  return null;
}

function actorLabel(
  stageKey: TicketStatus,
  entry: ActivityEntry | null,
  ticket: Ticket,
): string | null {
  if (stageKey === "intake") {
    return ticket.channel === "whatsapp" ? "Via WhatsApp" : "Via web link";
  }
  if (!entry) return null;
  if (entry.action === "auto_dispatched") return "Auto-dispatched by AI";
  if (entry.action === "approved_dispatch") return "Approved by manager";
  if (entry.action === "triaged_ticket") return "AI triage";
  if (entry.action === "confirmed_attendance") return "Contractor confirmed";
  if (entry.action === "resolved") return "Closed by manager";
  return entry.actor ? `By ${entry.actor}` : null;
}

export function StatusTimeline({
  ticket,
  activity,
}: {
  ticket: Ticket;
  activity: ActivityEntry[];
}) {
  const currentIdx = STATUS_ORDER.indexOf(ticket.status);

  const steps = STAGES.map((stage, idx) => {
    const matched = findStageActivity(stage, activity);
    let timestamp: string | null = matched?.created_at ?? null;

    if (stage.key === "intake" && !timestamp) {
      timestamp = ticket.created_at;
    }
    if (stage.key === ticket.status && !timestamp) {
      timestamp = ticket.updated_at;
    }

    const isCurrent = idx === currentIdx;
    const isCompleted = idx < currentIdx || (isCurrent && ticket.status === "resolved");
    const isSkipped = idx < currentIdx && !timestamp;
    const isReached = idx <= currentIdx;

    return {
      ...stage,
      idx,
      timestamp,
      subtitle: actorLabel(stage.key, matched, ticket),
      isCurrent,
      isCompleted,
      isSkipped,
      isReached,
    };
  });

  const reportedAt = steps[0].timestamp ?? ticket.created_at;
  const resolvedAt = steps[4].timestamp;
  const totalElapsed =
    ticket.status === "resolved" && resolvedAt
      ? formatDuration(reportedAt, resolvedAt)
      : null;

  return (
    <section
      aria-label="Status transition timeline"
      className="mt-6 rounded-2xl border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Status timeline</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tracking transitions from initial report to resolution.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/50 px-3 py-1 text-xs font-medium text-muted-foreground">
          <Clock className="h-3.5 w-3.5 text-primary" />
          {totalElapsed ? (
            <span>
              Resolved in <strong className="text-foreground">{totalElapsed}</strong>
            </span>
          ) : (
            <span>
              Stage <strong className="text-foreground">{currentIdx + 1}</strong> of{" "}
              {STAGES.length}
            </span>
          )}
        </div>
      </div>

      {/* Desktop horizontal stepper */}
      <ol className="mt-6 hidden md:grid md:grid-cols-5">
        {steps.map((step, i) => {
          const prevTimestamp =
            i > 0
              ? steps
                  .slice(0, i)
                  .reverse()
                  .find((s) => s.timestamp)?.timestamp ?? null
              : null;
          const delta =
            step.timestamp && prevTimestamp
              ? formatDuration(prevTimestamp, step.timestamp)
              : null;
          const Icon = step.icon;

          return (
            <li key={step.key} className="relative flex flex-col items-center px-2 text-center">
              {/* Left connector */}
              {i > 0 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute left-0 top-4 h-0.5 w-1/2 -translate-y-1/2",
                    step.isReached && !step.isSkipped
                      ? "bg-primary"
                      : "border-t-2 border-dashed border-border bg-transparent",
                  )}
                />
              )}
              {/* Right connector */}
              {i < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className={cn(
                    "absolute right-0 top-4 h-0.5 w-1/2 -translate-y-1/2",
                    steps[i + 1].isReached && !steps[i + 1].isSkipped
                      ? "bg-primary"
                      : "border-t-2 border-dashed border-border bg-transparent",
                  )}
                />
              )}

              {/* Step node */}
              <div
                className={cn(
                  "relative z-10 grid h-8 w-8 place-items-center rounded-full border text-xs transition-colors",
                  step.isCompleted && !step.isSkipped
                    ? "border-primary bg-primary text-primary-foreground"
                    : step.isCurrent
                      ? "border-primary bg-primary/10 text-primary ring-4 ring-primary/15"
                      : step.isSkipped
                        ? "border-dashed border-border bg-muted text-muted-foreground"
                        : "border-border bg-background text-muted-foreground",
                )}
              >
                {step.isCompleted && !step.isSkipped && !step.isCurrent ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Icon className="h-3.5 w-3.5" />
                )}
              </div>

              {/* Labels & exact timestamp */}
              <p
                className={cn(
                  "mt-3 text-xs font-semibold",
                  step.isReached ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {step.label}
              </p>

              {step.timestamp ? (
                <p className="mt-1 font-mono text-[11px] text-foreground/80">
                  {formatDateTime(step.timestamp)}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {step.isSkipped ? "Skipped" : "Pending"}
                </p>
              )}

              {step.subtitle && step.isReached && !step.isSkipped && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {step.subtitle}
                </p>
              )}

              {delta && (
                <span className="mt-1.5 inline-flex rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                  +{delta}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {/* Mobile vertical timeline */}
      <ol className="mt-5 space-y-4 md:hidden">
        {steps.map((step, i) => {
          const prevTimestamp =
            i > 0
              ? steps
                  .slice(0, i)
                  .reverse()
                  .find((s) => s.timestamp)?.timestamp ?? null
              : null;
          const delta =
            step.timestamp && prevTimestamp
              ? formatDuration(prevTimestamp, step.timestamp)
              : null;
          const Icon = step.icon;

          return (
            <li key={step.key} className="relative flex gap-3.5">
              {i < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute left-4 top-8 h-[calc(100%-0.5rem)] w-0.5 -translate-x-1/2",
                    steps[i + 1].isReached && !steps[i + 1].isSkipped
                      ? "bg-primary"
                      : "border-l-2 border-dashed border-border bg-transparent",
                  )}
                />
              )}

              <div
                className={cn(
                  "relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border",
                  step.isCompleted && !step.isSkipped
                    ? "border-primary bg-primary text-primary-foreground"
                    : step.isCurrent
                      ? "border-primary bg-primary/10 text-primary ring-4 ring-primary/15"
                      : "border-border bg-background text-muted-foreground",
                )}
              >
                {step.isCompleted && !step.isSkipped && !step.isCurrent ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Icon className="h-3.5 w-3.5" />
                )}
              </div>

              <div className="min-w-0 flex-1 pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      step.isReached ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {step.label}
                  </p>
                  {delta && (
                    <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                      +{delta}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {step.timestamp ? (
                    <>
                      <span className="font-mono text-foreground/80">
                        {formatDateTime(step.timestamp)}
                      </span>
                      {step.subtitle ? ` · ${step.subtitle}` : ""}
                    </>
                  ) : step.isSkipped ? (
                    "Skipped"
                  ) : (
                    "Pending"
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
