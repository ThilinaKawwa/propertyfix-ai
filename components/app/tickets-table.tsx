"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Inbox,
  Loader2,
  MessageCircle,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AutoDispatchApprovalBadge,
  StatusBadge,
  UrgencyBadge,
} from "@/components/app/badges";
import {
  ExportTicketsCsv,
  type TicketExportRow,
} from "@/components/app/export-tickets-csv";
import { TriageInsights } from "@/components/app/triage-insights";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  bulkDeleteTickets,
  bulkUpdateTicketStatus,
} from "@/lib/actions/agency";
import { formatCurrency, statusLabel, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { IssueTagInsight } from "@/lib/triage-insights";
import type { TicketStatus, Urgency } from "@/lib/types";

export interface TicketListItem {
  id: string;
  title: string;
  propertyLabel: string;
  addressLine: string;
  unitLabel: string | null;
  tenantName: string | null;
  channel: "web" | "whatsapp";
  urgency: Urgency | null;
  status: TicketStatus;
  autoDispatched?: boolean;
  managerApproved?: boolean;
  estimatedCost: number | null;
  issueTags?: string[];
  createdAt: string;
  exportRow: TicketExportRow;
}

const BULK_STATUS_OPTIONS: TicketStatus[] = [
  "intake",
  "pending_approval",
  "dispatched",
  "confirmed",
  "resolved",
];

type UrgencyFilter = "all" | "urgent" | "high" | "normal";
type StatusFilter = "all" | "open" | "pending" | "resolved";

const STATUS_FILTER_ITEMS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "pending", label: "Pending" },
  { value: "resolved", label: "Resolved" },
];

const URGENCY_FILTER_ITEMS: { value: UrgencyFilter; label: string }[] = [
  { value: "all", label: "All urgencies" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
];

function matchesStatusFilter(
  item: TicketListItem,
  filter: StatusFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "open") return item.status !== "resolved";
  if (filter === "pending") {
    return (
      item.status === "pending_approval" ||
      (Boolean(item.autoDispatched) &&
        !Boolean(item.managerApproved) &&
        item.status !== "resolved")
    );
  }
  if (filter === "resolved") return item.status === "resolved";
  return true;
}

function matchesUrgencyFilter(
  urgency: Urgency | null,
  filter: UrgencyFilter,
): boolean {
  if (filter === "all") return true;
  const val = (urgency ?? "").toLowerCase();
  if (filter === "urgent") return val === "urgent";
  if (filter === "high") return val === "medium" || val === "high";
  if (filter === "normal") return val === "low" || val === "normal";
  return true;
}

export function TicketsTable({
  items,
  hasProperties,
  insights,
}: {
  items: TicketListItem[];
  hasProperties: boolean;
  insights?: {
    tags: IssueTagInsight[];
    analyzedCount: number;
  };
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("all");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const selectAllRef = useRef<HTMLInputElement>(null);

  const normalizedQuery = query.trim().toLowerCase();
  const hasFilter = Boolean(
    normalizedQuery ||
      activeTag ||
      statusFilter !== "all" ||
      urgencyFilter !== "all",
  );

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: items.length,
      open: 0,
      pending: 0,
      resolved: 0,
    };
    for (const item of items) {
      if (matchesStatusFilter(item, "open")) counts.open += 1;
      if (matchesStatusFilter(item, "pending")) counts.pending += 1;
      if (matchesStatusFilter(item, "resolved")) counts.resolved += 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (!matchesStatusFilter(item, statusFilter)) {
        return false;
      }
      if (!matchesUrgencyFilter(item.urgency, urgencyFilter)) {
        return false;
      }
      if (activeTag && !(item.issueTags?.includes(activeTag) ?? false)) {
        return false;
      }
      if (!normalizedQuery) return true;
      const addressMatch =
        item.propertyLabel.toLowerCase().includes(normalizedQuery) ||
        item.addressLine.toLowerCase().includes(normalizedQuery) ||
        (item.unitLabel?.toLowerCase().includes(normalizedQuery) ?? false);
      const tenantMatch =
        item.tenantName?.toLowerCase().includes(normalizedQuery) ?? false;
      return addressMatch || tenantMatch;
    });
  }, [items, normalizedQuery, activeTag, statusFilter, urgencyFilter]);

  // Keep selection valid against current items without an extra effect.
  const activeSelectedIds = useMemo(() => {
    const valid = new Set(items.map((item) => item.id));
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (valid.has(id)) next.add(id);
    }
    return next;
  }, [items, selectedIds]);

  const selectedCount = activeSelectedIds.size;

  const visibleSelectedCount = useMemo(
    () =>
      filteredItems.reduce(
        (acc, item) => acc + (activeSelectedIds.has(item.id) ? 1 : 0),
        0,
      ),
    [filteredItems, activeSelectedIds],
  );

  const allVisibleSelected =
    filteredItems.length > 0 && visibleSelectedCount === filteredItems.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < filteredItems.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const exportRows = useMemo(() => {
    const source =
      selectedCount > 0
        ? filteredItems.filter((item) => activeSelectedIds.has(item.id))
        : filteredItems;
    return source.map((item) => item.exportRow);
  }, [filteredItems, activeSelectedIds, selectedCount]);

  const estimatedBudgetSummary = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const item of filteredItems) {
      if (item.estimatedCost !== null && Number.isFinite(item.estimatedCost)) {
        total += item.estimatedCost;
        count += 1;
      }
    }
    return { total, count };
  }, [filteredItems]);

  function toggleRow(id: string) {
    setConfirmingDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setConfirmingDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of filteredItems) next.delete(item.id);
      } else {
        for (const item of filteredItems) next.add(item.id);
      }
      return next;
    });
  }

  function clearSelection() {
    setConfirmingDelete(false);
    setSelectedIds(new Set());
  }

  function handleBulkStatus(status: TicketStatus) {
    const ids = Array.from(activeSelectedIds);
    if (ids.length === 0) return;
    setConfirmingDelete(false);

    startTransition(async () => {
      const res = await bulkUpdateTicketStatus(ids, status);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Updated ${ids.length} ticket${ids.length === 1 ? "" : "s"} to ${statusLabel[status]}`,
      );
      setSelectedIds(new Set());
      router.refresh();
    });
  }

  function handleBulkDelete() {
    const ids = Array.from(activeSelectedIds);
    if (ids.length === 0) return;

    startTransition(async () => {
      const res = await bulkDeleteTickets(ids);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Deleted ${ids.length} ticket${ids.length === 1 ? "" : "s"}`,
      );
      setConfirmingDelete(false);
      setSelectedIds(new Set());
      router.refresh();
    });
  }

  return (
    <>
      {insights && (
        <TriageInsights
          tags={insights.tags}
          analyzedCount={insights.analyzedCount}
          activeTag={activeTag}
          onSelectTag={(tag) => {
            setConfirmingDelete(false);
            setActiveTag(tag);
          }}
        />
      )}

      <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
        {/* Top toolbar */}
        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">All tickets</h2>
            {hasFilter && items.length > 0 && (
              <span className="text-xs text-muted-foreground">
                ({filteredItems.length} of {items.length})
              </span>
            )}
            {estimatedBudgetSummary.count > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">
                · Est. total{" "}
                <span className="font-medium text-foreground">
                  {formatCurrency(estimatedBudgetSummary.total)}
                </span>
              </span>
            )}
          {selectedCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
              {selectedCount} selected
              <button
                type="button"
                onClick={clearSelection}
                disabled={pending}
                aria-label="Clear selection"
                className="rounded-full p-0.5 hover:bg-primary/15"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative min-w-0 flex-1 sm:w-60 sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search address or tenant…"
              aria-label="Search tickets by property address or tenant name"
              className="pl-8 pr-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <Select
            items={URGENCY_FILTER_ITEMS}
            value={urgencyFilter}
            onValueChange={(v) => {
              setConfirmingDelete(false);
              setUrgencyFilter((v as UrgencyFilter) ?? "all");
            }}
          >
            <SelectTrigger
              aria-label="Filter tickets by urgency"
              className="w-36 bg-background text-xs"
            >
              <SelectValue placeholder="All urgencies" />
            </SelectTrigger>
            <SelectContent align="end">
              {URGENCY_FILTER_ITEMS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant={selectedCount > 0 ? "default" : "outline"}
                  size="sm"
                  disabled={selectedCount === 0 || pending}
                  className="gap-1.5"
                />
              }
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Bulk actions
              {selectedCount > 0 ? ` (${selectedCount})` : ""}
              <ChevronDown className="h-3.5 w-3.5 opacity-80" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Update status</DropdownMenuLabel>
                {BULK_STATUS_OPTIONS.map((status) => (
                  <DropdownMenuItem
                    key={status}
                    onClick={() => handleBulkStatus(status)}
                  >
                    {statusLabel[status]}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete selected
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ExportTicketsCsv rows={exportRows} />
        </div>
      </div>

      {/* Status filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/20 px-5 py-2.5">
        <div
          role="tablist"
          aria-label="Filter tickets by status"
          className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-secondary/80 p-1"
        >
          {STATUS_FILTER_ITEMS.map((opt) => {
            const isActive = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setConfirmingDelete(false);
                  setStatusFilter(opt.value);
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                  isActive
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{opt.label}</span>
                <span
                  className={cn(
                    "tabular-nums text-[11px]",
                    isActive
                      ? "font-semibold text-primary"
                      : "text-muted-foreground/80",
                  )}
                >
                  {statusCounts[opt.value]}
                </span>
              </button>
            );
          })}
        </div>

        {hasFilter && (
          <button
            type="button"
            onClick={() => {
              setConfirmingDelete(false);
              setQuery("");
              setStatusFilter("all");
              setUrgencyFilter("all");
              setActiveTag(null);
            }}
            className="whitespace-nowrap text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Inline delete confirmation bar */}
      {confirmingDelete && selectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-destructive/20 bg-destructive/5 px-5 py-3 text-sm">
          <p className="text-destructive">
            Permanently delete{" "}
            <span className="font-semibold">
              {selectedCount} ticket{selectedCount === 1 ? "" : "s"}
            </span>
            ? This cannot be undone.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmingDelete(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleBulkDelete}
              disabled={pending}
              className="gap-1.5"
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Confirm delete
            </Button>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState hasProperties={hasProperties} />
      ) : filteredItems.length === 0 ? (
        <div className="px-5 py-14 text-center">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-muted-foreground">
            <Search className="h-5 w-5" />
          </div>
          <p className="mt-4 text-sm font-medium">No matching tickets</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            No tickets matched your active{" "}
            {[
              statusFilter !== "all"
                ? `status “${STATUS_FILTER_ITEMS.find((i) => i.value === statusFilter)?.label ?? statusFilter}”`
                : null,
              normalizedQuery ? `search “${query.trim()}”` : null,
              urgencyFilter !== "all"
                ? `urgency “${URGENCY_FILTER_ITEMS.find((i) => i.value === urgencyFilter)?.label ?? urgencyFilter}”`
                : null,
              activeTag ? `topic “${activeTag}”` : null,
            ]
              .filter(Boolean)
              .join(", ")}{" "}
            filter.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setQuery("");
              setStatusFilter("all");
              setUrgencyFilter("all");
              setActiveTag(null);
            }}
            className="mt-4"
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-secondary/30 text-xs font-medium text-muted-foreground">
                <th className="w-11 py-2.5 pl-5 pr-2">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    aria-label="Select all visible tickets"
                    className="h-4 w-4 cursor-pointer rounded border-input accent-primary align-middle"
                  />
                </th>
                <th className="py-2.5 pr-4 font-medium">Ticket</th>
                <th className="hidden py-2.5 pr-4 font-medium sm:table-cell">
                  Urgency
                </th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="hidden py-2.5 pr-4 text-right font-medium md:table-cell">
                  Est. cost
                </th>
                <th className="w-10 py-2.5 pr-5" aria-label="Details" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredItems.map((t) => {
                const isSelected = activeSelectedIds.has(t.id);
                return (
                  <tr
                    key={t.id}
                    className={cn(
                      "transition-colors hover:bg-secondary/40",
                      isSelected && "bg-primary/[0.04]",
                    )}
                  >
                    <td className="w-11 py-4 pl-5 pr-2 align-middle">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRow(t.id)}
                        aria-label={`Select ticket ${t.title}`}
                        className="h-4 w-4 cursor-pointer rounded border-input accent-primary align-middle"
                      />
                    </td>
                    <td className="max-w-0 py-4 pr-4 align-middle">
                      <Link
                        href={`/dashboard/tickets/${t.id}`}
                        className="block min-w-0"
                      >
                        <p className="truncate text-sm font-medium text-foreground">
                          {t.title}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                          {t.channel === "whatsapp" && (
                            <MessageCircle className="h-3 w-3 shrink-0 text-primary" />
                          )}
                          <span className="truncate">
                            {t.propertyLabel}
                            {t.tenantName ? ` · ${t.tenantName}` : ""} ·{" "}
                            {timeAgo(t.createdAt)}
                            {t.estimatedCost !== null && (
                              <span className="font-medium text-foreground tabular-nums md:hidden">
                                {" "}
                                · {formatCurrency(t.estimatedCost)}
                              </span>
                            )}
                          </span>
                        </p>
                      </Link>
                    </td>
                    <td className="hidden w-28 whitespace-nowrap py-4 pr-4 align-middle sm:table-cell">
                      <UrgencyBadge urgency={t.urgency} />
                    </td>
                    <td className="whitespace-nowrap py-4 pr-4 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={t.status} />
                        <AutoDispatchApprovalBadge
                          autoDispatched={t.autoDispatched}
                          managerApproved={t.managerApproved}
                        />
                      </div>
                    </td>
                    <td className="hidden whitespace-nowrap py-4 pr-4 text-right align-middle tabular-nums md:table-cell">
                      {t.estimatedCost !== null ? (
                        <span className="font-medium text-foreground">
                          {formatCurrency(t.estimatedCost)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="w-10 py-4 pr-5 text-right align-middle">
                      <Link
                        href={`/dashboard/tickets/${t.id}`}
                        aria-label={`Open ${t.title}`}
                        className="inline-flex text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </div>
    </>
  );
}

function EmptyState({ hasProperties }: { hasProperties: boolean }) {
  return (
    <div className="px-5 py-16 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-muted-foreground">
        <Inbox className="h-6 w-6" />
      </div>
      <p className="mt-4 text-sm font-medium">No tickets yet</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        {hasProperties
          ? "Share a property's tenant report link to receive your first AI-triaged ticket."
          : "Add a property first, then share its tenant report link to start receiving tickets."}
      </p>
      <Link
        href="/dashboard/properties"
        className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        Go to properties
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
