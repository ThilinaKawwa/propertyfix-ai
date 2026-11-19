import type { Contractor, Urgency } from "@/lib/types";

const LOW_RISK_RE = /^(none(\s+significant)?|low|minor|minimal|cosmetic)\b/i;

/**
 * Returns true only for low-urgency, low-risk / minor issues eligible for
 * automatic contractor dispatch when the agency has Auto-dispatch enabled.
 */
export function isLowRiskMinorIssue(input: {
  urgency: Urgency | null | undefined;
  risk: string | null | undefined;
}): boolean {
  if (input.urgency !== "low") return false;
  const risk = (input.risk ?? "").trim();
  if (!risk) return true;
  return LOW_RISK_RE.test(risk);
}

/**
 * Finds the best-matched contractor for a classified trade.
 * Order: exact trade match -> substring trade match -> Handyperson fallback for minor jobs.
 */
export function findBestContractor(
  contractors: Contractor[],
  trade: string | null | undefined,
  allowHandypersonFallback = false,
): Contractor | null {
  if (contractors.length === 0) return null;
  const tradeLower = (trade ?? "").trim().toLowerCase();

  if (tradeLower) {
    const exact = contractors.find(
      (c) => c.trade.trim().toLowerCase() === tradeLower,
    );
    if (exact) return exact;

    const partial = contractors.find((c) => {
      const ct = c.trade.trim().toLowerCase();
      return ct.includes(tradeLower) || tradeLower.includes(ct);
    });
    if (partial) return partial;
  }

  if (allowHandypersonFallback) {
    const handy = contractors.find((c) =>
      /handyperson|handyman|general/i.test(c.trade),
    );
    if (handy) return handy;
  }

  return null;
}
