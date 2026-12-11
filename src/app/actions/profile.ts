"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ProfileVisibilitySettings } from "@/types/marketplace";

const RESERVED_USERNAMES = new Set([
  "admin",
  "api",
  "auth",
  "dashboard",
  "explore",
  "login",
  "signup",
  "pricing",
  "about",
  "privacy",
  "terms",
  "legal",
  "properties",
  "seller",
  "saved",
]);

const optionalText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalPhone = z
  .string()
  .trim()
  .max(25)
  .optional()
  .nullable()
  .refine((v) => !v || /^[+\d\s()-]{7,25}$/.test(v), {
    message: "Please enter a valid phone number (7–25 digits/characters).",
  })
  .transform((v) => (v && v.length > 0 ? v : null));

const optionalEmail = z
  .string()
  .trim()
  .max(120)
  .optional()
  .nullable()
  .refine((v) => !v || z.string().email().safeParse(v).success, {
    message: "Please enter a valid public email address.",
  })
  .transform((v) => (v && v.length > 0 ? v.toLowerCase() : null));

const VisibilitySchema = z.object({
  show_phone: z.boolean().default(false),
  show_email: z.boolean().default(false),
  show_whatsapp: z.boolean().default(false),
  show_location: z.boolean().default(true),
  show_sold_history: z.boolean().default(true),
});

const UpdateProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .nullable()
    .refine(
      (v) => !v || /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(v),
      {
        message:
          "Username must be 3–30 characters using lowercase letters, numbers, and hyphens only.",
      }
    )
    .refine((v) => !v || !RESERVED_USERNAMES.has(v), {
      message: "This username is reserved. Please choose another.",
    })
    .transform((v) => (v && v.length > 0 ? v : null)),
  display_name: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(80, "Display name must be 80 characters or fewer."),
  bio: optionalText(600),
  city: optionalText(80),
  state: optionalText(80),
  phone_public: optionalPhone,
  email_public: optionalEmail,
  whatsapp_number: optionalPhone,
  visibility_settings: VisibilitySchema,
});

export type UpdateProfileInput = z.input<typeof UpdateProfileSchema>;

export interface MemberProfileData {
  id: string;
  email: string;
  phone_number: string | null;
  role: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  city: string | null;
  state: string | null;
  phone_public: string | null;
  email_public: string | null;
  whatsapp_number: string | null;
  is_verified_seller: boolean;
  visibility_settings: Required<ProfileVisibilitySettings>;
}

export interface ProfileActionResult<T = unknown> {
  success?: boolean;
  error?: string;
  message?: string;
  data?: T;
}

const DEFAULT_VISIBILITY: Required<ProfileVisibilitySettings> = {
  show_phone: false,
  show_email: false,
  show_whatsapp: false,
  show_location: true,
  show_sold_history: true,
};

export async function getMyProfile(): Promise<ProfileActionResult<MemberProfileData>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: Please sign in to view your profile." };
  }

  const [{ data: userRow }, { data: profileRow, error: profileErr }] = await Promise.all([
    supabase
      .from("users")
      .select("id, email, phone_number, role")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select(
        "id, username, display_name, bio, city, state, phone_public, email_public, whatsapp_number, is_verified_seller, visibility_settings"
      )
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (profileErr && profileErr.code !== "42P01" && profileErr.code !== "PGRST205") {
    return { error: "Unable to load profile details." };
  }

  const rawVis = (profileRow?.visibility_settings ?? {}) as Partial<ProfileVisibilitySettings>;

  return {
    success: true,
    data: {
      id: user.id,
      email: userRow?.email ?? user.email ?? "",
      phone_number: userRow?.phone_number ?? null,
      role: userRow?.role ?? "dealer",
      username: profileRow?.username ?? null,
      display_name: profileRow?.display_name ?? null,
      bio: profileRow?.bio ?? null,
      city: profileRow?.city ?? null,
      state: profileRow?.state ?? null,
      phone_public: profileRow?.phone_public ?? null,
      email_public: profileRow?.email_public ?? null,
      whatsapp_number: profileRow?.whatsapp_number ?? null,
      is_verified_seller: Boolean(profileRow?.is_verified_seller),
      visibility_settings: {
        show_phone: Boolean(rawVis.show_phone ?? DEFAULT_VISIBILITY.show_phone),
        show_email: Boolean(rawVis.show_email ?? DEFAULT_VISIBILITY.show_email),
        show_whatsapp: Boolean(rawVis.show_whatsapp ?? DEFAULT_VISIBILITY.show_whatsapp),
        show_location: rawVis.show_location ?? DEFAULT_VISIBILITY.show_location,
        show_sold_history: rawVis.show_sold_history ?? DEFAULT_VISIBILITY.show_sold_history,
      },
    },
  };
}

function parseProfileInput(raw: UpdateProfileInput | FormData): Record<string, unknown> {
  if (raw instanceof FormData) {
    return {
      username: raw.get("username")?.toString() ?? null,
      display_name: raw.get("display_name")?.toString() ?? "",
      bio: raw.get("bio")?.toString() ?? null,
      city: raw.get("city")?.toString() ?? null,
      state: raw.get("state")?.toString() ?? null,
      phone_public: raw.get("phone_public")?.toString() ?? null,
      email_public: raw.get("email_public")?.toString() ?? null,
      whatsapp_number: raw.get("whatsapp_number")?.toString() ?? null,
      visibility_settings: {
        show_phone: raw.get("show_phone") === "true" || raw.get("show_phone") === "on",
        show_email: raw.get("show_email") === "true" || raw.get("show_email") === "on",
        show_whatsapp: raw.get("show_whatsapp") === "true" || raw.get("show_whatsapp") === "on",
        show_location: raw.get("show_location") === "true" || raw.get("show_location") === "on",
        show_sold_history:
          raw.get("show_sold_history") === "true" || raw.get("show_sold_history") === "on",
      },
    };
  }
  return raw as Record<string, unknown>;
}

export async function updateMyProfile(
  input: UpdateProfileInput | FormData
): Promise<ProfileActionResult<MemberProfileData>> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: You must be signed in to update your profile." };
  }

  const parsedInput = parseProfileInput(input);
  const validated = UpdateProfileSchema.safeParse(parsedInput);
  if (!validated.success) {
    const firstError = validated.error.issues[0]?.message || "Invalid profile fields.";
    return { error: firstError };
  }

  const payload = validated.data;

  // Check username uniqueness against other profiles
  if (payload.username) {
    const { data: existingUsername, error: usernameErr } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", payload.username)
      .neq("id", user.id)
      .maybeSingle();

    if (usernameErr && usernameErr.code !== "42P01" && usernameErr.code !== "PGRST205") {
      return { error: "Unable to verify username availability." };
    }

    if (existingUsername) {
      return { error: "This username is already taken. Please choose another." };
    }
  }

  // Strictly scope update/upsert to user.id; never touch public.users.role
  const { data: updated, error: upsertErr } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        username: payload.username,
        display_name: payload.display_name,
        bio: payload.bio,
        city: payload.city,
        state: payload.state,
        phone_public: payload.phone_public,
        email_public: payload.email_public,
        whatsapp_number: payload.whatsapp_number,
        visibility_settings: payload.visibility_settings,
      },
      { onConflict: "id" }
    )
    .eq("id", user.id)
    .select(
      "id, username, display_name, bio, city, state, phone_public, email_public, whatsapp_number, is_verified_seller, visibility_settings"
    )
    .single();

  if (upsertErr) {
    if (upsertErr.code === "23505") {
      return { error: "This username is already taken. Please choose another." };
    }
    return { error: "Failed to save profile: " + upsertErr.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/profile");
  if (payload.username) {
    revalidatePath(`/seller/${payload.username}`);
  }

  const vis = (updated?.visibility_settings ?? payload.visibility_settings) as Required<ProfileVisibilitySettings>;

  return {
    success: true,
    message: "Your member profile has been updated.",
    data: {
      id: user.id,
      email: user.email ?? "",
      phone_number: null,
      role: "dealer",
      username: updated?.username ?? payload.username,
      display_name: updated?.display_name ?? payload.display_name,
      bio: updated?.bio ?? payload.bio,
      city: updated?.city ?? payload.city,
      state: updated?.state ?? payload.state,
      phone_public: updated?.phone_public ?? payload.phone_public,
      email_public: updated?.email_public ?? payload.email_public,
      whatsapp_number: updated?.whatsapp_number ?? payload.whatsapp_number,
      is_verified_seller: Boolean(updated?.is_verified_seller),
      visibility_settings: vis,
    },
  };
}

const PasswordUpdateSchema = z
  .object({
    newPassword: z.string().min(6, "Password must be at least 6 characters long.").max(128),
    confirmPassword: z.string().min(6, "Please confirm your new password.").max(128),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New password and confirmation do not match.",
    path: ["confirmPassword"],
  });

export async function updatePasswordFromSettings(
  input: { newPassword: string; confirmPassword: string } | FormData
): Promise<ProfileActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: Please sign in again to update your password." };
  }

  const raw =
    input instanceof FormData
      ? {
          newPassword: input.get("newPassword")?.toString() ?? "",
          confirmPassword: input.get("confirmPassword")?.toString() ?? "",
        }
      : input;

  const validated = PasswordUpdateSchema.safeParse(raw);
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message || "Invalid password." };
  }

  const { error } = await supabase.auth.updateUser({
    password: validated.data.newPassword,
  });

  if (error) {
    return { error: "Failed to update password: " + error.message };
  }

  return {
    success: true,
    message: "Password updated successfully.",
  };
}
