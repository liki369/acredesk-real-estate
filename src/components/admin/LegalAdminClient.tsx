"use client";

import React, { useState, useTransition } from "react";
import { adminPublishLegalDocAction } from "@/app/actions/moderation";

export interface LegalDocRow {
  id: string;
  slug: string;
  title: string;
  version: string;
  content_md: string;
  is_published: boolean;
  published_at: string | null;
}

export function LegalAdminClient({ initialDocs }: { initialDocs: LegalDocRow[] }) {
  const [docs, setDocs] = useState<LegalDocRow[]>(initialDocs);
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [version, setVersion] = useState("1.0");
  const [contentMd, setContentMd] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await adminPublishLegalDocAction({
        slug,
        title,
        version,
        content_md: contentMd,
        is_published: isPublished,
      });
      if (res.success) {
        setFeedback({ type: "success", message: `Saved legal document "${slug}".` });
        setDocs((prev) => {
          const exists = prev.some((d) => d.slug === slug);
          if (exists) {
            return prev.map((d) =>
              d.slug === slug
                ? { ...d, title, version, content_md: contentMd, is_published: isPublished }
                : d
            );
          }
          return [
            {
              id: res.docId ?? slug,
              slug,
              title,
              version,
              content_md: contentMd,
              is_published: isPublished,
              published_at: isPublished ? new Date().toISOString() : null,
            },
            ...prev,
          ];
        });
      } else {
        setFeedback({ type: "error", message: res.error || "Failed to save document." });
      }
    });
  };

  return (
    <div className="space-y-6">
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

      <form onSubmit={handleSave} className="bg-card border border-border rounded-xl p-5 space-y-3">
        <h2 className="text-base font-semibold text-foreground">Create / Update Legal Document</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Slug (e.g. terms-of-service)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <input
            type="text"
            required
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
          <input
            type="text"
            required
            placeholder="Version (e.g. 1.0)"
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </div>
        <textarea
          required
          rows={4}
          placeholder="Markdown content..."
          value={contentMd}
          onChange={(e) => setContentMd(e.target.value)}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
        />
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
            />
            Published
          </label>
          <button
            type="submit"
            disabled={isPending}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
          >
            Save &amp; Log Audit
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {docs.map((doc) => (
          <div key={doc.id} className="bg-card border border-border rounded-xl p-4 flex items-center justify-between">
            <div>
              <div className="font-semibold text-foreground">{doc.title}</div>
              <div className="text-xs text-muted-foreground">
                /{doc.slug} · v{doc.version}
              </div>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-muted font-medium">
              {doc.is_published ? "Published" : "Draft"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
