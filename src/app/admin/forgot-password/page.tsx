"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Lock, ArrowLeft, KeyRound, CheckCircle2, Eye, EyeOff, Mail, ShieldAlert } from "lucide-react";
import { requestPasswordReset, updateUserPassword } from "@/app/actions/auth";

function AdminForgotPasswordContent() {
  const searchParams = useSearchParams();
  const isResetMode = searchParams.get("mode") === "reset";

  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [requestSentMessage, setRequestSentMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setRequestSentMessage("");
    setLoading(true);

    const res = await requestPasswordReset(email, true);
    setLoading(false);

    if (res?.error) {
      setError(res.error);
    } else if (res?.success) {
      setRequestSentMessage(
        res.message || "If an admin account exists for that email, a password reset link has been sent."
      );
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const res = await updateUserPassword(newPassword);
    setLoading(false);

    if (res?.error) {
      setError(res.error);
    } else if (res?.success) {
      setSuccessMessage(res.message || "Password updated successfully!");
    }
  };

  return (
    <div className="min-h-screen flex w-full bg-background text-foreground">
      {/* Left - Visual Banner */}
      <div className="hidden lg:flex w-1/2 bg-slate-950 relative border-r border-border flex-col justify-between p-12">
        <div className="absolute inset-0 bg-gradient-to-tr from-primary/10 via-transparent to-emerald-500/5 z-0" />

        {/* Top Brand Logo */}
        <div className="relative z-10 flex items-center gap-2.5">
          <div className="w-9 h-9 bg-primary rounded-lg flex items-center justify-center relative shadow-lg shadow-primary/30">
            <div className="w-4 h-4 border-[2.5px] border-background rounded-[3px] absolute top-1.5 left-1.5 border-r-0 border-b-0" />
            <div className="w-4 h-4 border-[2.5px] border-background rounded-[3px] absolute bottom-1.5 right-1.5 border-l-0 border-t-0" />
            <div className="w-1.5 h-1.5 bg-background absolute rounded-[1px]" />
          </div>
          <div className="font-bold text-2xl tracking-tight text-white">
            Acre<span className="text-primary">Desk</span>
          </div>
        </div>

        {/* Middle Feature Hero */}
        <div className="relative z-10 max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold uppercase tracking-wider">
            <KeyRound className="w-3.5 h-3.5" />
            Security Credentials Recovery
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white leading-tight">
            Reset CRM Admin Password via Email Verification
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Request a secure single-use recovery link sent to your registered administrator email address.
          </p>
        </div>

        {/* Bottom Notice */}
        <div className="relative z-10 text-xs text-slate-500 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 text-primary" />
          <span>Encrypted 256-bit SSL Admin Recovery Protocol</span>
        </div>
      </div>

      {/* Right - Form Container */}
      <div className="flex-1 flex flex-col justify-center px-8 sm:px-16 lg:px-24 bg-card/40">
        <div className="w-full max-w-md mx-auto">
          <Link
            href="/admin/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-white mb-8 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to CRM Sign In</span>
          </Link>

          <div className="mb-6">
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-primary/10 border border-primary/20 text-primary text-[11px] font-bold uppercase tracking-wider mb-3">
              CRM Admin Password Reset
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white mb-2">
              {isResetMode ? "Set New Admin Password" : "Forgot Password"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isResetMode
                ? "Create a new password for your CRM Administrator account."
                : "Enter your registered CRM email address to receive a password reset link."}
            </p>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-xl mb-6 text-xs font-medium leading-relaxed flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMessage ? (
            <div className="bg-emerald-500/10 border border-emerald-500/50 text-emerald-400 p-6 rounded-2xl space-y-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 flex-shrink-0 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-white text-base">Password Updated!</h3>
                  <p className="text-xs text-emerald-300">{successMessage}</p>
                </div>
              </div>
              <Link
                href="/admin/login"
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 text-sm"
              >
                <span>Proceed to CRM Sign In</span>
              </Link>
            </div>
          ) : requestSentMessage ? (
            <div className="bg-emerald-500/10 border border-emerald-500/50 text-emerald-400 p-6 rounded-2xl space-y-4">
              <div className="flex items-center gap-3">
                <Mail className="w-6 h-6 flex-shrink-0 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-white text-base">Check Your Email</h3>
                  <p className="text-xs text-emerald-300">{requestSentMessage}</p>
                </div>
              </div>
              <Link
                href="/admin/login"
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 text-sm"
              >
                <span>Return to CRM Sign In</span>
              </Link>
            </div>
          ) : isResetMode ? (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  New Password (Min 6 characters)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full bg-background border border-border rounded-xl p-3 pr-10 text-sm text-foreground focus:outline-none focus:border-primary transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full bg-background border border-border rounded-xl p-3 text-sm text-foreground focus:outline-none focus:border-primary transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3.5 rounded-xl transition-all shadow-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                <span>{loading ? "Updating Password..." : "Set New Password & Update Account"}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                  Registered Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@acredesk.com"
                  className="w-full bg-background border border-border rounded-xl p-3 text-sm text-foreground focus:outline-none focus:border-primary transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-primary/20 mt-2 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Mail className="w-4 h-4" />
                <span>{loading ? "Sending Reset Link..." : "Send Password Reset Link"}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex w-full bg-background" />}>
      <AdminForgotPasswordContent />
    </Suspense>
  );
}
