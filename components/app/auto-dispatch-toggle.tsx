"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Zap,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { updateAutoDispatchSetting } from "@/lib/actions/agency";
import { cn } from "@/lib/utils";

export function AutoDispatchToggle({
  initialEnabled,
}: {
  initialEnabled: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [pending, startTransition] = useTransition();

  function handleToggle() {
    const next = !enabled;
    setEnabled(next);

    startTransition(async () => {
      const res = await updateAutoDispatchSetting(next);
      if (res.error) {
        setEnabled(!next);
        toast.error(res.error);
        return;
      }
      toast.success(
        next
          ? "Auto-dispatch enabled for low-risk minor issues"
          : "Auto-dispatch disabled — all jobs require manual dispatch",
      );
      router.refresh();
    });
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors",
              enabled
                ? "bg-primary/15 text-primary"
                : "bg-secondary text-muted-foreground",
            )}
          >
            <Zap className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight">
                Auto-dispatch
              </h2>
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  enabled
                    ? "border-primary/20 bg-primary/10 text-primary"
                    : "border-transparent bg-muted text-muted-foreground",
                )}
              >
                {enabled ? "Enabled" : "Off"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Automatically send low-risk, minor maintenance issues to the
              best-matched contractor right after AI triage, while still
              flagging each ticket for manager approval.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Toggle global auto-dispatch"
          disabled={pending}
          onClick={handleToggle}
          className={cn(
            "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
            enabled ? "bg-primary" : "bg-input",
          )}
        >
          <span
            className={cn(
              "pointer-events-none flex h-6 w-6 items-center justify-center rounded-full bg-card shadow-sm transition-transform",
              enabled ? "translate-x-5" : "translate-x-0",
            )}
          >
            {pending && (
              <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
            )}
          </span>
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-background p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            Auto-dispatched criteria
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Applies only to <strong className="text-foreground">low urgency</strong>{" "}
            tickets with minor or no significant risk when a matching contractor
            is on file.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-background p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-amber-600" />
            Manager approval required
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Every auto-dispatched ticket stays marked{" "}
            <strong className="text-foreground">Needs approval</strong> in your
            dashboard until a manager reviews and approves it.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-background p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Always held for review
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Medium/urgent jobs, water, gas, electrical, or security risks — and
            jobs with no matched contractor — always wait for manual dispatch.
          </p>
        </div>
      </div>
    </div>
  );
}
