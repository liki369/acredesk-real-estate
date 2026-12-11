"use client";

import React, { useState, useTransition } from "react";
import { adminReviewRefundAction } from "@/app/actions/moderation";
import type { PaymentHistoryRow } from "@/app/actions/subscriptions";

export function PaymentsAdminClient({
  initialPayments,
}: {
  initialPayments: (PaymentHistoryRow & { user_id: string })[];
}) {
  const [payments, setPayments] = useState(initialPayments);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const handleRefundDecision = (
    paymentId: string,
    decision: "approved" | "rejected" | "processed"
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await adminReviewRefundAction(paymentId, decision);
      if (res.success) {
        setPayments((prev) =>
          prev.map((p) =>
            p.id === paymentId
              ? {
                  ...p,
                  refund_status: decision,
                  status: decision === "processed" ? "refunded" : p.status,
                }
              : p
          )
        );
        setFeedback({ type: "success", message: `Refund marked as "${decision}".` });
      } else {
        setFeedback({ type: "error", message: res.error || "Failed to review refund." });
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

      {payments.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
          No payments recorded.
        </div>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <div key={p.id} className="bg-card border border-border rounded-xl p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-foreground">
                    ₹{Number(p.amount_inr).toLocaleString("en-IN")} {p.currency} ·{" "}
                    <span className="capitalize">{p.payment_purpose}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    User: {p.user_id} · Status: {p.status} · Refund: {p.refund_status}
                  </div>
                  {p.refund_reason && (
                    <div className="text-xs text-foreground mt-1">
                      Refund reason: {p.refund_reason}
                    </div>
                  )}
                </div>
                {p.refund_status === "requested" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRefundDecision(p.id, "approved")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRefundDecision(p.id, "processed")}
                      className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                    >
                      Mark Processed
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRefundDecision(p.id, "rejected")}
                      className="px-3 py-1.5 rounded-lg bg-destructive text-destructive-foreground text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
