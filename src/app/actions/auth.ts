"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Proprietary Authentication & Session Management Module.
 * Unauthorized copying, distribution, or reverse engineering is strictly prohibited.
 */

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

export type AuthActionState = {
  error?: string;
  success?: boolean;
  message?: string;
} | null;

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const SignupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  phone_number: z.string().min(10),
  display_name: z.string().trim().max(80).optional(),
});

const EmailSchema = z.string().email("Please enter a valid email address.");

function sanitizeMemberNextPath(nextParam: FormDataEntryValue | string | null): string {
  if (typeof nextParam !== "string") return "/dashboard";
  const trimmed = nextParam.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.startsWith("/admin")
  ) {
    return "/dashboard";
  }
  return trimmed;
}

// --- PUBLIC USER SIGN IN ---
export async function loginUser(_prevState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const supabase = await createClient();
  const rawData = Object.fromEntries(formData.entries());

  const validated = LoginSchema.safeParse(rawData);
  if (!validated.success) return { error: "Invalid email or password format" };

  const email = validated.data.email.toLowerCase().trim();
  const password = validated.data.password;

  const { data: authData, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !authData?.user) {
    return { error: error?.message || "Invalid email or password." };
  }

  // Verify role after authentication to prevent pre-auth account/role enumeration
  const supabaseAdmin = await createAdminClient();
  const { data: adminCheck } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (adminCheck && adminCheck.role === "superadmin") {
    await supabase.auth.signOut();
    return {
      error: "This email is registered for the CRM Dashboard. Please use the CRM Sign In portal at /admin/login.",
    };
  }

  const nextPath = sanitizeMemberNextPath(formData.get("next"));
  redirect(nextPath);
}

// --- PUBLIC USER SIGN UP ---
export async function signupUser(_prevState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const supabase = await createClient();
  const rawData = Object.fromEntries(formData.entries());

  const validated = SignupSchema.safeParse(rawData);
  if (!validated.success) {
    return { error: "Invalid input fields. Password must be at least 6 characters and 10 digit phone." };
  }

  const email = validated.data.email.toLowerCase().trim();
  const password = validated.data.password;
  const phone_number = validated.data.phone_number.trim();
  const displayName = validated.data.display_name?.trim() || "";

  const supabaseAdmin = await createAdminClient();

  // Check if this email already exists in public.users
  const { data: existingUser } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("email", email)
    .maybeSingle();

  if (existingUser) {
    if (existingUser.role === "superadmin") {
      return {
        error: "This email is registered for the CRM Dashboard and cannot be used for the public user portal.",
      };
    }
    return { error: "An account with this email already exists. Please sign in instead." };
  }

  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { phone_number, role: "client" },
    },
  });

  if (signUpError) {
    const msg = signUpError.message.toLowerCase();
    if (msg.includes("already registered") || msg.includes("already exists")) {
      return { error: "An account with this email already exists. Please sign in instead." };
    }
    return { error: signUpError.message || "Failed to create user account." };
  }

  // When email confirmation is enabled, Supabase returns an obfuscated user with empty identities for existing emails
  if (
    !signUpData.user ||
    (Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0)
  ) {
    return { error: "An account with this email already exists. Please sign in instead." };
  }

  // Register in users table as dealer (default role enum in DB for standard accounts)
  const { error: dbErr } = await supabaseAdmin.from("users").upsert({
    id: signUpData.user.id,
    email,
    role: "dealer",
    phone_number,
  });

  if (dbErr) {
    return { error: "Database error creating user profile: " + dbErr.message };
  }

  if (displayName) {
    try {
      await supabaseAdmin
        .from("profiles")
        .upsert({ id: signUpData.user.id, display_name: displayName });
    } catch {
      // Non-fatal if profiles table is not yet migrated in an environment
    }
  }

  // Grant one-time lifetime free_first_listing entitlement idempotently on signup
  try {
    await supabaseAdmin
      .from("listing_entitlements")
      .upsert(
        {
          user_id: signUpData.user.id,
          grant_type: "free_first_listing",
          status: "available",
          notes: "Automatic free first listing grant on member signup",
        },
        { onConflict: "user_id,grant_type", ignoreDuplicates: true }
      );
  } catch {
    // Non-fatal if listing_entitlements table is not yet migrated in an environment
  }

  if (signUpData.session) {
    const nextPath = sanitizeMemberNextPath(formData.get("next"));
    redirect(nextPath);
  }

  return {
    success: true,
    message: "Account created! Please check your email to confirm your account before signing in.",
  };
}

// --- CRM ADMIN SIGN IN ---
export async function loginAdmin(_prevState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const supabase = await createClient();
  const rawData = Object.fromEntries(formData.entries());

  const validated = LoginSchema.safeParse(rawData);
  if (!validated.success) return { error: "Invalid email or password format" };

  const email = validated.data.email.toLowerCase().trim();
  const password = validated.data.password;

  const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (authError || !authData?.user) {
    return { error: authError?.message || "Invalid credentials." };
  }

  // Ensure role in users table is superadmin (checked post-auth to avoid enumeration)
  const supabaseAdmin = await createAdminClient();
  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", authData.user.id)
    .single();

  if (!userRecord || userRecord.role !== "superadmin") {
    await supabase.auth.signOut();
    return { error: "Access Denied: This account does not have CRM Admin privileges." };
  }

  redirect("/admin/dashboard");
}

// --- CRM ADMIN SIGN UP (Superadmin-only) ---
export async function signupAdmin(_prevState: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const supabase = await createClient();
  const {
    data: { user: caller },
    error: callerError,
  } = await supabase.auth.getUser();

  if (callerError || !caller) {
    return { error: "Unauthorized: Superadmin authentication is required to create admin accounts." };
  }

  const supabaseAdmin = await createAdminClient();

  const { data: callerRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", caller.id)
    .single();

  if (!callerRecord || callerRecord.role !== "superadmin") {
    return { error: "Forbidden: Only an authenticated superadmin can create admin accounts." };
  }

  const rawData = Object.fromEntries(formData.entries());
  const validated = SignupSchema.safeParse(rawData);
  if (!validated.success) {
    return { error: "Invalid input fields. Password must be at least 6 characters and 10 digit phone." };
  }

  const email = validated.data.email.toLowerCase().trim();
  const password = validated.data.password;
  const phone_number = validated.data.phone_number.trim();

  // Check if this email is already registered in public.users
  const { data: existingUser } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("email", email)
    .maybeSingle();

  if (existingUser) {
    if (existingUser.role !== "superadmin") {
      return {
        error: "This email is registered for the public user portal and cannot be used for CRM Dashboard access.",
      };
    }
    return { error: "An admin account with this email already exists." };
  }

  const { data: newUser, error: createErr } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { phone_number, role: "admin" },
  });

  if (createErr || !newUser?.user) {
    const msg = createErr?.message?.toLowerCase() || "";
    if (msg.includes("already registered") || msg.includes("already exists")) {
      return { error: "An account with this email already exists." };
    }
    return { error: createErr?.message || "Failed to create CRM admin account." };
  }

  // Register in users table as superadmin
  const { error: dbErr } = await supabaseAdmin.from("users").upsert({
    id: newUser.user.id,
    email,
    role: "superadmin",
    phone_number,
  });

  if (dbErr) {
    return { error: "Database error creating admin profile: " + dbErr.message };
  }

  return {
    success: true,
    message: `CRM Admin account created for ${email}.`,
  };
}

export async function logoutUser() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function logoutAdmin() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

// --- SECURE PASSWORD RECOVERY ---
export async function requestPasswordReset(email: string, isAdminPortal: boolean): Promise<AuthActionState> {
  const cleanEmail = email?.trim().toLowerCase() || "";
  const validated = EmailSchema.safeParse(cleanEmail);
  if (!validated.success) {
    return { error: "Please enter a valid registered email address." };
  }

  const supabase = await createClient();
  const supabaseAdmin = await createAdminClient();

  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("email", cleanEmail)
    .maybeSingle();

  if (userRecord) {
    if (isAdminPortal && userRecord.role !== "superadmin") {
      return {
        error: "This account is registered for the Public Portal. Please use the public user forgot password page at /forgot-password.",
      };
    }
    if (!isAdminPortal && userRecord.role === "superadmin") {
      return {
        error: "This account is a CRM Admin account. Please use the CRM Admin forgot password page at /admin/forgot-password.",
      };
    }
  }

  const headersList = await headers();
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  const rawHost = (headersList.get("x-forwarded-host") || headersList.get("host") || "").trim();
  const safeHost = /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost) ? rawHost : "";
  const rawProto = (headersList.get("x-forwarded-proto") || "https").trim().toLowerCase();
  const safeProto = rawProto === "http" ? "http" : "https";
  const origin = configuredSiteUrl || (safeHost ? `${safeProto}://${safeHost}` : "http://localhost:3000");

  const nextPath = isAdminPortal ? "/admin/forgot-password?mode=reset" : "/forgot-password?mode=reset";
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });

  if (error) {
    return { error: error.message || "Failed to send password reset email." };
  }

  return {
    success: true,
    message: "If an account exists for that email, a password reset link has been sent. Please check your inbox.",
  };
}

export async function updateUserPassword(newPassword: string): Promise<AuthActionState> {
  if (!newPassword || newPassword.length < 6) {
    return { error: "Password must be at least 6 characters long." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: "Your password reset session is invalid or has expired. Please request a new reset link.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    return { error: "Failed to update password: " + error.message };
  }

  return {
    success: true,
    message: "Password updated successfully! You can now log in with your new password.",
  };
}
