"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldAlert, FileText } from "lucide-react";
import { updatePasswordFromSettings } from "@/app/actions/profile";

export function SettingsPanel({
  email,
  role,
  userId,
}: {
  email: string;
  role: string;
  userId: string;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const res = await updatePasswordFromSettings({ newPassword, confirmPassword });
    setSaving(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setNewPassword("");
    setConfirmPassword("");
    setSuccess(res.message || "Password updated successfully.");
  };

  return (
    <div className="space-y-6">
      {/* Account Summary */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
        <div className="border-b border-border pb-3">
          <h2 className="font-serif text-xl font-semibold text-foreground">Account Summary</h2>
          <p className="text-xs text-muted-foreground">
            Your core authentication details and unified member role.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="p-3.5 rounded-lg bg-background border border-border">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              Registered Email
            </span>
            <span className="font-medium text-foreground break-all">{email}</span>
          </div>

          <div className="p-3.5 rounded-lg bg-background border border-border">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              Account Role
            </span>
            <span className="font-medium text-foreground">
              {role === "superadmin" ? "Superadmin" : "Member (Buyer & Seller)"}
            </span>
          </div>

          <div className="p-3.5 rounded-lg bg-background border border-border">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              Member ID
            </span>
            <span className="font-mono text-xs text-muted-foreground break-all">{userId}</span>
          </div>
        </div>
      </div>

      {/* Password Update */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-5">
        <div className="border-b border-border pb-3">
          <h2 className="font-serif text-xl font-semibold text-foreground">Security &amp; Password</h2>
          <p className="text-xs text-muted-foreground">
            Update your AcreDesk password securely via Supabase Auth.
          </p>
        </div>

        {error && (
          <div className="bg-destructive/10 border border-destructive/30 text-destructive p-3 rounded-lg text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 p-3 rounded-lg text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
          <div>
            <label htmlFor="settings-new-password" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              New Password
            </label>
            <div className="relative">
              <input
                id="settings-new-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 pr-10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="settings-confirm-password" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Confirm New Password
            </label>
            <input
              id="settings-confirm-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Updating...</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4 text-gold" />
                <span>Update Password</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Privacy & Data Rights */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-secondary text-foreground shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-foreground text-base">Privacy &amp; Data Rights</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review how AcreDesk protects your private documents, contact details, and marketplace activity.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/privacy"
            className="px-3.5 py-2 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-semibold text-foreground transition-colors"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className="px-3.5 py-2 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-semibold text-foreground transition-colors"
          >
            Terms of Service
          </Link>
          <Link
            href="/legal"
            className="px-3.5 py-2 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-semibold text-foreground transition-colors"
          >
            Legal Centre
          </Link>
        </div>
      </div>
    </div>
  );
}
