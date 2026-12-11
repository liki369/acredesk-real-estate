"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { CreditCard, RotateCcw, AlertTriangle, ArrowLeft } from "lucide-react";
import {
  requestPaymentRefundAction,
  type PaymentHistoryRow,
} from "@/app/actions/subscriptions";

export function PaymentsClient({
  initialPayments,
  livePaymentsEnabled,
}: {
  initialPayments: PaymentHistoryRow[];
  livePaymentsEnabled: boolean;
}) {
  const [payments, setPayments] = useState<PaymentHistoryRow[]>(initialPayments);
  const [refundTargetId, setRefundTargetId] = useState<string | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const submitRefund = (paymentId: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await requestPaymentRefundAction(paymentId, refundReason);
      if (res.success) {
        setPayments((prev) =>
          prev.map((p) =>
            p.id === paymentId
              ? { ...p, refund_status: "requested", refund_reason: refundReason }
              : p
          )
        );
        setRefundTargetId(null);
        setRefundReason("");
        setFeedback({
          type: "success",
          message: "Refund request submitted for superadmin review.",
        });
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Unable to submit refund request.",
        });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Account &amp; Billing
          </span>
          <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
            Payments &amp; Refund Requests
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review your INR subscription and promotion transactions and submit refund requests.
          </p>
        </div>

        <Link
          href="/dashboard/subscription"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card hover:bg-muted text-sm font-medium text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Manage Subscription
        </Link>
      </div>

      {!livePaymentsEnabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-3 text-sm">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            Live payment processing is currently disabled (gateway credentials not configured).
          </span>
        </div>
      )}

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
        <div className="bg-card border border-border rounded-2xl p-10 text-center space-y-3">
          <CreditCard className="w-8 h-8 text-muted-foreground mx-auto" />
          <h2 className="text-base font-semibold text-foreground">No payments recorded yet</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Your subscription upgrades and property promotion transactions in INR will appear here.
          </p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="divide-y divide-border">
            {payments.map((p) => (
              <div key={p.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-foreground">
                      ₹{Number(p.amount_inr).toLocaleString("en-IN")} {p.currency} ·{" "}
                      <span className="capitalize">{p.payment_purpose}</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {new Date(p.created_at).toLocaleString("en-IN")} · Provider: {p.provider}
                      {p.provider_payment_id ? ` · Ref: ${p.provider_payment_id}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2.5 py-1 rounded-full bg-muted text-foreground font-medium capitalize">
                      {p.status}
                    </span>
                    {p.refund_status && p.refund_status !== "none" && (
                      <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-medium capitalize">
                        Refund: {p.refund_status}
                      </span>
                    )}
                    {p.status === "captured" && p.refund_status === "none" && (
                      <button
                        type="button"
                        onClick={() =>
                          setRefundTargetId(refundTargetId === p.id ? null : p.id)
                        }
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border hover:bg-muted font-medium"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Request Refund
                      </button>
                    )}
                  </div>
                </div>

                {refundTargetId === p.id && (
                  <div className="pt-3 border-t border-border space-y-2">
                    <textarea
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="Explain why you are requesting a refund (min 10 characters)..."
                      rows={2}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => submitRefund(p.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                      >
                        Submit Refund Request
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefundTargetId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
