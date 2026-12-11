"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Client workspace for In-App Notifications & Preferences (/dashboard/notifications).
 */

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Check, Mail, SlidersHorizontal } from "lucide-react";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
  updateNotificationPreferencesAction,
  type NotificationPreferencesRecord,
  type NotificationRecord,
} from "@/app/actions/notifications";

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NotificationsClient({
  initialNotifications,
  initialPreferences,
  emailProviderConfigured,
}: {
  initialNotifications: NotificationRecord[];
  initialPreferences: NotificationPreferencesRecord;
  emailProviderConfigured: boolean;
}) {
  const [notifications, setNotifications] = useState<NotificationRecord[]>(initialNotifications);
  const [prefs, setPrefs] = useState<NotificationPreferencesRecord>(initialPreferences);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(
    null
  );
  const [isPending, startTransition] = useTransition();

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    startTransition(async () => {
      const res = await markNotificationReadAction(id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error || "Could not mark notification read." });
      }
    });
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    startTransition(async () => {
      const res = await markAllNotificationsReadAction();
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error || "Could not mark all read." });
      }
    });
  };

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateNotificationPreferencesAction({
        in_app_inquiries: prefs.in_app_inquiries,
        in_app_moderation: prefs.in_app_moderation,
        email_inquiries: prefs.email_inquiries,
        email_saved_searches: prefs.email_saved_searches,
        email_marketing: prefs.email_marketing,
      });

      if (res.ok && res.preferences) {
        setPrefs(res.preferences);
        setFeedback({ type: "success", message: "Notification preferences saved." });
      } else {
        setFeedback({ type: "error", message: res.error || "Unable to save preferences." });
      }
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground mb-1">
            Account &amp; Alerts
          </p>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            In-app enquiry and moderation alerts ({unreadCount} unread).
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            disabled={isPending}
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card hover:bg-secondary text-sm font-medium text-foreground transition-colors self-start sm:self-auto"
          >
            <CheckCheck className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A]" />
            <span>Mark All Read</span>
          </button>
        )}
      </div>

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Notifications Feed */}
        <section className="lg:col-span-7 space-y-4">
          <h2 className="font-serif text-xl font-semibold text-foreground flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
            <span>Recent Alerts</span>
          </h2>

          {notifications.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-2">
              <p className="font-medium text-foreground">You&apos;re all caught up</p>
              <p className="text-sm text-muted-foreground">
                New buyer enquiries, seller replies, and listing moderation updates will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    item.is_read
                      ? "border-border bg-card"
                      : "border-[#14251D]/40 dark:border-[#D8B66A]/40 bg-secondary/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {!item.is_read && (
                          <span className="w-2 h-2 rounded-full bg-[#14251D] dark:bg-[#D8B66A]" />
                        )}
                        <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                      </div>
                      <p className="text-sm text-muted-foreground leading-relaxed">{item.body}</p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
                        <span>{formatTimestamp(item.created_at)}</span>
                        {item.link_url && (
                          <Link
                            href={item.link_url}
                            className="font-medium text-[#14251D] dark:text-[#D8B66A] hover:underline"
                          >
                            Open &rarr;
                          </Link>
                        )}
                      </div>
                    </div>

                    {!item.is_read && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleMarkRead(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark read</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Preferences Panel */}
        <section className="lg:col-span-5">
          <form
            onSubmit={handleSavePrefs}
            className="rounded-2xl border border-border bg-card p-6 space-y-5"
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Notification Preferences
              </h2>
            </div>

            <div className="space-y-3 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                In-App Alerts
              </p>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-medium text-foreground block">Enquiry &amp; Message Alerts</span>
                  <span className="text-xs text-muted-foreground">
                    New buyer enquiries, replies, and site-visit updates.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.in_app_inquiries}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, in_app_inquiries: e.target.checked }))
                  }
                  className="mt-1 rounded border-border"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-medium text-foreground block">
                    Moderation &amp; Verification Updates
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Listing approvals, rejections, and verification check results.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.in_app_moderation}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, in_app_moderation: e.target.checked }))
                  }
                  className="mt-1 rounded border-border"
                />
              </label>
            </div>

            <div className="border-t border-border pt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Email Delivery
                </p>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-secondary text-[11px] font-medium text-secondary-foreground">
                  <Mail className="w-3 h-3" />
                  {emailProviderConfigured ? "Configured" : "Standby (Unconfigured)"}
                </span>
              </div>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-medium text-foreground block">Email Enquiry Alerts</span>
                  <span className="text-xs text-muted-foreground">
                    Receive email notifications for incoming enquiries.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.email_inquiries}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, email_inquiries: e.target.checked }))
                  }
                  className="mt-1 rounded border-border"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-medium text-foreground block">Saved Search Alerts</span>
                  <span className="text-xs text-muted-foreground">
                    Opt in to email digests for matching newly published properties.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.email_saved_searches}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, email_saved_searches: e.target.checked }))
                  }
                  className="mt-1 rounded border-border"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <span className="font-medium text-foreground block">Product &amp; Market Updates</span>
                  <span className="text-xs text-muted-foreground">
                    Occasional AcreDesk feature announcements (opt-in only).
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.email_marketing}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, email_marketing: e.target.checked }))
                  }
                  className="mt-1 rounded border-border"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="w-full py-2.5 rounded-lg bg-[#14251D] text-[#F5F1E8] hover:bg-[#14251D]/90 dark:bg-[#D8B66A] dark:text-[#101714] text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {isPending ? "Saving..." : "Save Preferences"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
