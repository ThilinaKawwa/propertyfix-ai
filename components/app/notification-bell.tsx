"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCheck,
  UserCheck,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardAlert } from "@/lib/db/queries";

const listeners = new Set<() => void>();
const EMPTY_JSON = "[]";

function getStorageKey(scopeKey: string) {
  return `pf_read_alerts_${scopeKey}`;
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith("pf_read_alerts_")) callback();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function readSnapshot(scopeKey: string): string {
  if (typeof window === "undefined") return EMPTY_JSON;
  try {
    return localStorage.getItem(getStorageKey(scopeKey)) ?? EMPTY_JSON;
  } catch {
    return EMPTY_JSON;
  }
}

function writeReadIds(scopeKey: string, ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      getStorageKey(scopeKey),
      JSON.stringify(Array.from(ids).slice(-100)),
    );
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
  listeners.forEach((cb) => cb());
}

export function NotificationBell({
  alerts,
  scopeKey,
}: {
  alerts: DashboardAlert[];
  scopeKey: string;
}) {
  const [open, setOpen] = useState(false);

  const getSnapshot = useCallback(() => readSnapshot(scopeKey), [scopeKey]);
  const rawRead = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_JSON);

  const readIds = useMemo(() => {
    try {
      const parsed = JSON.parse(rawRead);
      return new Set<string>(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set<string>();
    }
  }, [rawRead]);

  const unreadCount = useMemo(
    () => alerts.reduce((acc, a) => acc + (readIds.has(a.id) ? 0 : 1), 0),
    [alerts, readIds],
  );

  function markAsRead(id: string) {
    if (readIds.has(id)) return;
    const next = new Set(readIds);
    next.add(id);
    writeReadIds(scopeKey, next);
  }

  function markAllRead() {
    if (unreadCount === 0) return;
    const next = new Set(readIds);
    for (const alert of alerts) next.add(alert.id);
    writeReadIds(scopeKey, next);
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              unreadCount > 0
                ? `Notifications (${unreadCount} unread)`
                : "Notifications"
            }
            className="relative"
          />
        }
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-white"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Alerts</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {unreadCount} unread
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>

        {alerts.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <div className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-secondary text-muted-foreground">
              <Bell className="h-4 w-4" />
            </div>
            <p className="mt-3 text-xs font-medium text-foreground">
              All caught up
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              New maintenance tickets and contractor responses will appear here.
            </p>
          </div>
        ) : (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto">
            {alerts.map((alert) => {
              const isUnread = !readIds.has(alert.id);
              const isContractor = alert.kind === "contractor_response";
              const isUrgent = !isContractor && alert.urgency === "urgent";

              return (
                <li key={alert.id}>
                  <Link
                    href={`/dashboard/tickets/${alert.ticketId}`}
                    onClick={() => {
                      markAsRead(alert.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex items-start gap-3 px-3.5 py-3 transition-colors hover:bg-secondary/60",
                      isUnread && "bg-primary/[0.04]",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                        isContractor
                          ? "bg-primary/10 text-primary"
                          : isUrgent
                            ? "bg-red-100 text-red-700"
                            : "bg-secondary text-foreground",
                      )}
                    >
                      {isContractor ? (
                        <UserCheck className="h-3.5 w-3.5" />
                      ) : isUrgent ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <Wrench className="h-3.5 w-3.5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "truncate text-xs leading-snug",
                            isUnread
                              ? "font-semibold text-foreground"
                              : "font-medium text-foreground/80",
                          )}
                        >
                          {alert.title}
                        </p>
                        {isUnread && (
                          <span
                            aria-label="Unread"
                            className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {alert.subtitle}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {isContractor ? "Contractor response" : "New ticket"} ·{" "}
                        {timeAgo(alert.createdAt)}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <div className="border-t border-border p-1.5">
          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium text-primary transition-colors hover:bg-secondary/60"
          >
            View all tickets
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
