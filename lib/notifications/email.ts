import "server-only";
import { createAnonClient } from "@/lib/supabase/anon";
import type { Urgency } from "@/lib/types";

export interface EmailMessage {
  to: string[];
  subject: string;
  html: string;
  text: string;
  from?: string;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  provider: "resend" | "console";
  messageId?: string;
  error?: string;
}

export interface HighUrgencyTicketEmailInput {
  ticketId: string;
  ticketUrl: string;
  agencyName: string;
  propertyLabel: string;
  title: string;
  urgency: Urgency | string;
  trade: string;
  risk: string;
  summary: string;
  accessNotes: string;
  channel: "web" | "whatsapp";
  tenantContact?: string | null;
}

interface NotificationContext {
  ticket_id: string;
  agency_id: string;
  agency_name: string;
  property_label: string;
  manager_emails: string[];
  tenant_contact?: string | null;
}

const DEFAULT_FROM = "PropertyFix AI <alerts@propertyfix.local>";

export function isHighUrgency(urgency: string | null | undefined): boolean {
  const normalized = (urgency ?? "").trim().toLowerCase();
  return normalized === "urgent" || normalized === "high";
}

export function resolveRequestOrigin(request: Request): string {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  }
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host");
  if (host) {
    const proto =
      request.headers.get("x-forwarded-proto") ??
      (host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https");
    return `${proto}://${host}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return "http://localhost:3000";
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildHighUrgencyTicketEmail(
  input: HighUrgencyTicketEmailInput,
): { subject: string; html: string; text: string } {
  const urgencyUpper = input.urgency.toUpperCase();
  const channelLabel = input.channel === "whatsapp" ? "WhatsApp" : "Web report";
  const subject = `[${urgencyUpper}] ${input.title} — ${input.propertyLabel}`;

  const textLines = [
    `High-urgency maintenance ticket reported (${input.agencyName})`,
    "",
    `Issue: ${input.title}`,
    `Property: ${input.propertyLabel}`,
    `Urgency: ${urgencyUpper}`,
    `Trade: ${input.trade}`,
    `Risk: ${input.risk}`,
    `Channel: ${channelLabel}`,
    `Access: ${input.accessNotes}`,
    ...(input.tenantContact ? [`Tenant contact: ${input.tenantContact}`] : []),
    "",
    `Summary: ${input.summary}`,
    "",
    `Review and dispatch ticket: ${input.ticketUrl}`,
  ];

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background-color:#fafaf7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0b1220;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e7e5dd;border-radius:16px;overflow:hidden;">
      <div style="background:#0b1220;padding:20px 24px;color:#fafaf7;">
        <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#d6482f;color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.04em;">
          ${escapeHtml(urgencyUpper)} ALERT
        </span>
        <h1 style="margin:12px 0 4px;font-size:20px;line-height:1.3;">${escapeHtml(input.title)}</h1>
        <p style="margin:0;font-size:13px;color:#cbd5e1;">${escapeHtml(input.propertyLabel)} · ${escapeHtml(input.agencyName)}</p>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(input.summary)}</p>
        <table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px;font-size:13px;">
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;color:#5b6470;width:130px;">Trade</td>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;font-weight:600;">${escapeHtml(input.trade)}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;color:#5b6470;">Primary risk</td>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;font-weight:600;color:#b91c1c;">${escapeHtml(input.risk)}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;color:#5b6470;">Access notes</td>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;">${escapeHtml(input.accessNotes)}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;color:#5b6470;">Intake channel</td>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;">${escapeHtml(channelLabel)}</td>
          </tr>
          ${
            input.tenantContact
              ? `<tr>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;color:#5b6470;">Tenant contact</td>
            <td style="padding:8px 0;border-bottom:1px solid #e7e5dd;">${escapeHtml(input.tenantContact)}</td>
          </tr>`
              : ""
          }
        </table>
        <a href="${escapeHtml(input.ticketUrl)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#0e7c66;color:#f4fdfa;text-decoration:none;font-size:14px;font-weight:600;">
          Open ticket &amp; dispatch contractor
        </a>
        <p style="margin:16px 0 0;font-size:12px;color:#5b6470;word-break:break-all;">
          Direct link: <a href="${escapeHtml(input.ticketUrl)}" style="color:#0e7c66;">${escapeHtml(input.ticketUrl)}</a>
        </p>
      </div>
    </div>
  </body>
</html>`;

  return {
    subject,
    html,
    text: textLines.join("\n"),
  };
}

export async function sendEmail(
  message: EmailMessage,
): Promise<EmailDeliveryResult> {
  const from = message.from ?? process.env.EMAIL_FROM ?? DEFAULT_FROM;
  const resendApiKey = process.env.RESEND_API_KEY;

  if (resendApiKey) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };

      if (!response.ok) {
        console.error("[email] Resend delivery failed:", body);
        return {
          delivered: false,
          provider: "resend",
          error: body.message ?? `HTTP ${response.status}`,
        };
      }

      return {
        delivered: true,
        provider: "resend",
        messageId: body.id,
      };
    } catch (err) {
      console.error("[email] Resend request error:", err);
      return {
        delivered: false,
        provider: "resend",
        error: err instanceof Error ? err.message : "Network error",
      };
    }
  }

  // Fallback when no email provider API key is configured.
  console.info("[email:dev] High-urgency manager alert queued:", {
    from,
    to: message.to,
    subject: message.subject,
    text: message.text,
  });

  return {
    delivered: true,
    provider: "console",
    messageId: `dev-${Date.now()}`,
  };
}

function parseOverrideRecipients(): string[] {
  const raw = process.env.MANAGER_NOTIFICATION_EMAIL ?? "";
  return raw
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
}

/**
 * Sends a high-urgency email notification to all property managers on the
 * ticket's agency, including a direct link to the ticket detail page.
 * Safe to invoke from intake routes; failures are logged and never throw.
 */
export async function notifyManagersOfHighUrgencyTicket(params: {
  statusToken: string;
  origin: string;
  channel: "web" | "whatsapp";
  classification: {
    title: string;
    urgency: Urgency | string;
    trade: string;
    risk: string;
    access_notes: string;
    summary: string;
  };
  ticketIdFallback?: string;
}): Promise<EmailDeliveryResult | null> {
  if (!isHighUrgency(params.classification.urgency)) {
    return null;
  }

  try {
    const supabase = createAnonClient();
    const { data } = await supabase.rpc("pf_get_ticket_notification_context", {
      p_status_token: params.statusToken,
    });
    const ctx = (data as NotificationContext | null) ?? null;

    const ticketId = ctx?.ticket_id ?? params.ticketIdFallback;
    if (!ticketId) return null;

    const recipients = Array.from(
      new Set([...(ctx?.manager_emails ?? []), ...parseOverrideRecipients()]),
    );
    if (recipients.length === 0) return null;

    const baseOrigin = params.origin.replace(/\/$/, "");
    const ticketUrl = `${baseOrigin}/dashboard/tickets/${ticketId}`;

    const emailContent = buildHighUrgencyTicketEmail({
      ticketId,
      ticketUrl,
      agencyName: ctx?.agency_name ?? "PropertyFix AI",
      propertyLabel: ctx?.property_label ?? "Managed property",
      title: params.classification.title,
      urgency: params.classification.urgency,
      trade: params.classification.trade,
      risk: params.classification.risk,
      summary: params.classification.summary,
      accessNotes: params.classification.access_notes,
      channel: params.channel,
      tenantContact: ctx?.tenant_contact ?? null,
    });

    const result = await sendEmail({
      to: recipients,
      ...emailContent,
    });

    await supabase.rpc("pf_log_notification", {
      p_status_token: params.statusToken,
      p_action: "manager_email_notified",
      p_meta: {
        recipients,
        provider: result.provider,
        delivered: result.delivered,
        ticket_url: ticketUrl,
      },
    });

    return result;
  } catch (err) {
    console.error("[email] Failed to send high-urgency manager notification:", err);
    return null;
  }
}
