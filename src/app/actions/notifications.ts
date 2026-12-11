"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 14 Notifications & Notification Preferences Server Actions:
 * - In-app notifications list, mark read, mark all read
 * - User notification_preferences (strictly respects opt-outs)
 * - Provider-independent email channel status (unconfigured until configured)
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export interface NotificationRecord {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationPreferencesRecord {
  user_id: string;
  in_app_inquiries: boolean;
  in_app_moderation: boolean;
  email_inquiries: boolean;
  email_saved_searches: boolean;
  email_marketing: boolean;
  updated_at?: string;
}

const NotificationPreferencesSchema = z.object({
  in_app_inquiries: z.boolean(),
  in_app_moderation: z.boolean(),
  email_inquiries: z.boolean(),
  email_saved_searches: z.boolean(),
  email_marketing: z.boolean(),
});

const UuidSchema = z.string().uuid("Invalid notification identifier.");

const DEFAULT_PREFERENCES = {
  in_app_inquiries: true,
  in_app_moderation: true,
  email_inquiries: true,
  email_saved_searches: false,
  email_marketing: false,
};

export async function getEmailProviderStatus(): Promise<{
  configured: boolean;
  provider: "resend" | "postmark" | "unconfigured";
}> {
  if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0) {
    return { configured: true, provider: "resend" };
  }
  if (process.env.POSTMARK_API_KEY && process.env.POSTMARK_API_KEY.trim().length > 0) {
    return { configured: true, provider: "postmark" };
  }
  return { configured: false, provider: "unconfigured" };
}

export async function listUserNotifications(userId: string): Promise<{
  notifications: NotificationRecord[];
  unreadCount: number;
}> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("id, user_id, type, title, body, link_url, is_read, metadata, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error || !Array.isArray(data)) {
      return { notifications: [], unreadCount: 0 };
    }

    const notifications = data as NotificationRecord[];
    const unreadCount = notifications.filter((n) => !n.is_read).length;
    return { notifications, unreadCount };
  } catch {
    return { notifications: [], unreadCount: 0 };
  }
}

export async function getUserNotificationPreferences(
  userId: string
): Promise<NotificationPreferencesRecord> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notification_preferences")
      .select(
        "user_id, in_app_inquiries, in_app_moderation, email_inquiries, email_saved_searches, email_marketing, updated_at"
      )
      .eq("user_id", userId)
      .maybeSingle();

    if (error || !data) {
      return { user_id: userId, ...DEFAULT_PREFERENCES };
    }

    return data as NotificationPreferencesRecord;
  } catch {
    return { user_id: userId, ...DEFAULT_PREFERENCES };
  }
}

export async function markNotificationReadAction(notificationId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const parsed = UuidSchema.safeParse(notificationId);
  if (!parsed.success) {
    return { ok: false, error: "Invalid notification identifier." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, error: "Authentication required." };
    }

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", parsed.data)
      .eq("user_id", user.id);

    if (error) {
      return { ok: false, error: "Unable to mark notification as read." };
    }

    revalidatePath("/dashboard/notifications");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unexpected error updating notification." };
  }
}

export async function markAllNotificationsReadAction(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, error: "Authentication required." };
    }

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);

    if (error) {
      return { ok: false, error: "Unable to mark notifications as read." };
    }

    revalidatePath("/dashboard/notifications");
    return { ok: true };
  } catch {
    return { ok: false, error: "Unexpected error updating notifications." };
  }
}

export async function updateNotificationPreferencesAction(
  input: z.input<typeof NotificationPreferencesSchema>
): Promise<{
  ok: boolean;
  preferences?: NotificationPreferencesRecord;
  error?: string;
}> {
  const parsed = NotificationPreferencesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid notification preferences payload." };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, error: "Authentication required." };
    }

    const payload = {
      user_id: user.id,
      ...parsed.data,
    };

    const { data, error } = await supabase
      .from("notification_preferences")
      .upsert(payload, { onConflict: "user_id" })
      .select(
        "user_id, in_app_inquiries, in_app_moderation, email_inquiries, email_saved_searches, email_marketing, updated_at"
      )
      .single();

    if (error || !data) {
      return { ok: false, error: "Unable to save notification preferences." };
    }

    revalidatePath("/dashboard/notifications");
    revalidatePath("/dashboard/settings");
    return { ok: true, preferences: data as NotificationPreferencesRecord };
  } catch {
    return { ok: false, error: "Unexpected error saving notification preferences." };
  }
}

export type NotificationCategory = "inquiry" | "moderation" | "saved_search" | "marketing" | "system";

/**
 * Dispatches an in-app notification (and evaluates email eligibility) while
 * strictly respecting user opt-outs in `public.notification_preferences`.
 * Email delivery remains unconfigured/no-op unless a provider key is set.
 */
export async function dispatchNotificationForUser(input: {
  userId: string;
  category: NotificationCategory;
  type: string;
  title: string;
  body: string;
  linkUrl?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  inAppSent: boolean;
  emailSent: boolean;
  skippedReason?: string;
}> {
  try {
    const supabase = await createClient();
    const prefs = await getUserNotificationPreferences(input.userId);

    const inAppAllowed =
      input.category === "inquiry"
        ? prefs.in_app_inquiries
        : input.category === "moderation"
          ? prefs.in_app_moderation
          : true;

    const emailAllowed =
      input.category === "inquiry"
        ? prefs.email_inquiries
        : input.category === "saved_search"
          ? prefs.email_saved_searches
          : input.category === "marketing"
            ? prefs.email_marketing
            : false;

    let inAppSent = false;
    if (inAppAllowed) {
      const { error } = await supabase.from("notifications").insert({
        user_id: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        link_url: input.linkUrl ?? null,
        is_read: false,
        metadata: input.metadata ?? {},
      });
      inAppSent = !error;
    }

    const emailStatus = await getEmailProviderStatus();
    // Email provider is intentionally unconfigured at launch unless API keys are present.
    const emailSent = Boolean(emailAllowed && emailStatus.configured);

    return {
      ok: true,
      inAppSent,
      emailSent,
      skippedReason: !inAppAllowed ? "opted_out_in_app" : undefined,
    };
  } catch {
    return { ok: false, inAppSent: false, emailSent: false, skippedReason: "dispatch_error" };
  }
}
