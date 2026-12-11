"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, KeyRound, CheckCircle2, Eye, EyeOff, Mail, ShieldAlert } from "lucide-react";
import { requestPasswordReset, updateUserPassword } from "@/app/actions/auth";

function PublicForgotPasswordContent() {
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

    const res = await requestPasswordReset(email, false);
    setLoading(false);

    if (res?.error) {
      setError(res.error);
    } else if (res?.success) {
      setRequestSentMessage(
        res.message || "If an account exists for that email, a password reset link has been sent."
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
      <div className="hidden lg:flex w-1/2 bg-forest relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-t from-charcoal/90 via-forest/40 to-charcoal/30 z-10" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&q=80"
          alt="AcreDesk Architecture"
          className="object-cover w-full h-full opacity-70"
        />
        <Link href="/" className="absolute top-8 left-8 z-20 flex items-center gap-2.5">
          <div className="w-8 h-8 bg-gold rounded-md flex items-center justify-center relative">
            <div className="w-4 h-4 border-[2.5px] border-charcoal rounded-[3px] absolute top-1.5 left-1.5 border-r-0 border-b-0" />
            <div className="w-4 h-4 border-[2.5px] border-charcoal rounded-[3px] absolute bottom-1.5 right-1.5 border-l-0 border-t-0" />
            <div className="w-1.5 h-1.5 bg-charcoal absolute rounded-[1px]" />
          </div>
          <div className="font-serif font-semibold text-xl tracking-tight text-ivory">
            Acre<span className="text-gold">Desk</span>
          </div>
        </Link>
      </div>

      {/* Right - Form Container */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-14 lg:px-20 py-12 bg-background">
        <div className="w-full max-w-md mx-auto bg-card border border-border rounded-2xl p-8 shadow-sm">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sign In</span>
          </Link>

          <div className="mb-6">
            <h2 className="font-serif text-3xl font-semibold tracking-tight text-foreground mb-2">
              {isResetMode ? "Set New Password" : "Reset Password"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isResetMode
                ? "Create a new password for your AcreDesk member account."
                : "Enter your registered email address to receive a secure password reset link."}
            </p>
          </div>

          {error && (
            <div className="bg-destructive/10 border border-destructive/30 text-destructive p-3 rounded-lg mb-5 text-sm flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMessage ? (
            <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 p-6 rounded-xl space-y-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="font-bold text-foreground text-base">Password Updated!</h3>
                  <p className="text-xs text-muted-foreground">{successMessage}</p>
                </div>
              </div>
              <Link
                href="/login"
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg transition-all flex items-center justify-center gap-2 text-sm"
              >
                <span>Proceed to Sign In</span>
              </Link>
            </div>
          ) : requestSentMessage ? (
            <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 p-6 rounded-xl space-y-4">
              <div className="flex items-center gap-3">
                <Mail className="w-6 h-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <h3 className="font-bold text-foreground text-base">Check Your Email</h3>
                  <p className="text-xs text-muted-foreground">{requestSentMessage}</p>
                </div>
              </div>
              <Link
                href="/login"
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg transition-all flex items-center justify-center gap-2 text-sm"
              >
                <span>Return to Sign In</span>
              </Link>
            </div>
          ) : isResetMode ? (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-foreground">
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
                <label className="block text-sm font-medium mb-1.5 text-foreground">
                  Confirm New Password
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg mt-2 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                <span>{loading ? "Updating Password..." : "Set New Password"}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-foreground">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg mt-2 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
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

export default function PublicForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex w-full bg-background" />}>
      <PublicForgotPasswordContent />
    </Suspense>
  );
}
