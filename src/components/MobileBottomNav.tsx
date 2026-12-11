"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Persistent Mobile Bottom Navigation Bar.
 */

import React, { useState, useEffect } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, PlusCircle, Heart, User, LayoutDashboard } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AuthModal } from "@/components/AuthModal";

export function MobileBottomNav() {
  const pathname = usePathname();
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setUser(session?.user ?? null);
    });

    return () => {
      active = false;
      authListener?.subscription.unsubscribe();
    };
  }, []);

  if (pathname?.startsWith("/dashboard") || pathname?.startsWith("/admin")) {
    return null;
  }

  const isHome = pathname === "/";
  const isExplore = pathname === "/explore" || pathname?.startsWith("/explore/");
  const isSell = pathname?.startsWith("/dashboard/listings/new");
  const isSaved = pathname === "/saved";

  return (
    <>
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-md border-t border-border px-2 py-1.5 flex items-center justify-around shadow-lg transition-colors"
      >
        <Link
          href="/"
          onClick={() => {
            if (isHome) {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
          className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
            isHome ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Home className={`w-5 h-5 ${isHome ? "text-[#14251D] dark:text-[#D8B66A]" : ""}`} />
          <span>Home</span>
        </Link>

        <Link
          href="/explore"
          className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
            isExplore ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Compass className={`w-5 h-5 ${isExplore ? "text-[#14251D] dark:text-[#D8B66A]" : ""}`} />
          <span>Explore</span>
        </Link>

        <Link
          href="/dashboard/listings/new"
          className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
            isSell ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <PlusCircle className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
          <span>Sell</span>
        </Link>

        <Link
          href="/saved"
          className={`min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
            isSaved ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Heart className={`w-5 h-5 ${isSaved ? "text-[#14251D] dark:text-[#D8B66A]" : ""}`} />
          <span>Saved</span>
        </Link>

        {user ? (
          <Link
            href="/dashboard"
            className="min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <LayoutDashboard className="w-5 h-5 text-[#14251D] dark:text-[#D8B66A]" />
            <span>Dashboard</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="min-h-[44px] min-w-[52px] flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <User className="w-5 h-5" />
            <span>Account</span>
          </button>
        )}
      </nav>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </>
  );
}
