"use client";

import React, { useState, useTransition } from "react";
import { adminResolveSupportAction } from "@/app/actions/moderation";

export interface SupportRequestRow {
  id: string;
  user_id: string | null;
  email: string | null;
  subject: string;
  category: string;
  message: string;
  status: string;
  admin_notes: string | null;
  created_at: string;
}

export function SupportAdminClient({
  initialRequests,
}: {
  initialRequests: SupportRequestRow[];
}) {
  const [requests, setRequests] = useState(initialRequests);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const handleUpdate = (
    requestId: string,
    status: "in_progress" | "resolved" | "closed"
  ) => {
    setFeedback(null);
    const adminNotes = notes[requestId] ?? "";
    startTransition(async () => {
      const res = await adminResolveSupportAction(requestId, status, adminNotes);
      if (res.success) {
        setRequests((prev) =>
          prev.map((r) =>
            r.id === requestId ? { ...r, status, admin_notes: adminNotes } : r
          )
        );
        setFeedback({ type: "success", message: `Support request marked "${status}".` });
      } else {
        setFeedback({ type: "error", message: res.error || "Failed to update support request." });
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

      {requests.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
          No support requests found.
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <div key={req.id} className="bg-card border border-border rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-foreground">{req.subject}</h3>
                  <p className="text-xs text-muted-foreground">
                    Category: {req.category} · {req.email || req.user_id || "Anonymous"}
                  </p>
                  <p className="text-xs text-foreground mt-1">{req.message}</p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-muted font-medium capitalize">
                  {req.status.replace("_", " ")}
                </span>
              </div>

              <input
                type="text"
                value={notes[req.id] ?? req.admin_notes ?? ""}
                onChange={(e) =>
                  setNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                }
                placeholder="Admin resolution notes..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleUpdate(req.id, "in_progress")}
                  className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-xs font-semibold"
                >
                  In Progress
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleUpdate(req.id, "resolved")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  Resolve
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleUpdate(req.id, "closed")}
                  className="px-3 py-1.5 rounded-lg bg-muted text-foreground text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
