"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addInternalNote, deleteInternalNote } from "@/lib/actions/agency";
import { formatDateTime } from "@/lib/format";
import type { TicketInternalNote } from "@/lib/types";

const MAX_NOTE_LENGTH = 2000;

export function InternalNotes({
  ticketId,
  initialNotes,
}: {
  ticketId: string;
  initialNotes: TicketInternalNote[];
}) {
  const router = useRouter();
  const [notes, setNotes] = useState<TicketInternalNote[]>(initialNotes);
  const [draft, setDraft] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const trimmed = draft.trim();
  const remaining = MAX_NOTE_LENGTH - draft.length;

  function submitNote() {
    if (!trimmed || pending) return;

    startTransition(async () => {
      const res = await addInternalNote(ticketId, trimmed);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      if (res?.note) {
        const created = res.note;
        setNotes((prev) => [created, ...prev]);
      }
      setDraft("");
      toast.success("Internal note added");
      router.refresh();
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    submitNote();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      submitNote();
    }
  }

  function handleDelete(noteId: string) {
    setDeletingId(noteId);
    startTransition(async () => {
      const res = await deleteInternalNote(ticketId, noteId);
      setDeletingId(null);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      toast.success("Internal note removed");
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="internal-notes-heading"
      className="rounded-2xl border border-amber-200/80 bg-card p-6 dark:border-amber-900/50"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-400">
            <Lock className="h-3.5 w-3.5" />
          </span>
          <h3 id="internal-notes-heading" className="text-sm font-semibold">
            Internal notes
          </h3>
          {notes.length > 0 && (
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              · {notes.length}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
          <EyeOff className="h-3.5 w-3.5 shrink-0" />
          Private to team · Hidden from tenants &amp; contractors
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-2.5">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={MAX_NOTE_LENGTH}
          rows={3}
          disabled={pending}
          placeholder="Add a private note for property managers (e.g., landlord budget cap, keyholder details, contractor follow-up)…"
          aria-label="Write a private internal note"
          className="resize-none bg-background text-sm leading-relaxed"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {draft.length > 0
              ? `${remaining.toLocaleString()} characters left · ⌘/Ctrl+Enter to save`
              : "Only visible to authenticated agency managers"}
          </span>
          <Button
            type="submit"
            size="sm"
            disabled={!trimmed || pending}
            className="gap-1.5"
          >
            {pending && !deletingId ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add private note
          </Button>
        </div>
      </form>

      <div className="mt-5">
        {notes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-secondary/30 px-4 py-5 text-center text-xs text-muted-foreground">
            No internal notes yet. Notes saved here stay strictly private to
            your agency team.
          </p>
        ) : (
          <ul className="space-y-3">
            {notes.map((note) => {
              const isDeleting = deletingId === note.id;
              return (
                <li
                  key={note.id}
                  className="group rounded-xl border border-amber-200/70 bg-amber-50/45 px-4 py-3.5 dark:border-amber-900/40 dark:bg-amber-950/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold text-foreground">
                        {note.author_name}
                      </span>
                      <span className="text-muted-foreground" aria-hidden="true">
                        ·
                      </span>
                      <time
                        dateTime={note.created_at}
                        className="text-muted-foreground tabular-nums"
                      >
                        {formatDateTime(note.created_at)}
                      </time>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(note.id)}
                      disabled={pending}
                      aria-label="Delete internal note"
                      className="rounded-md p-1 text-muted-foreground/70 transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {note.content}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
