"use client";

import { useState, useActionState, Suspense } from "react";
import { loginUser } from "@/app/actions/auth";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";

function LoginForm() {
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const nextParam = searchParams.get("next") ?? "/dashboard";
  const [showPassword, setShowPassword] = useState(false);

  const [state, formAction] = useActionState(loginUser, null);

  return (
    <div className="min-h-screen flex w-full bg-background text-foreground">
      {/* Left - Editorial Architectural Visual */}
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

        <div className="absolute bottom-12 left-10 right-10 z-20 text-ivory space-y-3">
          <p className="text-xs uppercase tracking-[0.18em] text-gold font-semibold">
            Unified Member Portal
          </p>
          <h1 className="font-serif text-3xl leading-tight font-semibold">
            Find a place. List your property. Make your next move.
          </h1>
          <p className="text-sm text-ivory/80 max-w-md">
            One account to save verified properties, track enquiries, and publish listings across India.
          </p>
        </div>
      </div>

      {/* Right - Form */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-14 lg:px-20 py-12 bg-background">
        <div className="w-full max-w-md mx-auto bg-card border border-border rounded-2xl p-8 shadow-sm">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-1">
              Member Sign In
            </p>
            <h2 className="font-serif text-3xl font-semibold tracking-tight text-foreground mb-2">
              Welcome back
            </h2>
            <p className="text-sm text-muted-foreground">
              Sign in to access your AcreDesk buyer &amp; seller dashboard.
            </p>
          </div>

          {errorParam && (
            <div className="bg-destructive/10 border border-destructive/30 text-destructive p-3 rounded-lg mb-5 text-sm">
              {errorParam === "AuthenticationRequired"
                ? "Please sign in to access your member dashboard."
                : errorParam === "AccessDenied"
                ? "Your account could not be verified for this portal."
                : errorParam === "AuthCallbackFailed"
                ? "Authentication link expired or could not be verified. Please try again."
                : errorParam}
            </div>
          )}

          {state?.error && (
            <div className="bg-destructive/10 border border-destructive/30 text-destructive p-3 rounded-lg mb-5 text-sm">
              {state.error}
            </div>
          )}

          <form action={formAction as unknown as string} className="space-y-4">
            <input type="hidden" name="next" value={nextParam} />
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium mb-1.5 text-foreground">
                Email Address
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                placeholder="you@example.com"
                className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-sm font-medium text-foreground">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-primary hover:underline font-medium"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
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

            <button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg mt-2 transition-colors flex items-center justify-center gap-2"
            >
              <span>Sign In to Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-sm text-center text-muted-foreground mt-6">
            New to AcreDesk?{" "}
            <Link href="/signup" className="text-primary hover:underline font-semibold">
              Create a free account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex w-full bg-background" />}>
      <LoginForm />
    </Suspense>
  );
}
