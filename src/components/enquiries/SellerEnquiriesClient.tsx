"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 10: Seller Enquiry Inbox (/dashboard/enquiries-received).
 */

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Calendar,
  Clock,
  Inbox,
  Loader2,
  Send,
  User,
} from "lucide-react";
import {
  replyToReceivedEnquiry,
  scheduleSiteVisit,
  updateEnquiryStatus,
  type EnquiryThreadDTO,
  type LegacyLeadSummary,
} from "@/app/actions/inquiries";
import {
  ENQUIRY_STATUSES,
  ENQUIRY_STATUS_LABELS,
} from "@/lib/validations/inquiries";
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

export function SellerEnquiriesClient({
  initialThreads,
  legacyLeads,
  currentUserId,
  initialPropertyFilter = "all",
}: {
  initialThreads: EnquiryThreadDTO[];
  legacyLeads: LegacyLeadSummary[];
  currentUserId: string;
  initialPropertyFilter?: string;
}) {
  const [threads, setThreads] = useState<EnquiryThreadDTO[]>(initialThreads);
  const [propertyFilter, setPropertyFilter] = useState<string>(
    initialPropertyFilter
  );
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialThreads[0]?.id ?? null
  );
  const [replyText, setReplyText] = useState("");
  const [visitDateInput, setVisitDateInput] = useState("");
  const [visitNotes, setVisitNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const propertyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of threads) {
      if (t.property) {
        map.set(t.property.id, t.property.title);
      }
    }
    return Array.from(map.entries());
  }, [threads]);

  const filtered = useMemo(() => {
    return threads.filter((t) => {
      if (propertyFilter !== "all" && t.property_id !== propertyFilter) {
        return false;
      }
      if (statusFilter !== "all" && t.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [threads, propertyFilter, statusFilter]);

  const activeThread = useMemo(
    () => filtered.find((t) => t.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId]
  );

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await replyToReceivedEnquiry({
        inquiryId: activeThread.id,
        body: replyText,
      });
      if (!res.success || !res.data) {
        setFeedback({
          type: "error",
          text: res.error || "Failed to send reply.",
        });
        return;
      }

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                status: t.status === "new" ? "contacted" : t.status,
                messages: [...t.messages, res.data!],
              }
            : t
        )
      );
      setReplyText("");
      setFeedback({ type: "success", text: "Reply sent to buyer." });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (nextStatus: string) => {
    if (!activeThread) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await updateEnquiryStatus({
        inquiryId: activeThread.id,
        status: nextStatus,
      });
      if (!res.success) {
        setFeedback({
          type: "error",
          text: res.error || "Could not update status.",
        });
        return;
      }
      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id ? { ...t, status: nextStatus } : t
        )
      );
      setFeedback({
        type: "success",
        text: `Status updated to ${ENQUIRY_STATUS_LABELS[nextStatus] ?? nextStatus}.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !visitDateInput) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await scheduleSiteVisit({
        inquiryId: activeThread.id,
        scheduledAt: visitDateInput,
        notes: visitNotes,
      });
      if (!res.success || !res.scheduledAt) {
        setFeedback({
          type: "error",
          text: res.error || "Failed to schedule site visit.",
        });
        return;
      }

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                status: "site_visit_scheduled",
                preferred_visit_at: res.scheduledAt!,
                messages: res.message
                  ? [...t.messages, res.message]
                  : t.messages,
              }
            : t
        )
      );
      setVisitDateInput("");
      setVisitNotes("");
      setFeedback({
        type: "success",
        text: "Site visit scheduled and buyer notified.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Seller Inbox
          </p>
          <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
            Enquiries Received
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Respond to interested buyers, track deal stages, and schedule property site visits.
          </p>
        </div>
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted text-sm font-medium shrink-0"
        >
          <Building2 className="w-4 h-4" />
          My Listings
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground">
            Filter by Property
          </label>
          <select
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="all">All Properties ({threads.length})</option>
            {propertyOptions.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground">
            Filter by Status
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="all">All Statuses</option>
            {ENQUIRY_STATUSES.map((st) => (
              <option key={st} value={st}>
                {ENQUIRY_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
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

      {filtered.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-3">
          <Inbox className="w-10 h-10 text-muted-foreground/50 mx-auto" />
          <h2 className="text-lg font-serif font-semibold text-foreground">
            No enquiries received yet
          </h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            When buyers enquire or request a site visit on your published listings, conversations will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Thread List */}
          <div className="lg:col-span-5 space-y-3">
            {filtered.map((t) => {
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
                    <span className="text-xs font-semibold text-primary">
                      {t.counterpart?.display_name || "Interested Buyer"}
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
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <User className="w-3.5 h-3.5" />
                    <span>
                      Buyer:{" "}
                      <strong className="text-foreground">
                        {activeThread.counterpart?.display_name ||
                          "Verified Member"}
                      </strong>
                    </span>
                  </div>
                  <h2 className="text-lg font-serif font-semibold text-foreground mt-1">
                    {activeThread.property?.title ||
                      activeThread.subject ||
                      "Enquiry"}
                  </h2>
                  {activeThread.property && (
                    <p className="text-xs text-muted-foreground">
                      {activeThread.property.city} ·{" "}
                      {formatINRPrice(activeThread.property.price)}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    Stage
                  </label>
                  <select
                    value={activeThread.status}
                    disabled={busy}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="rounded-xl border border-input bg-background px-3 py-1.5 text-xs font-semibold"
                  >
                    {ENQUIRY_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {ENQUIRY_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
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

              {/* Message Thread */}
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
                        {isMe ? "You (Seller)" : "Buyer"} ·{" "}
                        {formatDateTime(m.created_at)}
                      </p>
                    </div>
                  );
                })}
              </div>

              {activeThread.status !== "closed" &&
              activeThread.status !== "archived" &&
              activeThread.status !== "spam" ? (
                <>
                  {/* Reply Box */}
                  <form onSubmit={handleSendReply} className="space-y-2.5 pt-2">
                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Write your reply to the buyer..."
                      className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy || replyText.trim().length < 2}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 text-xs font-semibold"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Send Reply
                      </button>
                    </div>
                  </form>

                  {/* Schedule Site Visit */}
                  <form
                    onSubmit={handleScheduleVisit}
                    className="border-t border-border pt-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                      Schedule / Confirm Site Visit
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="datetime-local"
                        value={visitDateInput}
                        onChange={(e) => setVisitDateInput(e.target.value)}
                        className="rounded-xl border border-input bg-background px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={visitNotes}
                        onChange={(e) => setVisitNotes(e.target.value)}
                        placeholder="Meeting point or instructions (optional)"
                        className="rounded-xl border border-input bg-background px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy || !visitDateInput}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-muted disabled:opacity-50 text-xs font-semibold"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Confirm Site Visit
                    </button>
                  </form>
                </>
              ) : (
                <p className="text-xs text-muted-foreground italic pt-2">
                  This enquiry is {activeThread.status} and cannot receive new replies or site-visit updates.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Preserved Legacy Leads (Read-Only) */}
      {legacyLeads.length > 0 && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-foreground">
            Historical Contact Leads ({legacyLeads.length})
          </h3>
          <div className="divide-y divide-border">
            {legacyLeads.map((lead) => (
              <div
                key={lead.id}
                className="py-2.5 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-semibold text-foreground">
                    {lead.customer_name}
                  </span>
                  {lead.customer_email && (
                    <span className="text-muted-foreground ml-2">
                      ({lead.customer_email})
                    </span>
                  )}
                  {lead.notes && (
                    <p className="text-muted-foreground mt-0.5">{lead.notes}</p>
                  )}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                  {lead.stage}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
