"use client";

import { Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { IssueTagInsight } from "@/lib/triage-insights";

const WEIGHT_STYLES: Record<IssueTagInsight["weight"], string> = {
  1: "px-2.5 py-1 text-xs font-medium",
  2: "px-3 py-1.5 text-xs font-medium",
  3: "px-3.5 py-1.5 text-sm font-semibold",
  4: "px-4 py-2 text-base font-semibold",
};

export function TriageInsights({
  tags,
  analyzedCount,
  activeTag,
  onSelectTag,
}: {
  tags: IssueTagInsight[];
  analyzedCount: number;
  activeTag: string | null;
  onSelectTag: (tag: string | null) => void;
}) {
  return (
    <section
      aria-label="Triage Insights"
      className="mt-6 rounded-2xl border border-border bg-card p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Triage Insights</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Most frequent maintenance issues across recent tickets. Click a
              tag to filter.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeTag && (
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/15"
            >
              Topic: {activeTag}
              <X className="h-3 w-3" />
            </button>
          )}
          <span className="text-xs text-muted-foreground">
            {analyzedCount} recent ticket{analyzedCount === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {tags.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-border bg-secondary/20 px-4 py-6 text-center text-xs text-muted-foreground">
          No issue trends yet — frequent topics like leaks, heating, or
          electrical will appear here as tickets are triaged.
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {tags.map((item) => {
            const isSelected = activeTag === item.tag;
            return (
              <button
                key={item.tag}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTag(isSelected ? null : item.tag)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-2 rounded-full border transition-all",
                  WEIGHT_STYLES[item.weight],
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border bg-secondary/50 text-foreground hover:border-primary/40 hover:bg-primary/10 hover:text-primary",
                )}
              >
                {item.urgentCount > 0 && (
                  <span
                    title={`${item.urgentCount} urgent`}
                    className={cn(
                      "h-1.5 w-1.5 shrink-0 rounded-full",
                      isSelected ? "bg-primary-foreground" : "bg-red-500",
                    )}
                  />
                )}
                <span>{item.tag}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 font-mono text-[11px] leading-4",
                    isSelected
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-background/80 text-muted-foreground",
                  )}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
