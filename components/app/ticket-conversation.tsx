"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bot, Headset, Loader2, Send, User } from "lucide-react";
import { toast } from "sonner";
import {
  QuickReply,
  type QuickReplyTemplate,
} from "@/components/app/quick-reply";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { sendManagerMessage } from "@/lib/actions/agency";
import { formatDateTime } from "@/lib/format";
import type { TicketMessage } from "@/lib/types";

export function TicketConversation({
  ticketId,
  initialMessages,
  tenantName,
  propertyLabel,
  assignedContractorName,
  trade,
}: {
  ticketId: string;
  initialMessages: TicketMessage[];
  tenantName?: string | null;
  propertyLabel?: string | null;
  assignedContractorName?: string | null;
  trade?: string | null;
}) {
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [messages, setMessages] = useState<TicketMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [selectedQuickReplyId, setSelectedQuickReplyId] = useState<
    string | null
  >(null);
  const [pending, startTransition] = useTransition();

  const trimmed = draft.trim();

  function dispatchMessage(text: string) {
    const clean = text.trim();
    if (!clean || pending) return;

    startTransition(async () => {
      const res = await sendManagerMessage(ticketId, clean);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      if (res?.message) {
        const sent = res.message;
        setMessages((prev) => [...prev, sent]);
      }
      setDraft("");
      setSelectedQuickReplyId(null);
      toast.success("Reply sent to tenant conversation");
      router.refresh();
    });
  }

  function handleSelectQuickReply(template: QuickReplyTemplate) {
    setDraft(template.text);
    setSelectedQuickReplyId(template.id);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }

  function handleSendQuickReplyNow(template: QuickReplyTemplate) {
    dispatchMessage(template.text);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    dispatchMessage(draft);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      dispatchMessage(draft);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Conversation</h3>
        <span className="text-xs text-muted-foreground tabular-nums">
          {messages.length} message{messages.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        {messages.length === 0 && (
          <p className="text-sm text-muted-foreground">No messages yet.</p>
        )}
        {messages.map((m, i) => {
          const isTenant = m.role === "tenant";
          const isManager = m.role === "manager";
          if (m.role === "system") {
            return (
              <p
                key={`${m.created_at}-${i}`}
                className="text-center text-xs text-muted-foreground"
              >
                {m.content}
              </p>
            );
          }
          return (
            <div
              key={`${m.created_at}-${i}`}
              className={`flex items-end gap-2 ${isTenant ? "flex-row-reverse" : ""}`}
            >
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${
                  isTenant
                    ? "bg-signal/10 text-signal"
                    : isManager
                      ? "bg-primary text-primary-foreground"
                      : "bg-primary/10 text-primary"
                }`}
              >
                {isTenant ? (
                  <User className="h-3.5 w-3.5" />
                ) : isManager ? (
                  <Headset className="h-3.5 w-3.5" />
                ) : (
                  <Bot className="h-3.5 w-3.5" />
                )}
              </span>
              <div
                className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm ${
                  isTenant
                    ? "rounded-br-sm bg-signal text-signal-foreground"
                    : isManager
                      ? "rounded-bl-sm border border-primary/20 bg-primary/10 text-foreground"
                      : "rounded-bl-sm bg-secondary text-foreground"
                }`}
              >
                <div
                  className={`mb-1 flex items-center gap-1.5 text-[11px] ${
                    isTenant
                      ? "text-signal-foreground/80"
                      : "text-muted-foreground"
                  }`}
                >
                  <span className="font-medium">
                    {isTenant
                      ? tenantName || "Tenant"
                      : isManager
                        ? "Property manager"
                        : "AI triage"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={m.created_at} className="tabular-nums">
                    {formatDateTime(m.created_at)}
                  </time>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">
                  {m.content}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Manager Quick Reply + Composer */}
      <div className="mt-5 space-y-3 border-t border-border pt-4">
        <QuickReply
          tenantName={tenantName}
          propertyLabel={propertyLabel}
          assignedContractorName={assignedContractorName}
          trade={trade}
          disabled={pending}
          selectedId={selectedQuickReplyId}
          onSelect={handleSelectQuickReply}
          onSendNow={handleSendQuickReplyNow}
        />

        <form onSubmit={handleSubmit} className="space-y-2.5">
          <Textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (selectedQuickReplyId) setSelectedQuickReplyId(null);
            }}
            onKeyDown={handleKeyDown}
            maxLength={2000}
            rows={3}
            disabled={pending}
            placeholder="Write a reply to the tenant, or select a quick reply above to customize…"
            aria-label="Reply to tenant in maintenance chat"
            className="resize-none bg-background text-sm leading-relaxed"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              Click a quick reply to edit before sending, or its send icon to
              reply immediately · ⌘/Ctrl+Enter
            </span>
            <Button
              type="submit"
              size="sm"
              disabled={!trimmed || pending}
              className="gap-1.5"
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send reply
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
