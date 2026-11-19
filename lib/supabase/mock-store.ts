import "server-only";
import { randomUUID } from "crypto";
import { pf_token } from "@/lib/token";
import {
  findBestContractor,
  isLowRiskMinorIssue,
} from "@/lib/auto-dispatch";
import { MOCK_SESSION_COOKIE } from "@/lib/supabase/config";
import type {
  Agency,
  Contractor,
  Landlord,
  Property,
  Ticket,
  TicketInternalNote,
  TicketMessage,
} from "@/lib/types";
import type { ClassificationOutput } from "@/lib/ai/schemas";

interface MockUser {
  id: string;
  email: string;
  password: string;
  user_metadata: {
    full_name?: string;
    agency_name?: string;
  };
}

interface MockProfile {
  id: string;
  agency_id: string;
  full_name: string | null;
  created_at: string;
}

interface MockTicketMessage extends TicketMessage {
  id: string;
  ticket_id: string;
}

interface MockAttachment {
  id: string;
  ticket_id: string;
  storage_path: string;
  mime: string | null;
  created_at: string;
}

interface MockActivity {
  id: string;
  ticket_id: string;
  agency_id: string;
  actor: string;
  action: string;
  meta: unknown;
  created_at: string;
}

interface MockStore {
  users: MockUser[];
  profiles: MockProfile[];
  agencies: Agency[];
  properties: Property[];
  landlords: Landlord[];
  contractors: Contractor[];
  tickets: Ticket[];
  messages: MockTicketMessage[];
  notes: TicketInternalNote[];
  attachments: MockAttachment[];
  activity: MockActivity[];
}

type CookieStoreLike = {
  get: (name: string) => { value: string } | undefined;
  set?: (
    name: string,
    value: string,
    options?: Record<string, unknown>,
  ) => void;
  delete?: (name: string) => void;
};

const globalForMock = globalThis as unknown as {
  __pfMockStore?: MockStore;
};

function createSeedStore(): MockStore {
  const now = Date.now();
  const ago = (mins: number) => new Date(now - mins * 60_000).toISOString();

  const agencyId = "agency-demo-harbour";
  const demoUserId = "user-demo-harbour";
  const landlord1Id = "landlord-demo-1";
  const landlord2Id = "landlord-demo-2";
  const prop1Id = "prop-demo-1";
  const prop2Id = "prop-demo-2";
  const contractor1Id = "contractor-demo-plumber";
  const contractor2Id = "contractor-demo-electrician";
  const contractor3Id = "contractor-demo-heating";
  const ticket1Id = "ticket-demo-1";
  const ticket2Id = "ticket-demo-2";

  return {
    users: [
      {
        id: demoUserId,
        email: "demo@harbourlettings.co.uk",
        password: "password123",
        user_metadata: {
          full_name: "Jordan Smith",
          agency_name: "Harbour Lettings",
        },
      },
    ],
    profiles: [
      {
        id: demoUserId,
        agency_id: agencyId,
        full_name: "Jordan Smith",
        created_at: ago(1440),
      },
    ],
    agencies: [
      {
        id: agencyId,
        name: "Harbour Lettings",
        auto_dispatch_enabled: false,
        created_at: ago(1440),
      },
    ],
    landlords: [
      {
        id: landlord1Id,
        agency_id: agencyId,
        name: "Eleanor Shaw",
        email: "eleanor.shaw@example.co.uk",
        portal_token: "demo-landlord-eleanor",
        created_at: ago(1400),
      },
      {
        id: landlord2Id,
        agency_id: agencyId,
        name: "David Patel",
        email: "david.patel@example.co.uk",
        portal_token: "demo-landlord-david",
        created_at: ago(1200),
      },
    ],
    properties: [
      {
        id: prop1Id,
        agency_id: agencyId,
        address_line: "42 Clifton Road, Bristol BS8 4AB",
        unit_label: "Flat 3B",
        landlord_name: "Eleanor Shaw",
        landlord_email: "eleanor.shaw@example.co.uk",
        landlord_id: landlord1Id,
        tenant_phone: "+44 7700 900123",
        report_token: "demo-flat-3b-clifton",
        created_at: ago(1380),
      },
      {
        id: prop2Id,
        agency_id: agencyId,
        address_line: "18 Parkside Terrace, Bath BA1 2EL",
        unit_label: "Unit 2",
        landlord_name: "David Patel",
        landlord_email: "david.patel@example.co.uk",
        landlord_id: landlord2Id,
        tenant_phone: "+44 7700 900456",
        report_token: "demo-unit-2-parkside",
        created_at: ago(1180),
      },
    ],
    contractors: [
      {
        id: contractor1Id,
        agency_id: agencyId,
        name: "ABC Plumbing Services",
        trade: "Plumber",
        phone: "+44 7700 900771",
        email: "dispatch@abcplumbing.co.uk",
        created_at: ago(1350),
      },
      {
        id: contractor2Id,
        agency_id: agencyId,
        name: "BrightSpark Electrical",
        trade: "Electrician",
        phone: "+44 7700 900772",
        email: "jobs@brightspark.co.uk",
        created_at: ago(1340),
      },
      {
        id: contractor3Id,
        agency_id: agencyId,
        name: "West Country Heating & Gas",
        trade: "Heating / Gas engineer",
        phone: "+44 7700 900773",
        email: "bookings@westcountrygas.co.uk",
        created_at: ago(1330),
      },
      {
        id: "contractor-demo-handyperson",
        agency_id: agencyId,
        name: "Harbour Handyman Co.",
        trade: "Handyperson",
        phone: "+44 7700 900774",
        email: "jobs@harbourhandyman.co.uk",
        created_at: ago(1320),
      },
    ],
    tickets: [
      {
        id: ticket1Id,
        agency_id: agencyId,
        property_id: prop1Id,
        status: "pending_approval",
        urgency: "urgent",
        trade: "Plumber",
        risk: "Water damage",
        access_notes: "Tenant home after 4pm today or any time tomorrow morning",
        summary:
          "Active leak from the U-bend beneath the kitchen sink, filling a bowl every 20 minutes. Tenant has isolated the cold supply valve where possible.",
        title: "Active leak under kitchen sink",
        tenant_name: "Hannah Clarke",
        tenant_contact: "+44 7700 900123",
        suggested_contractor_id: contractor1Id,
        assigned_contractor_id: null,
        dispatch_message:
          "URGENT: Active leak under kitchen sink at Flat 3B, 42 Clifton Road. Steady drip from U-bend; water damage risk. Access: after 4pm today or tomorrow morning. Please confirm attendance.",
        landlord_summary: null,
        status_token: "demo-status-sink-leak",
        dispatch_token: null,
        auto_dispatched: false,
        manager_approved: false,
        estimated_cost: 185,
        channel: "whatsapp",
        created_at: ago(42),
        updated_at: ago(38),
      },
      {
        id: ticket2Id,
        agency_id: agencyId,
        property_id: prop2Id,
        status: "resolved",
        urgency: "medium",
        trade: "Heating / Gas engineer",
        risk: "No heating",
        access_notes: "Keys held at agency office; tenant consented to entry",
        summary:
          "Boiler pressure dropped to 0.2 bar with F22 fault code. Engineer re-pressurised system, bled radiators, and checked expansion vessel.",
        title: "Boiler showing low pressure fault",
        tenant_name: "Liam O'Connor",
        tenant_contact: "+44 7700 900456",
        suggested_contractor_id: contractor3Id,
        assigned_contractor_id: contractor3Id,
        dispatch_message:
          "Boiler showing F22 low pressure fault at Unit 2, 18 Parkside Terrace. Keys available from Harbour Lettings office. Please confirm attendance.",
        landlord_summary:
          "The tenant at Unit 2, 18 Parkside Terrace reported a boiler low-pressure fault. West Country Heating & Gas attended, restored system pressure, bled the radiators, and confirmed the heating is now working normally.",
        status_token: "demo-status-boiler-fault",
        dispatch_token: "demo-dispatch-boiler-fault",
        auto_dispatched: false,
        manager_approved: true,
        estimated_cost: 140,
        channel: "web",
        created_at: ago(540),
        updated_at: ago(180),
      },
    ],
    messages: [
      {
        id: "msg-demo-1",
        ticket_id: ticket1Id,
        role: "tenant",
        content: "Hi, water is leaking steadily from under the kitchen sink.",
        created_at: ago(42),
      },
      {
        id: "msg-demo-2",
        ticket_id: ticket1Id,
        role: "ai",
        content:
          "I'm sorry to hear that. Is the leak still active right now, and can you safely place a bowl under it? A quick photo and your best access times would also really help.",
        created_at: ago(41),
      },
      {
        id: "msg-demo-3",
        ticket_id: ticket1Id,
        role: "tenant",
        content:
          "Yes it's dripping from the U-bend pipe. I've put a bowl down. I'm home after 4pm today or tomorrow morning.",
        created_at: ago(40),
      },
      {
        id: "msg-demo-4",
        ticket_id: ticket1Id,
        role: "ai",
        content:
          "Thank you — I've logged this as urgent for your property manager so they can arrange a plumber and keep you updated.",
        created_at: ago(39),
      },
      {
        id: "msg-demo-5",
        ticket_id: ticket2Id,
        role: "tenant",
        content: "The boiler is showing error F22 and the radiators are cold.",
        created_at: ago(540),
      },
      {
        id: "msg-demo-6",
        ticket_id: ticket2Id,
        role: "ai",
        content:
          "Thanks for letting us know. Is hot water still working, and when can an engineer access the property?",
        created_at: ago(538),
      },
      {
        id: "msg-demo-7",
        ticket_id: ticket2Id,
        role: "tenant",
        content: "No hot water either. The agency can use the spare keys tomorrow.",
        created_at: ago(535),
      },
    ],
    attachments: [],
    activity: [
      {
        id: "act-demo-1",
        ticket_id: ticket1Id,
        agency_id: agencyId,
        actor: "tenant",
        action: "reported_via_whatsapp",
        meta: null,
        created_at: ago(42),
      },
      {
        id: "act-demo-2",
        ticket_id: ticket1Id,
        agency_id: agencyId,
        actor: "ai",
        action: "triaged_ticket",
        meta: { urgency: "urgent", trade: "Plumber" },
        created_at: ago(38),
      },
      {
        id: "act-demo-3",
        ticket_id: ticket2Id,
        agency_id: agencyId,
        actor: "tenant",
        action: "reported_via_web",
        meta: null,
        created_at: ago(540),
      },
      {
        id: "act-demo-4",
        ticket_id: ticket2Id,
        agency_id: agencyId,
        actor: "manager",
        action: "approved_dispatch",
        meta: { contractor_id: contractor3Id },
        created_at: ago(480),
      },
      {
        id: "act-demo-5",
        ticket_id: ticket2Id,
        agency_id: agencyId,
        actor: "contractor",
        action: "confirmed_attendance",
        meta: null,
        created_at: ago(420),
      },
      {
        id: "act-demo-6",
        ticket_id: ticket2Id,
        agency_id: agencyId,
        actor: "manager",
        action: "resolved",
        meta: null,
        created_at: ago(180),
      },
    ],
    notes: [
      {
        id: "note-demo-1",
        ticket_id: ticket1Id,
        agency_id: agencyId,
        author_name: "Jordan Smith",
        content:
          "Spoke with landlord Eleanor — she pre-approved up to £250 for the emergency U-bend replacement. Keep invoice separate from next week's gas safety check.",
        created_at: ago(28),
      },
    ],
  };
}

export function getMockStore(): MockStore {
  if (!globalForMock.__pfMockStore) {
    globalForMock.__pfMockStore = createSeedStore();
  }
  if (!globalForMock.__pfMockStore.notes) {
    globalForMock.__pfMockStore.notes = [];
  }
  return globalForMock.__pfMockStore;
}

function normalizePhone(phone: string): string {
  return phone.replace(/[^0-9+]/g, "").replace(/^00/, "+");
}

function getTableRows(store: MockStore, table: string): Record<string, unknown>[] {
  switch (table) {
    case "pf_profiles":
      return store.profiles as unknown as Record<string, unknown>[];
    case "pf_agencies":
      return store.agencies as unknown as Record<string, unknown>[];
    case "pf_properties":
      return store.properties as unknown as Record<string, unknown>[];
    case "pf_landlords":
      return store.landlords as unknown as Record<string, unknown>[];
    case "pf_contractors":
      return store.contractors as unknown as Record<string, unknown>[];
    case "pf_tickets":
      return store.tickets as unknown as Record<string, unknown>[];
    case "pf_ticket_messages":
      return store.messages as unknown as Record<string, unknown>[];
    case "pf_ticket_notes":
      return store.notes as unknown as Record<string, unknown>[];
    case "pf_attachments":
      return store.attachments as unknown as Record<string, unknown>[];
    case "pf_activity_log":
      return store.activity as unknown as Record<string, unknown>[];
    default:
      return [];
  }
}

const AGENCY_SCOPED_TABLES = new Set([
  "pf_properties",
  "pf_landlords",
  "pf_contractors",
  "pf_tickets",
  "pf_ticket_notes",
  "pf_activity_log",
]);

function createQueryBuilder(
  store: MockStore,
  table: string,
  activeAgencyId: string | null,
) {
  let operation: "select" | "insert" | "update" | "delete" = "select";
  let payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
  const filters: Array<
    | { type: "eq"; col: string; val: unknown }
    | { type: "in"; col: string; vals: unknown[] }
  > = [];
  let orderBy: { col: string; ascending: boolean } | null = null;
  let singleMode: "maybeSingle" | "single" | null = null;

  const matchesRow = (row: Record<string, unknown>) => {
    if (
      AGENCY_SCOPED_TABLES.has(table) &&
      activeAgencyId &&
      row.agency_id !== activeAgencyId
    ) {
      return false;
    }
    return filters.every((f) =>
      f.type === "eq" ? row[f.col] === f.val : f.vals.includes(row[f.col]),
    );
  };

  const execute = async (): Promise<{ data: unknown; error: { message: string } | null }> => {
    const rows = getTableRows(store, table);

    if (operation === "insert" && payload) {
      const now = new Date().toISOString();
      const items = Array.isArray(payload) ? payload : [payload];
      const inserted: Record<string, unknown>[] = [];
      for (const item of items) {
        const record: Record<string, unknown> = {
          id: randomUUID(),
          created_at: now,
          ...item,
        };
        if (table === "pf_properties" && !record.report_token) {
          record.report_token = pf_token();
        }
        if (table === "pf_landlords" && !record.portal_token) {
          record.portal_token = pf_token();
        }
        if (table === "pf_tickets") {
          if (!record.status_token) record.status_token = pf_token();
          if (!record.updated_at) record.updated_at = now;
        }
        rows.push(record);
        inserted.push(record);
      }
      return { data: Array.isArray(payload) ? inserted : inserted[0], error: null };
    }

    if (operation === "update" && payload && !Array.isArray(payload)) {
      const updated: Record<string, unknown>[] = [];
      for (const row of rows) {
        if (matchesRow(row)) {
          Object.assign(row, payload);
          updated.push(row);
        }
      }
      return { data: updated.length <= 1 ? (updated[0] ?? null) : updated, error: null };
    }

    if (operation === "delete") {
      const removedIds = new Set<string>();
      for (let i = rows.length - 1; i >= 0; i--) {
        if (matchesRow(rows[i])) {
          const id = rows[i].id;
          if (typeof id === "string") removedIds.add(id);
          rows.splice(i, 1);
        }
      }
      if (table === "pf_tickets" && removedIds.size > 0) {
        store.messages = store.messages.filter((m) => !removedIds.has(m.ticket_id));
        store.notes = store.notes.filter((n) => !removedIds.has(n.ticket_id));
        store.attachments = store.attachments.filter((a) => !removedIds.has(a.ticket_id));
        store.activity = store.activity.filter((a) => !removedIds.has(a.ticket_id));
      }
      return { data: null, error: null };
    }

    let result = rows.filter(matchesRow);

    if (orderBy) {
      const { col, ascending } = orderBy;
      result = [...result].sort((a, b) => {
        const av = String(a[col] ?? "");
        const bv = String(b[col] ?? "");
        return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }

    if (singleMode === "maybeSingle" || singleMode === "single") {
      return { data: result[0] ?? null, error: null };
    }
    return { data: result, error: null };
  };

  const builder = {
    select() {
      operation = "select";
      return builder;
    },
    insert(data: Record<string, unknown> | Record<string, unknown>[]) {
      operation = "insert";
      payload = data;
      return builder;
    },
    update(data: Record<string, unknown>) {
      operation = "update";
      payload = data;
      return builder;
    },
    delete() {
      operation = "delete";
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push({ type: "eq", col, val });
      return builder;
    },
    in(col: string, vals: unknown[]) {
      filters.push({ type: "in", col, vals });
      return builder;
    },
    order(col: string, opts?: { ascending?: boolean }) {
      orderBy = { col, ascending: opts?.ascending ?? true };
      return builder;
    },
    maybeSingle() {
      singleMode = "maybeSingle";
      return execute();
    },
    single() {
      singleMode = "single";
      return execute();
    },
    then<TResult1 = { data: unknown; error: { message: string } | null }, TResult2 = never>(
      onfulfilled?: ((value: { data: unknown; error: { message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) {
      return execute().then(onfulfilled, onrejected);
    },
  };

  return builder;
}

function handleRpc(
  store: MockStore,
  userId: string | null,
  fn: string,
  params: Record<string, unknown> = {},
): { data: unknown; error: { message: string } | null } {
  const now = new Date().toISOString();

  switch (fn) {
    case "pf_bootstrap_agency": {
      if (!userId) return { data: null, error: { message: "Unauthorized" } };
      const existing = store.profiles.find((p) => p.id === userId);
      if (existing) return { data: existing.agency_id, error: null };

      const agencyId = randomUUID();
      const agencyName = String(params.p_agency_name ?? "My Agency");
      const fullName = String(params.p_full_name ?? "");
      store.agencies.push({
        id: agencyId,
        name: agencyName,
        auto_dispatch_enabled: false,
        created_at: now,
      });
      store.profiles.push({
        id: userId,
        agency_id: agencyId,
        full_name: fullName || null,
        created_at: now,
      });
      return { data: agencyId, error: null };
    }

    case "pf_upsert_landlord": {
      if (!userId) return { data: null, error: { message: "Unauthorized" } };
      const profile = store.profiles.find((p) => p.id === userId);
      if (!profile) return { data: null, error: { message: "No agency" } };

      const email = String(params.p_email ?? "").trim().toLowerCase();
      const name = params.p_name ? String(params.p_name).trim() : null;
      const existing = store.landlords.find(
        (l) => l.agency_id === profile.agency_id && l.email.toLowerCase() === email,
      );
      if (existing) {
        if (name && !existing.name) existing.name = name;
        return { data: existing.id, error: null };
      }
      const id = randomUUID();
      store.landlords.push({
        id,
        agency_id: profile.agency_id,
        name,
        email,
        portal_token: pf_token(),
        created_at: now,
      });
      return { data: id, error: null };
    }

    case "pf_start_report": {
      const token = String(params.p_property_token ?? "");
      const property = store.properties.find((p) => p.report_token === token);
      if (!property) return { data: null, error: { message: "Invalid property link" } };

      const statusToken = pf_token();
      const ticketId = randomUUID();
      store.tickets.push({
        id: ticketId,
        agency_id: property.agency_id,
        property_id: property.id,
        status: "intake",
        urgency: null,
        trade: null,
        risk: null,
        access_notes: null,
        summary: null,
        title: null,
        tenant_name: null,
        tenant_contact: property.tenant_phone,
        suggested_contractor_id: null,
        assigned_contractor_id: null,
        dispatch_message: null,
        landlord_summary: null,
        status_token: statusToken,
        dispatch_token: null,
        estimated_cost: null,
        channel: "web",
        created_at: now,
        updated_at: now,
      });
      store.activity.push({
        id: randomUUID(),
        ticket_id: ticketId,
        agency_id: property.agency_id,
        actor: "tenant",
        action: "started_report",
        meta: null,
        created_at: now,
      });
      return {
        data: {
          status_token: statusToken,
          property: {
            address_line: property.address_line,
            unit_label: property.unit_label,
          },
        },
        error: null,
      };
    }

    case "pf_add_message": {
      const token = String(params.p_status_token ?? "");
      const ticket = store.tickets.find((t) => t.status_token === token);
      if (!ticket) return { data: null, error: { message: "Ticket not found" } };

      store.messages.push({
        id: randomUUID(),
        ticket_id: ticket.id,
        role: params.p_role as TicketMessage["role"],
        content: String(params.p_content ?? ""),
        created_at: now,
      });
      ticket.updated_at = now;
      return { data: { ok: true }, error: null };
    }

    case "pf_get_messages": {
      const token = String(params.p_status_token ?? "");
      const ticket = store.tickets.find((t) => t.status_token === token);
      if (!ticket) return { data: null, error: { message: "Ticket not found" } };

      const msgs = store.messages
        .filter((m) => m.ticket_id === ticket.id)
        .map(({ role, content, created_at }) => ({ role, content, created_at }));
      return { data: msgs, error: null };
    }

    case "pf_add_attachment": {
      const token = String(params.p_status_token ?? "");
      const ticket = store.tickets.find((t) => t.status_token === token);
      if (!ticket) return { data: null, error: { message: "Ticket not found" } };

      store.attachments.push({
        id: randomUUID(),
        ticket_id: ticket.id,
        storage_path: String(params.p_path ?? ""),
        mime: params.p_mime ? String(params.p_mime) : null,
        created_at: now,
      });
      return { data: { ok: true }, error: null };
    }

    case "pf_finalize_ticket": {
      const token = String(params.p_status_token ?? "");
      const ticket = store.tickets.find((t) => t.status_token === token);
      if (!ticket) return { data: null, error: { message: "Ticket not found" } };

      const payload = (params.p_payload ?? {}) as Partial<ClassificationOutput>;
      const agency = store.agencies.find((a) => a.id === ticket.agency_id);
      const agencyContractors = store.contractors.filter(
        (c) => c.agency_id === ticket.agency_id,
      );

      const urgency = payload.urgency ?? "medium";
      const risk = payload.risk ?? "None significant";
      const trade = payload.trade ?? "Handyperson";
      const eligibleForAutoDispatch = isLowRiskMinorIssue({ urgency, risk });
      const matchedContractor = findBestContractor(
        agencyContractors,
        trade,
        eligibleForAutoDispatch,
      );
      const shouldAutoDispatch = Boolean(
        agency?.auto_dispatch_enabled &&
          eligibleForAutoDispatch &&
          matchedContractor,
      );

      ticket.title = payload.title ?? ticket.title ?? "Maintenance report";
      ticket.urgency = urgency;
      ticket.trade = trade;
      ticket.risk = risk;
      ticket.access_notes = payload.access_notes ?? "Tenant to confirm";
      ticket.summary = payload.summary ?? null;
      ticket.dispatch_message = payload.dispatch_message ?? null;
      if (payload.tenant_name) ticket.tenant_name = payload.tenant_name;
      if (payload.tenant_contact) ticket.tenant_contact = payload.tenant_contact;
      ticket.suggested_contractor_id = matchedContractor?.id ?? null;
      ticket.updated_at = now;

      store.activity.push({
        id: randomUUID(),
        ticket_id: ticket.id,
        agency_id: ticket.agency_id,
        actor: "ai",
        action: "triaged_ticket",
        meta: { urgency: ticket.urgency, trade: ticket.trade },
        created_at: now,
      });

      if (shouldAutoDispatch && matchedContractor) {
        ticket.status = "dispatched";
        ticket.assigned_contractor_id = matchedContractor.id;
        ticket.dispatch_token = pf_token();
        ticket.auto_dispatched = true;
        ticket.manager_approved = false;

        store.activity.push({
          id: randomUUID(),
          ticket_id: ticket.id,
          agency_id: ticket.agency_id,
          actor: "ai",
          action: "auto_dispatched",
          meta: {
            contractor_id: matchedContractor.id,
            contractor_name: matchedContractor.name,
            awaiting_manager_approval: true,
          },
          created_at: now,
        });
      } else {
        ticket.status = "pending_approval";
        ticket.auto_dispatched = false;
        ticket.manager_approved = false;
      }

      return {
        data: {
          ok: true,
          ticket_id: ticket.id,
          auto_dispatched: shouldAutoDispatch,
        },
        error: null,
      };
    }

    case "pf_get_ticket_notification_context": {
      const token = String(params.p_status_token ?? "");
      const ticket = store.tickets.find((t) => t.status_token === token);
      if (!ticket) return { data: null, error: { message: "Ticket not found" } };

      const agency = store.agencies.find((a) => a.id === ticket.agency_id);
      const property = store.properties.find((p) => p.id === ticket.property_id);
      const profileIds = new Set(
        store.profiles
          .filter((p) => p.agency_id === ticket.agency_id)
          .map((p) => p.id),
      );
      const managerEmails = store.users
        .filter((u) => profileIds.has(u.id))
        .map((u) => u.email);

      const propertyLabel = property
        ? `${property.unit_label ? `${property.unit_label} · ` : ""}${property.address_line}`
        : "Managed property";

      return {
        data: {
          ticket_id: ticket.id,
          agency_id: ticket.agency_id,
          agency_name: agency?.name ?? "PropertyFix AI",
          property_label: propertyLabel,
          manager_emails: managerEmails,
          tenant_contact: ticket.tenant_contact ?? property?.tenant_phone ?? null,
        },
        error: null,
      };
    }

    case "pf_log_notification": {
      const token = String(params.p_status_token ?? "");
      const ticket = store.tickets.find((t) => t.status_token === token);
      if (!ticket) return { data: null, error: { message: "Ticket not found" } };

      store.activity.push({
        id: randomUUID(),
        ticket_id: ticket.id,
        agency_id: ticket.agency_id,
        actor: "system",
        action: String(params.p_action ?? "manager_email_notified"),
        meta: params.p_meta ?? null,
        created_at: now,
      });
      return { data: { ok: true }, error: null };
    }

    case "pf_whatsapp_get_or_start": {
      const phone = normalizePhone(String(params.p_phone ?? ""));
      const property = store.properties.find(
        (p) => p.tenant_phone && normalizePhone(p.tenant_phone) === phone,
      );
      if (!property) {
        return { data: { matched: false }, error: null };
      }

      const existing = store.tickets.find(
        (t) =>
          t.property_id === property.id &&
          t.channel === "whatsapp" &&
          t.status === "intake",
      );
      if (existing) {
        return {
          data: { matched: true, status_token: existing.status_token },
          error: null,
        };
      }

      const statusToken = pf_token();
      const ticketId = randomUUID();
      store.tickets.push({
        id: ticketId,
        agency_id: property.agency_id,
        property_id: property.id,
        status: "intake",
        urgency: null,
        trade: null,
        risk: null,
        access_notes: null,
        summary: null,
        title: null,
        tenant_name: null,
        tenant_contact: property.tenant_phone,
        suggested_contractor_id: null,
        assigned_contractor_id: null,
        dispatch_message: null,
        landlord_summary: null,
        status_token: statusToken,
        dispatch_token: null,
        estimated_cost: null,
        channel: "whatsapp",
        created_at: now,
        updated_at: now,
      });
      store.activity.push({
        id: randomUUID(),
        ticket_id: ticketId,
        agency_id: property.agency_id,
        actor: "tenant",
        action: "reported_via_whatsapp",
        meta: null,
        created_at: now,
      });
      return {
        data: { matched: true, status_token: statusToken },
        error: null,
      };
    }

    case "pf_get_status": {
      const token = String(params.p_status_token ?? "");
      const ticket = store.tickets.find((t) => t.status_token === token);
      if (!ticket) return { data: null, error: { message: "Not found" } };

      const timeline = store.activity
        .filter((a) => a.ticket_id === ticket.id)
        .map(({ actor, action, created_at }) => ({ actor, action, created_at }));

      return {
        data: {
          status: ticket.status,
          urgency: ticket.urgency,
          trade: ticket.trade,
          title: ticket.title,
          summary: ticket.summary,
          created_at: ticket.created_at,
          timeline,
        },
        error: null,
      };
    }

    case "pf_get_dispatch": {
      const token = String(params.p_dispatch_token ?? "");
      const ticket = store.tickets.find((t) => t.dispatch_token === token);
      if (!ticket) return { data: null, error: { message: "Not found" } };

      const property = store.properties.find((p) => p.id === ticket.property_id);
      const attachments = store.attachments
        .filter((a) => a.ticket_id === ticket.id)
        .map((a) => ({ path: a.storage_path, mime: a.mime }));

      return {
        data: {
          status: ticket.status,
          title: ticket.title,
          urgency: ticket.urgency,
          trade: ticket.trade,
          risk: ticket.risk,
          summary: ticket.summary,
          access_notes: ticket.access_notes,
          dispatch_message: ticket.dispatch_message,
          tenant_name: ticket.tenant_name,
          tenant_contact: ticket.tenant_contact,
          address: {
            address_line: property?.address_line ?? "Property address",
            unit_label: property?.unit_label ?? null,
          },
          attachments,
        },
        error: null,
      };
    }

    case "pf_confirm_attendance": {
      const token = String(params.p_dispatch_token ?? "");
      const ticket = store.tickets.find((t) => t.dispatch_token === token);
      if (!ticket) return { data: null, error: { message: "Invalid link" } };

      if (ticket.status !== "resolved") {
        ticket.status = "confirmed";
        ticket.updated_at = now;
        store.activity.push({
          id: randomUUID(),
          ticket_id: ticket.id,
          agency_id: ticket.agency_id,
          actor: "contractor",
          action: "confirmed_attendance",
          meta: null,
          created_at: now,
        });
      }
      return { data: { ok: true, status: ticket.status }, error: null };
    }

    case "pf_get_landlord_portal": {
      const token = String(params.p_token ?? "");
      const landlord = store.landlords.find((l) => l.portal_token === token);
      if (!landlord) return { data: null, error: { message: "Not found" } };

      const props = store.properties
        .filter((p) => p.landlord_id === landlord.id)
        .map((p) => ({
          address_line: p.address_line,
          unit_label: p.unit_label,
          tickets: store.tickets
            .filter((t) => t.property_id === p.id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((t) => ({
              title: t.title,
              status: t.status,
              urgency: t.urgency,
              trade: t.trade,
              summary: t.summary,
              landlord_summary: t.landlord_summary,
              created_at: t.created_at,
            })),
        }));

      return {
        data: {
          name: landlord.name,
          email: landlord.email,
          properties: props,
        },
        error: null,
      };
    }

    default:
      return { data: null, error: { message: `Unknown RPC: ${fn}` } };
  }
}

function getActiveUser(store: MockStore, cookieStore?: CookieStoreLike): MockUser | null {
  const uid = cookieStore?.get(MOCK_SESSION_COOKIE)?.value;
  if (!uid) return null;
  const found = store.users.find((u) => u.id === uid);
  // If container restarted while browser still holds an older mock cookie, fall back to demo user.
  return found ?? store.users[0] ?? null;
}

export function createMockServerClient(cookieStore?: CookieStoreLike) {
  const store = getMockStore();

  const setSessionCookie = (uid: string) => {
    try {
      cookieStore?.set?.(MOCK_SESSION_COOKIE, uid, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    } catch {
      // Called from a Server Component — safe to ignore.
    }
  };

  const clearSessionCookie = () => {
    try {
      cookieStore?.delete?.(MOCK_SESSION_COOKIE);
    } catch {
      try {
        cookieStore?.set?.(MOCK_SESSION_COOKIE, "", { path: "/", maxAge: 0 });
      } catch {
        // Safe to ignore in Server Components.
      }
    }
  };

  const currentUser = () => getActiveUser(store, cookieStore);
  const currentAgencyId = () => {
    const user = currentUser();
    if (!user) return null;
    return store.profiles.find((p) => p.id === user.id)?.agency_id ?? null;
  };

  return {
    auth: {
      async getUser() {
        const user = currentUser();
        return { data: { user }, error: null };
      },
      async signUp({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: { full_name?: string; agency_name?: string } };
      }) {
        const normalized = email.trim().toLowerCase();
        const existing = store.users.find(
          (u) => u.email.toLowerCase() === normalized,
        );
        if (existing) {
          return {
            data: { user: null, session: null },
            error: { message: "An account with this email already exists. Try signing in." },
          };
        }
        const user: MockUser = {
          id: randomUUID(),
          email: normalized,
          password,
          user_metadata: {
            full_name: options?.data?.full_name ?? "",
            agency_name: options?.data?.agency_name ?? "My Agency",
          },
        };
        store.users.push(user);
        setSessionCookie(user.id);
        return {
          data: { user, session: { access_token: `mock-${user.id}` } },
          error: null,
        };
      },
      async signInWithPassword({
        email,
        password,
      }: {
        email: string;
        password: string;
      }) {
        const normalized = email.trim().toLowerCase();
        const existing = store.users.find(
          (u) => u.email.toLowerCase() === normalized,
        );
        if (existing) {
          if (existing.password !== password) {
            return {
              data: { user: null, session: null },
              error: { message: "Invalid email or password." },
            };
          }
          setSessionCookie(existing.id);
          return {
            data: { user: existing, session: { access_token: `mock-${existing.id}` } },
            error: null,
          };
        }
        // In local preview mode without Supabase, allow signing into the seeded demo workspace.
        const demoUser = store.users[0];
        if (demoUser) {
          setSessionCookie(demoUser.id);
          return {
            data: { user: demoUser, session: { access_token: `mock-${demoUser.id}` } },
            error: null,
          };
        }
        return {
          data: { user: null, session: null },
          error: { message: "Invalid login credentials." },
        };
      },
      async signOut() {
        clearSessionCookie();
        return { error: null };
      },
      async exchangeCodeForSession() {
        const demoUser = store.users[0];
        if (demoUser) setSessionCookie(demoUser.id);
        return { data: { session: null }, error: null };
      },
    },
    from(table: string) {
      return createQueryBuilder(store, table, currentAgencyId());
    },
    async rpc(fn: string, params?: Record<string, unknown>) {
      return handleRpc(store, currentUser()?.id ?? null, fn, params);
    },
  };
}

export function createMockAnonClient() {
  const store = getMockStore();
  return {
    from(table: string) {
      return createQueryBuilder(store, table, null);
    },
    async rpc(fn: string, params?: Record<string, unknown>) {
      return handleRpc(store, null, fn, params);
    },
  };
}
