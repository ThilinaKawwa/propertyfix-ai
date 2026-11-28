"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getTicketDetail } from "@/lib/db/queries";
import { generateLandlordSummary } from "@/lib/ai/triage";
import { pf_token } from "@/lib/token";
import type { TicketInternalNote, TicketMessage } from "@/lib/types";

export interface ActionState {
  error?: string;
  ok?: boolean;
}

/** Create the agency + profile on first authenticated use (from signup metadata). */
export async function ensureAgency() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: profile } = await supabase
    .from("pf_profiles")
    .select("agency_id")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.agency_id) return;

  const agencyName = (user.user_metadata?.agency_name as string) ?? "My Agency";
  const fullName = (user.user_metadata?.full_name as string) ?? "";
  await supabase.rpc("pf_bootstrap_agency", {
    p_agency_name: agencyName,
    p_full_name: fullName,
  });
}

async function agencyId(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("pf_profiles")
    .select("agency_id")
    .eq("id", user.id)
    .maybeSingle();
  return data?.agency_id ?? null;
}

export async function addProperty(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const landlordName = String(formData.get("landlord_name") ?? "").trim() || null;
  const landlordEmail = String(formData.get("landlord_email") ?? "").trim() || null;

  // Link (or create) the landlord so they get a portal.
  let landlordId: string | null = null;
  if (landlordEmail) {
    const { data } = await supabase.rpc("pf_upsert_landlord", {
      p_name: landlordName,
      p_email: landlordEmail,
    });
    landlordId = (data as string) ?? null;
  }

  const { error } = await supabase.from("pf_properties").insert({
    agency_id: aid,
    address_line: String(formData.get("address_line") ?? "").trim(),
    unit_label: String(formData.get("unit_label") ?? "").trim() || null,
    landlord_name: landlordName,
    landlord_email: landlordEmail,
    landlord_id: landlordId,
    tenant_phone: String(formData.get("tenant_phone") ?? "").trim() || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/dashboard/properties");
  revalidatePath("/dashboard/landlords");
  return { ok: true };
}

export async function addContractor(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const { error } = await supabase.from("pf_contractors").insert({
    agency_id: aid,
    name: String(formData.get("name") ?? "").trim(),
    trade: String(formData.get("trade") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/dashboard/contractors");
  return { ok: true };
}

export async function approveDispatch(ticketId: string, contractorId: string) {
  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const dispatchToken = pf_token();
  const { error } = await supabase
    .from("pf_tickets")
    .update({
      status: "dispatched",
      assigned_contractor_id: contractorId || null,
      dispatch_token: dispatchToken,
      manager_approved: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticketId);
  if (error) return { error: error.message };

  await supabase.from("pf_activity_log").insert({
    ticket_id: ticketId,
    agency_id: aid,
    actor: "manager",
    action: "approved_dispatch",
    meta: { contractor_id: contractorId },
  });

  revalidatePath(`/dashboard/tickets/${ticketId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function resolveTicket(ticketId: string) {
  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const detail = await getTicketDetail(ticketId);
  let summary: string | null = null;
  if (detail) {
    summary = await generateLandlordSummary(
      detail.messages,
      detail.ticket.title ?? "Maintenance issue",
    );
  }

  const { error } = await supabase
    .from("pf_tickets")
    .update({
      status: "resolved",
      landlord_summary: summary,
      manager_approved: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticketId);
  if (error) return { error: error.message };

  await supabase.from("pf_activity_log").insert({
    ticket_id: ticketId,
    agency_id: aid,
    actor: "manager",
    action: "resolved",
  });

  revalidatePath(`/dashboard/tickets/${ticketId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

const VALID_TICKET_STATUSES = new Set<string>([
  "intake",
  "pending_approval",
  "dispatched",
  "confirmed",
  "resolved",
]);

export async function bulkUpdateTicketStatus(
  ticketIds: string[],
  status: "intake" | "pending_approval" | "dispatched" | "confirmed" | "resolved",
): Promise<ActionState> {
  const uniqueIds = Array.from(new Set(ticketIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { error: "Select at least one ticket." };
  if (!VALID_TICKET_STATUSES.has(status)) return { error: "Invalid status." };

  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("pf_tickets")
    .update({ status, updated_at: now })
    .in("id", uniqueIds)
    .eq("agency_id", aid);

  if (error) return { error: error.message };

  await supabase.from("pf_activity_log").insert(
    uniqueIds.map((ticketId) => ({
      ticket_id: ticketId,
      agency_id: aid,
      actor: "manager",
      action: `status_changed_to_${status}`,
      meta: { status, bulk: true },
    })),
  );

  for (const id of uniqueIds) {
    revalidatePath(`/dashboard/tickets/${id}`);
  }
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function bulkDeleteTickets(
  ticketIds: string[],
): Promise<ActionState> {
  const uniqueIds = Array.from(new Set(ticketIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { error: "Select at least one ticket." };

  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  // Remove child rows first for databases without ON DELETE CASCADE.
  await Promise.all([
    supabase.from("pf_ticket_messages").delete().in("ticket_id", uniqueIds),
    supabase.from("pf_ticket_notes").delete().in("ticket_id", uniqueIds),
    supabase.from("pf_attachments").delete().in("ticket_id", uniqueIds),
    supabase.from("pf_activity_log").delete().in("ticket_id", uniqueIds),
  ]);

  const { error } = await supabase
    .from("pf_tickets")
    .delete()
    .in("id", uniqueIds)
    .eq("agency_id", aid);

  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateAutoDispatchSetting(
  enabled: boolean,
): Promise<ActionState> {
  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const { error } = await supabase
    .from("pf_agencies")
    .update({ auto_dispatch_enabled: enabled })
    .eq("id", aid);

  if (error) return { error: error.message };

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function approveTicket(ticketId: string): Promise<ActionState> {
  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const { error } = await supabase
    .from("pf_tickets")
    .update({
      manager_approved: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticketId)
    .eq("agency_id", aid);

  if (error) return { error: error.message };

  await supabase.from("pf_activity_log").insert({
    ticket_id: ticketId,
    agency_id: aid,
    actor: "manager",
    action: "approved_ticket",
    meta: { post_auto_dispatch: true },
  });

  revalidatePath(`/dashboard/tickets/${ticketId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateTicketEstimatedCost(
  ticketId: string,
  estimatedCost: number | null,
): Promise<ActionState> {
  let normalized: number | null = null;
  if (estimatedCost !== null) {
    if (
      typeof estimatedCost !== "number" ||
      !Number.isFinite(estimatedCost) ||
      estimatedCost < 0
    ) {
      return { error: "Enter a valid non-negative estimated cost." };
    }
    if (estimatedCost > 1_000_000) {
      return { error: "Estimated cost cannot exceed £1,000,000." };
    }
    normalized = Math.round(estimatedCost * 100) / 100;
  }

  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const { error } = await supabase
    .from("pf_tickets")
    .update({
      estimated_cost: normalized,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticketId)
    .eq("agency_id", aid);

  if (error) return { error: error.message };

  await supabase.from("pf_activity_log").insert({
    ticket_id: ticketId,
    agency_id: aid,
    actor: "manager",
    action:
      normalized === null ? "cleared_estimated_cost" : "updated_estimated_cost",
    meta: { estimated_cost: normalized },
  });

  revalidatePath(`/dashboard/tickets/${ticketId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function addInternalNote(
  ticketId: string,
  rawContent: string,
): Promise<{ error?: string; ok?: boolean; note?: TicketInternalNote }> {
  const content = rawContent.trim();
  if (!content) return { error: "Write a note before saving." };
  if (content.length > 2000) {
    return { error: "Internal notes must be 2,000 characters or fewer." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in to add internal notes." };

  const { data: profile } = await supabase
    .from("pf_profiles")
    .select("agency_id, full_name")
    .eq("id", user.id)
    .maybeSingle();

  const aid = profile?.agency_id ?? null;
  if (!aid) return { error: "No agency found." };

  const { data: ticket } = await supabase
    .from("pf_tickets")
    .select("id")
    .eq("id", ticketId)
    .eq("agency_id", aid)
    .maybeSingle();

  if (!ticket) return { error: "Ticket not found." };

  const authorName =
    (profile?.full_name as string | null)?.trim() ||
    (user.user_metadata?.full_name as string | undefined)?.trim() ||
    user.email ||
    "Property manager";

  const note: TicketInternalNote = {
    id: randomUUID(),
    ticket_id: ticketId,
    agency_id: aid,
    author_name: authorName,
    content,
    created_at: new Date().toISOString(),
  };

  const { error } = await supabase.from("pf_ticket_notes").insert(note);
  if (error) return { error: error.message };

  revalidatePath(`/dashboard/tickets/${ticketId}`);
  return { ok: true, note };
}

export async function deleteInternalNote(
  ticketId: string,
  noteId: string,
): Promise<ActionState> {
  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const { error } = await supabase
    .from("pf_ticket_notes")
    .delete()
    .eq("id", noteId)
    .eq("ticket_id", ticketId)
    .eq("agency_id", aid);

  if (error) return { error: error.message };

  revalidatePath(`/dashboard/tickets/${ticketId}`);
  return { ok: true };
}

export async function sendManagerMessage(
  ticketId: string,
  rawContent: string,
): Promise<{ error?: string; ok?: boolean; message?: TicketMessage }> {
  const content = rawContent.trim();
  if (!content) return { error: "Write or pick a reply before sending." };
  if (content.length > 2000) {
    return { error: "Replies must be 2,000 characters or fewer." };
  }

  const supabase = await createClient();
  const aid = await agencyId();
  if (!aid) return { error: "No agency found." };

  const { data: ticket } = await supabase
    .from("pf_tickets")
    .select("id")
    .eq("id", ticketId)
    .eq("agency_id", aid)
    .maybeSingle();

  if (!ticket) return { error: "Ticket not found." };

  const now = new Date().toISOString();
  let role: TicketMessage["role"] = "manager";

  let { error } = await supabase.from("pf_ticket_messages").insert({
    ticket_id: ticketId,
    role,
    content,
    created_at: now,
  });

  // Fallback gracefully if a legacy Supabase table enforces role IN ('tenant','ai','system').
  if (error && /check constraint|role/i.test(error.message)) {
    role = "ai";
    const retry = await supabase.from("pf_ticket_messages").insert({
      ticket_id: ticketId,
      role,
      content,
      created_at: now,
    });
    error = retry.error;
  }

  if (error) return { error: error.message };

  await Promise.all([
    supabase
      .from("pf_tickets")
      .update({ updated_at: now })
      .eq("id", ticketId)
      .eq("agency_id", aid),
    supabase.from("pf_activity_log").insert({
      ticket_id: ticketId,
      agency_id: aid,
      actor: "manager",
      action: "replied_to_tenant",
      meta: { channel: "chat" },
    }),
  ]);

  revalidatePath(`/dashboard/tickets/${ticketId}`);
  return {
    ok: true,
    message: {
      role,
      content,
      created_at: now,
    },
  };
}
