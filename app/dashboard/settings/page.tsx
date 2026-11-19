import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, HardHat } from "lucide-react";
import { getSessionContext, listContractors } from "@/lib/db/queries";
import { AutoDispatchToggle } from "@/components/app/auto-dispatch-toggle";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [{ agency }, contractors] = await Promise.all([
    getSessionContext(),
    listContractors(),
  ]);

  const uniqueTrades = Array.from(new Set(contractors.map((c) => c.trade)));

  return (
    <div className="mx-auto max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure workspace automation and dispatch rules for{" "}
          {agency?.name ?? "your agency"}.
        </p>
      </div>

      <div className="mt-8 space-y-6">
        <AutoDispatchToggle
          initialEnabled={Boolean(agency?.auto_dispatch_enabled)}
        />

        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-secondary text-foreground">
                <HardHat className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">
                  Contractor matching pool
                </h2>
                <p className="text-xs text-muted-foreground">
                  {contractors.length === 0
                    ? "Add at least one contractor so eligible low-risk tickets can be auto-dispatched."
                    : `${contractors.length} contractor${contractors.length === 1 ? "" : "s"} covering ${uniqueTrades.join(", ")}.`}
                </p>
              </div>
            </div>
            <Link
              href="/dashboard/contractors"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              Manage contractors
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
