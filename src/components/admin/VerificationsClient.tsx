"use client";

import React, { useState, useTransition } from "react";
import { ShieldCheck, XCircle, HelpCircle } from "lucide-react";
import { reviewVerificationRecordAction } from "@/app/actions/moderation";

export interface VerificationAdminRow {
  id: string;
  property_id: string;
  check_type: string;
  status: string;
  public_summary: string | null;
  internal_notes: string | null;
  document_paths: string[];
  created_at: string;
  property?: { id: string; title: string; city: string } | null;
}

export function VerificationsClient({
  initialRecords,
}: {
  initialRecords: VerificationAdminRow[];
}) {
  const [records, setRecords] = useState<VerificationAdminRow[]>(initialRecords);
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const handleDecision = (
    recordId: string,
    decision: "verified" | "rejected" | "needs_info"
  ) => {
    setFeedback(null);
    const summary =
      summaries[recordId] ??
      (decision === "verified" ? "Verified by AcreDesk Trust Team" : "");
    startTransition(async () => {
      const res = await reviewVerificationRecordAction(recordId, decision, summary);
      if (res.success) {
        setRecords((prev) =>
          prev.map((r) =>
            r.id === recordId
              ? { ...r, status: decision, public_summary: summary }
              : r
          )
        );
        setFeedback({
          type: "success",
          message: `Verification record marked as "${decision}".`,
        });
      } else {
        setFeedback({ type: "error", message: res.error || "Review failed." });
      }
    });
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {records.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
          No verification submissions yet.
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((rec) => (
            <div key={rec.id} className="bg-card border border-border rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-foreground">
                    {rec.property?.title ?? rec.property_id}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Check: <span className="capitalize">{rec.check_type.replace("_", " ")}</span> ·{" "}
                    {rec.document_paths?.length ?? 0} document(s)
                  </p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-muted font-medium capitalize">
                  {rec.status}
                </span>
              </div>

              <input
                type="text"
                value={summaries[rec.id] ?? rec.public_summary ?? ""}
                onChange={(e) =>
                  setSummaries((prev) => ({ ...prev, [rec.id]: e.target.value }))
                }
                placeholder="Public verification summary (shown on property detail page)..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDecision(rec.id, "verified")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Mark Verified
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDecision(rec.id, "needs_info")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  Needs Info
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDecision(rec.id, "rejected")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-destructive hover:bg-destructive/90 text-destructive-foreground text-xs font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
