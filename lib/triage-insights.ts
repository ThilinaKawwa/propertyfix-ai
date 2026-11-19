import type { Ticket } from "@/lib/types";

export interface IssueTagInsight {
  tag: string;
  count: number;
  urgentCount: number;
  weight: 1 | 2 | 3 | 4;
  ticketIds: string[];
}

interface IssueRule {
  tag: string;
  pattern: RegExp;
}

const ISSUE_RULES: IssueRule[] = [
  {
    tag: "leaks",
    pattern: /\b(leak\w*|drip\w*|flood\w*|water\s*damage|burst\s*pipe|overflow\w*)\b/i,
  },
  {
    tag: "plumbing",
    pattern: /\b(plumb\w*|sink|tap|faucet|u-?bend|pipe\w*|toilet|drain\w*|cistern|valve|shower)\b/i,
  },
  {
    tag: "heating",
    pattern: /\b(heat\w*|boiler|radiator\w*|gas|hot\s*water|thermostat|pressure|f22|cold\s*radiator\w*)\b/i,
  },
  {
    tag: "electrical",
    pattern: /\b(electric\w*|socket\w*|wiring|spark\w*|power\s*cut|fuse|trip\w*|circuit|light\w*)\b/i,
  },
  {
    tag: "damp & mould",
    pattern: /\b(damp\w*|mould\w*|mold\w*|condensation|water\s*ingress|ceiling\s*stain)\b/i,
  },
  {
    tag: "locks & security",
    pattern: /\b(lock\w*|key\w*|security|break[\s-]*in|latch|deadbolt)\b/i,
  },
  {
    tag: "roofing",
    pattern: /\b(roof\w*|gutter\w*|flashing|chimney)\b/i,
  },
  {
    tag: "windows & glass",
    pattern: /\b(window\w*|glass|glaz\w*|pane|draught\w*|draft\w*)\b/i,
  },
  {
    tag: "appliances",
    pattern: /\b(oven|fridge|freezer|washing\s*machine|dishwasher|dryer|hob|extractor|appliance\w*)\b/i,
  },
  {
    tag: "carpentry & doors",
    pattern: /\b(door\w*|cupboard\w*|hinge\w*|shelf|shelves|floorboard\w*|wood\w*|carpent\w*)\b/i,
  },
  {
    tag: "pest control",
    pattern: /\b(pest\w*|mice|mouse|rat\w*|cockroach\w*|wasp\w*|ant\w*|infest\w*)\b/i,
  },
];

/**
 * Extracts normalized issue tags from a single ticket's triaged fields.
 */
export function extractTicketIssueTags(ticket: Ticket): string[] {
  const haystack = [ticket.title, ticket.summary, ticket.trade, ticket.risk]
    .filter(Boolean)
    .join(" ");

  const matched = new Set<string>();
  for (const rule of ISSUE_RULES) {
    if (rule.pattern.test(haystack)) {
      matched.add(rule.tag);
    }
  }

  if (matched.size === 0 && ticket.trade) {
    const normalizedTrade = ticket.trade.trim().toLowerCase();
    if (/handyperson|handyman|general/i.test(normalizedTrade)) {
      matched.add("general maintenance");
    } else if (normalizedTrade) {
      matched.add(normalizedTrade);
    }
  }

  return Array.from(matched);
}

/**
 * Aggregates issue tag frequencies across the most recent tickets (default 50)
 * and assigns a 1–4 visual weight tier for rendering a tag cloud.
 */
export function buildTriageInsights(
  tickets: Ticket[],
  limit = 50,
): {
  tags: IssueTagInsight[];
  analyzedCount: number;
} {
  const recent = tickets.slice(0, limit);
  const buckets = new Map<
    string,
    { count: number; urgentCount: number; ticketIds: string[] }
  >();

  for (const ticket of recent) {
    const tags = extractTicketIssueTags(ticket);
    for (const tag of tags) {
      const existing = buckets.get(tag) ?? {
        count: 0,
        urgentCount: 0,
        ticketIds: [],
      };
      existing.count += 1;
      if (ticket.urgency === "urgent") existing.urgentCount += 1;
      existing.ticketIds.push(ticket.id);
      buckets.set(tag, existing);
    }
  }

  const sorted = Array.from(buckets.entries())
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      if (b[1].urgentCount !== a[1].urgentCount) {
        return b[1].urgentCount - a[1].urgentCount;
      }
      return a[0].localeCompare(b[0]);
    })
    .slice(0, 14);

  const counts = sorted.map(([, v]) => v.count);
  const max = Math.max(...counts, 1);
  const min = Math.min(...counts, max);

  const tags: IssueTagInsight[] = sorted.map(([tag, data]) => {
    let weight: 1 | 2 | 3 | 4 = 2;
    if (max === min) {
      weight = data.urgentCount > 0 ? 3 : 2;
    } else {
      const ratio = (data.count - min) / (max - min);
      if (ratio >= 0.75) weight = 4;
      else if (ratio >= 0.45) weight = 3;
      else if (ratio >= 0.2) weight = 2;
      else weight = 1;
    }

    return {
      tag,
      count: data.count,
      urgentCount: data.urgentCount,
      weight,
      ticketIds: data.ticketIds,
    };
  });

  return { tags, analyzedCount: recent.length };
}
