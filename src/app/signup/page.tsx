"use client";

import { useState, useActionState, Suspense } from "react";
import { signupUser } from "@/app/actions/auth";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";

function SignupForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") ?? "/dashboard";
  const [showPassword, setShowPassword] = useState(false);
  const [state, formAction] = useActionState(signupUser, null);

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
            One Account, Both Sides
          </p>
          <h1 className="font-serif text-3xl leading-tight font-semibold">
            Buy with clarity. Sell with confidence.
          </h1>
          <p className="text-sm text-ivory/80 max-w-md">
            Create your free AcreDesk member account to shortlist properties, enquire directly, and list your property for sale.
          </p>
        </div>
      </div>

      {/* Right - Form */}
      <div className="flex-1 flex flex-col justify-center px-6 sm:px-14 lg:px-20 py-12 bg-background">
        <div className="w-full max-w-md mx-auto bg-card border border-border rounded-2xl p-8 shadow-sm">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground mb-1">
              Free Member Registration
            </p>
            <h2 className="font-serif text-3xl font-semibold tracking-tight text-foreground mb-2">
              Create your account
            </h2>
            <p className="text-sm text-muted-foreground">
              One unified account for buying, saving, and selling properties.
            </p>
          </div>

          {state?.error && (
            <div className="bg-destructive/10 border border-destructive/30 text-destructive p-3 rounded-lg mb-5 text-sm">
              {state.error}
            </div>
          )}

          {state?.success && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 p-3 rounded-lg mb-5 text-sm">
              {state.message}
            </div>
          )}

          <form action={formAction as unknown as string} className="space-y-4">
            <input type="hidden" name="next" value={nextParam} />
            <div>
              <label htmlFor="signup-name" className="block text-sm font-medium mb-1.5 text-foreground">
                Full Name
              </label>
              <input
                id="signup-name"
                name="display_name"
                type="text"
                placeholder="e.g. Ananya Sharma"
                className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
              />
            </div>
            <div>
              <label htmlFor="signup-email" className="block text-sm font-medium mb-1.5 text-foreground">
                Email Address
              </label>
              <input
                id="signup-email"
                name="email"
                type="email"
                required
                placeholder="you@example.com"
                className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
              />
            </div>
            <div>
              <label htmlFor="signup-phone" className="block text-sm font-medium mb-1.5 text-foreground">
                Phone Number
              </label>
              <input
                id="signup-phone"
                name="phone_number"
                type="tel"
                required
                placeholder="+91 98765 43210"
                className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
              />
            </div>
            <div>
              <label htmlFor="signup-password" className="block text-sm font-medium mb-1.5 text-foreground">
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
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

            <p className="text-xs text-muted-foreground leading-relaxed text-center pt-1">
              By creating an account, you agree to AcreDesk&apos;s{" "}
              <Link href="/terms" className="text-primary hover:underline font-medium" target="_blank">
                Terms of Service
              </Link>{" "}
              and acknowledge our{" "}
              <Link href="/privacy" className="text-primary hover:underline font-medium" target="_blank">
                Privacy Policy
              </Link>
              .
            </p>

            <button
              type="submit"
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold py-3 rounded-lg mt-2 transition-colors flex items-center justify-center gap-2"
            >
              <span>Create Member Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-sm text-center text-muted-foreground mt-6">
            Already have an account?{" "}
            <Link href="/login" className="text-primary hover:underline font-semibold">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex w-full bg-background" />}>
      <SignupForm />
    </Suspense>
  );
}
