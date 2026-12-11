"use client";

import React, { useState, useTransition } from "react";
import { CheckCircle2, XCircle, AlertCircle, Ban } from "lucide-react";
import {
  approveListingAction,
  rejectListingAction,
  requestListingCorrectionsAction,
  suspendListingAction,
} from "@/app/actions/moderation";

export interface ModerationPropertyRow {
  id: string;
  title: string;
  category: string | null;
  type: string;
  price: number;
  city: string;
  state: string | null;
  status: string;
  created_at: string;
  dealer_id: string;
}

export function ModerationQueueClient({
  initialProperties,
}: {
  initialProperties: ModerationPropertyRow[];
}) {
  const [items, setItems] = useState<ModerationPropertyRow[]>(initialProperties);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const handleAction = (
    propertyId: string,
    action: "approve" | "reject" | "corrections" | "suspend"
  ) => {
    setFeedback(null);
    const note = notesById[propertyId] ?? "";
    startTransition(async () => {
      let res: { success: boolean; error?: string };
      let nextStatus = "published";

      if (action === "approve") {
        res = await approveListingAction(propertyId, note || undefined);
        nextStatus = "published";
      } else if (action === "reject") {
        res = await rejectListingAction(propertyId, note);
        nextStatus = "rejected";
      } else if (action === "corrections") {
        res = await requestListingCorrectionsAction(propertyId, note);
        nextStatus = "rejected";
      } else {
        res = await suspendListingAction(propertyId, note);
        nextStatus = "suspended";
      }

      if (res.success) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === propertyId ? { ...item, status: nextStatus } : item
          )
        );
        setFeedback({
          type: "success",
          message: `Listing ${propertyId.slice(0, 8)} updated to "${nextStatus}" and logged to audit trail.`,
        });
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Moderation action failed.",
        });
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

      {items.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
          No listings found in the moderation queue.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-card border border-border rounded-xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-foreground">{item.title}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {item.category || item.type} · {item.city}
                    {item.state ? `, ${item.state}` : ""} · ₹
                    {Number(item.price).toLocaleString("en-IN")}
                  </p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-muted text-foreground font-medium capitalize">
                  {item.status.replace("_", " ")}
                </span>
              </div>

              <input
                type="text"
                value={notesById[item.id] ?? ""}
                onChange={(e) =>
                  setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                }
                placeholder="Reason / moderation notes (required for reject, corrections, or suspend)..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAction(item.id, "approve")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve &amp; Publish
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAction(item.id, "corrections")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  Request Corrections
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAction(item.id, "reject")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-destructive hover:bg-destructive/90 text-destructive-foreground text-xs font-semibold"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleAction(item.id, "suspend")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-xs font-semibold text-foreground"
                >
                  <Ban className="w-3.5 h-3.5" />
                  Suspend
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
