"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, PoundSterling, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateTicketEstimatedCost } from "@/lib/actions/agency";
import { formatCurrency } from "@/lib/format";

function toInputValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return value.toFixed(2);
}

export function EstimatedCostCard({
  ticketId,
  initialCost,
}: {
  ticketId: string;
  initialCost: number | null | undefined;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [savedCost, setSavedCost] = useState<number | null>(
    typeof initialCost === "number" && Number.isFinite(initialCost)
      ? initialCost
      : null,
  );
  const [inputValue, setInputValue] = useState<string>(() =>
    toInputValue(initialCost),
  );

  const trimmed = inputValue.trim();
  const parsedValue = trimmed === "" ? null : Number(trimmed);
  const isDirty =
    (parsedValue === null && savedCost !== null) ||
    (parsedValue !== null &&
      Number.isFinite(parsedValue) &&
      Math.round(parsedValue * 100) / 100 !== savedCost);

  function saveEstimate(nextCost: number | null) {
    startTransition(async () => {
      const res = await updateTicketEstimatedCost(ticketId, nextCost);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      const normalized =
        nextCost === null ? null : Math.round(nextCost * 100) / 100;
      setSavedCost(normalized);
      setInputValue(toInputValue(normalized));
      toast.success(
        normalized === null
          ? "Estimated cost cleared"
          : `Estimated cost saved (${formatCurrency(normalized)})`,
      );
      router.refresh();
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (trimmed === "") {
      saveEstimate(null);
      return;
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) {
      toast.error("Enter a valid non-negative amount.");
      return;
    }
    saveEstimate(num);
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-primary/10 text-primary">
            <PoundSterling className="h-3.5 w-3.5" />
          </span>
          Estimated cost
        </div>
        <span className="text-sm font-semibold tabular-nums text-foreground">
          {savedCost !== null ? formatCurrency(savedCost) : "Not set"}
        </span>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        Record your budget estimate for this job to track maintenance spend on
        the dashboard.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <Label
            htmlFor="estimated-cost-input"
            className="text-xs text-muted-foreground"
          >
            Budget estimate (GBP)
          </Label>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
              £
            </span>
            <Input
              id="estimated-cost-input"
              type="number"
              inputMode="decimal"
              min="0"
              max="1000000"
              step="0.01"
              placeholder="0.00"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={pending}
              className="pl-7 tabular-nums"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="submit"
            size="sm"
            disabled={pending || !isDirty}
            className="flex-1 gap-1.5"
          >
            {pending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            {savedCost !== null ? "Update estimate" : "Save estimate"}
          </Button>
          {savedCost !== null && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => saveEstimate(null)}
              aria-label="Clear estimated cost"
              className="gap-1"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
