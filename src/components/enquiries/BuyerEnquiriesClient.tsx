"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 10: Buyer Sent Enquiries (/dashboard/enquiries).
 */

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ExternalLink,
  Loader2,
  Send,
  XCircle,
} from "lucide-react";
import {
  sendEnquiryMessage,
  withdrawEnquiry,
  type EnquiryThreadDTO,
} from "@/app/actions/inquiries";
import { ENQUIRY_STATUS_LABELS } from "@/lib/validations/inquiries";
import { formatINRPrice } from "@/components/PropertyCard";

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function BuyerEnquiriesClient({
  initialThreads,
  currentUserId,
}: {
  initialThreads: EnquiryThreadDTO[];
  currentUserId: string;
}) {
  const [threads, setThreads] = useState<EnquiryThreadDTO[]>(initialThreads);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialThreads[0]?.id ?? null
  );
  const [messageText, setMessageText] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedId) ?? threads[0] ?? null,
    [threads, selectedId]
  );

  const handleSendFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !messageText.trim()) return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await sendEnquiryMessage({
        inquiryId: activeThread.id,
        body: messageText,
      });
      if (!res.success || !res.data) {
        setFeedback({
          type: "error",
          text: res.error || "Failed to send message.",
        });
        return;
      }

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? { ...t, messages: [...t.messages, res.data!] }
            : t
        )
      );
      setMessageText("");
      setFeedback({ type: "success", text: "Follow-up message sent." });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!confirmWithdrawId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await withdrawEnquiry(confirmWithdrawId);
      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.error || "Could not withdraw enquiry.",
        });
        return;
      }

      setThreads((prev) =>
        prev.map((t) =>
          t.id === confirmWithdrawId
            ? {
                ...t,
                status: "closed",
                messages: [
                  ...t.messages,
                  {
                    id: `local-withdraw-${Date.now()}`,
                    inquiry_id: t.id,
                    sender_id: currentUserId,
                    body: "Buyer withdrew this enquiry.",
                    is_read: true,
                    created_at: new Date().toISOString(),
                  },
                ],
              }
            : t
        )
      );
      setFeedback({ type: "success", text: "Enquiry withdrawn." });
    } finally {
      setBusy(false);
      setConfirmWithdrawId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Buyer Workspace
          </p>
          <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
            My Enquiries
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track seller responses, site-visit schedules, and send follow-up questions.
          </p>
        </div>
        <Link
          href="/explore"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold shrink-0"
        >
          Explore Properties
        </Link>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {threads.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-3">
          <Send className="w-10 h-10 text-muted-foreground/50 mx-auto" />
          <h2 className="text-lg font-serif font-semibold text-foreground">
            You haven&apos;t sent any enquiries yet
          </h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Browse verified properties for sale and contact sellers directly or request a site visit.
          </p>
          <Link
            href="/explore"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold"
          >
            Browse Properties
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Sent List */}
          <div className="lg:col-span-5 space-y-3">
            {threads.map((t) => {
              const selected = activeThread?.id === t.id;
              const lastMsg = t.messages[t.messages.length - 1];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left rounded-2xl border p-4 transition-all ${
                    selected
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Seller:{" "}
                      {t.counterpart?.display_name ||
                        t.counterpart?.company_name ||
                        "Property Owner"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-foreground">
                      {ENQUIRY_STATUS_LABELS[t.status] ?? t.status}
                    </span>
                  </div>
                  <p className="text-sm font-serif font-semibold text-foreground mt-1 truncate">
                    {t.property?.title || t.subject || "Property Enquiry"}
                  </p>
                  {lastMsg && (
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                      {lastMsg.body}
                    </p>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-2">
                    Updated {formatDateTime(t.updated_at)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Thread Detail */}
          {activeThread && (
            <div className="lg:col-span-7 bg-card border border-border rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-border">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-muted text-foreground">
                    {ENQUIRY_STATUS_LABELS[activeThread.status] ??
                      activeThread.status}
                  </span>
                  <h2 className="text-lg font-serif font-semibold text-foreground mt-2">
                    {activeThread.property?.title ||
                      activeThread.subject ||
                      "Property Enquiry"}
                  </h2>
                  {activeThread.property && (
                    <p className="text-xs text-muted-foreground">
                      {activeThread.property.city} ·{" "}
                      {formatINRPrice(activeThread.property.price)}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {activeThread.property && (
                    <Link
                      href={`/properties/${activeThread.property.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Listing
                    </Link>
                  )}
                  {activeThread.status !== "closed" &&
                    activeThread.status !== "archived" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmWithdrawId(activeThread.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-medium"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Withdraw
                      </button>
                    )}
                </div>
              </div>

              {activeThread.preferred_visit_at && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span>
                    Site Visit:{" "}
                    <strong>
                      {formatDateTime(activeThread.preferred_visit_at)}
                    </strong>
                  </span>
                </div>
              )}

              {/* Messages */}
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {activeThread.messages.map((m) => {
                  const isMe = m.sender_id === currentUserId;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl p-3.5 text-sm ${
                        isMe
                          ? "bg-primary text-primary-foreground ml-8"
                          : "bg-muted text-foreground mr-8"
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{m.body}</p>
                      <p
                        className={`text-[10px] mt-1.5 ${
                          isMe
                            ? "text-primary-foreground/75"
                            : "text-muted-foreground"
                        }`}
                      >
                        {isMe ? "You (Buyer)" : "Seller"} ·{" "}
                        {formatDateTime(m.created_at)}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Follow-up Box */}
              {activeThread.status !== "closed" &&
              activeThread.status !== "archived" ? (
                <form onSubmit={handleSendFollowUp} className="space-y-2.5 pt-2">
                  <textarea
                    rows={3}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder="Send a follow-up question or confirm your availability..."
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={busy || messageText.trim().length < 2}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 text-xs font-semibold"
                    >
                      {busy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      Send Message
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-xs text-muted-foreground italic pt-2">
                  This enquiry is closed.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Withdraw Confirmation Modal */}
      {confirmWithdrawId && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-serif font-semibold text-foreground">
              Withdraw this enquiry?
            </h3>
            <p className="text-sm text-muted-foreground">
              Withdrawing will close this conversation and notify the seller. You can always send a new enquiry from the property page later.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmWithdrawId(null)}
                className="px-4 py-2 rounded-lg border border-border bg-background hover:bg-muted text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmWithdraw}
                className="px-4 py-2 rounded-lg bg-destructive text-destructive-foreground hover:bg-destructive/90 text-sm font-semibold inline-flex items-center gap-2"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                Withdraw Enquiry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
