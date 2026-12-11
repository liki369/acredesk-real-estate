"use client";

import React, { useState, useTransition } from "react";
import { resolvePropertyReportAction } from "@/app/actions/moderation";

export interface ReportAdminRow {
  id: string;
  property_id: string;
  reason: string;
  details: string | null;
  status: string;
  resolution_notes: string | null;
  created_at: string;
  property?: { id: string; title: string; status: string } | null;
}

export function ReportsClient({ initialReports }: { initialReports: ReportAdminRow[] }) {
  const [reports, setReports] = useState<ReportAdminRow[]>(initialReports);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const handleResolve = (
    reportId: string,
    status: "under_review" | "resolved" | "dismissed"
  ) => {
    setFeedback(null);
    const resolutionNotes = notes[reportId] ?? "";
    startTransition(async () => {
      const res = await resolvePropertyReportAction(reportId, status, resolutionNotes);
      if (res.success) {
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? { ...r, status, resolution_notes: resolutionNotes }
              : r
          )
        );
        setFeedback({ type: "success", message: `Report updated to "${status}".` });
      } else {
        setFeedback({ type: "error", message: res.error || "Failed to update report." });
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

      {reports.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-sm text-muted-foreground">
          No property reports submitted.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <div key={rep.id} className="bg-card border border-border rounded-xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-foreground">
                    {rep.property?.title ?? rep.property_id}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Reason: <span className="capitalize">{rep.reason.replace("_", " ")}</span> ·{" "}
                    {new Date(rep.created_at).toLocaleString("en-IN")}
                  </p>
                  {rep.details && (
                    <p className="text-xs text-foreground mt-1">{rep.details}</p>
                  )}
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-muted font-medium capitalize">
                  {rep.status.replace("_", " ")}
                </span>
              </div>

              <input
                type="text"
                value={notes[rep.id] ?? rep.resolution_notes ?? ""}
                onChange={(e) =>
                  setNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                }
                placeholder="Resolution notes..."
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResolve(rep.id, "under_review")}
                  className="px-3 py-1.5 rounded-lg border border-border hover:bg-muted text-xs font-semibold"
                >
                  Mark Under Review
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResolve(rep.id, "resolved")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Resolve
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResolve(rep.id, "dismissed")}
                  className="px-3 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
