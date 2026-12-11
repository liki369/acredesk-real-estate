"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Proprietary Navigation Component & UI System.
 * Unauthorized duplication or redistribution is strictly prohibited.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import { logoutUser } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AuthModal } from "@/components/AuthModal";
import {
  Menu,
  X,
  LogOut,
  Home,
  Compass,
  PlusCircle,
  HelpCircle,
  Tag,
  Info,
  Heart,
  LayoutDashboard,
  ChevronDown,
  User,
} from "lucide-react";

const NAV_LINKS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore Properties", icon: Compass },
  { href: "/dashboard/listings/new", label: "Sell Property", icon: PlusCircle },
  { href: "/how-it-works", label: "How It Works", icon: HelpCircle },
  { href: "/pricing", label: "Pricing", icon: Tag },
  { href: "/about", label: "About", icon: Info },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  const userInitial = user?.email?.slice(0, 1).toUpperCase() || "U";

  return (
    <>
      <nav
        aria-label="Primary Navigation"
        className="w-full border-b border-border sticky top-0 z-50 bg-background/95 backdrop-blur-md transition-colors"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <Link
            href="/"
            className="flex items-center gap-2.5 group select-none shrink-0"
            title="AcreDesk — Homepage"
          >
            <div className="w-8 h-8 bg-[#14251D] dark:bg-[#D8B66A] rounded-md flex items-center justify-center relative transition-transform group-hover:scale-105">
              <div className="w-4 h-4 border-[2px] border-[#F5F1E8] dark:border-[#101714] rounded-[2px] absolute top-1.5 left-1.5 border-r-0 border-b-0" />
              <div className="w-4 h-4 border-[2px] border-[#F5F1E8] dark:border-[#101714] rounded-[2px] absolute bottom-1.5 right-1.5 border-l-0 border-t-0" />
              <div className="w-1.5 h-1.5 bg-[#D8B66A] dark:bg-[#101714] absolute rounded-[1px]" />
            </div>
            <span className="font-semibold text-xl tracking-tight text-foreground">
              Acre<span className="text-[#14251D] dark:text-[#D8B66A]">Desk</span>
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-6 text-sm">
            {NAV_LINKS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`transition-colors font-medium whitespace-nowrap ${
                    active
                      ? "text-foreground font-semibold underline decoration-[#D8B66A] decoration-2 underline-offset-8"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Desktop Right Controls */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <ThemeToggle />

            <div className="w-px h-5 bg-border" />

            {user ? (
              <div className="relative flex items-center gap-2" ref={profileMenuRef}>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-secondary text-secondary-foreground hover:bg-accent transition-colors"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-medium text-foreground transition-colors"
                >
                  <span className="w-6 h-6 rounded-full bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] flex items-center justify-center font-semibold text-[11px]">
                    {userInitial}
                  </span>
                  <span className="max-w-[120px] truncate">{user.email}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-border bg-card shadow-lg py-1.5 z-50"
                  >
                    <div className="px-3.5 py-2 border-b border-border">
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        Signed in as
                      </p>
                      <p className="text-xs font-medium text-foreground truncate mt-0.5">
                        {user.email}
                      </p>
                    </div>
                    <Link
                      href="/dashboard"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      href="/saved"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      <Heart className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Saved Properties</span>
                    </Link>
                    <div className="my-1 border-t border-border" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        logoutUser();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Logout</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-foreground hover:bg-muted border border-border transition-colors"
                >
                  Sign In
                </button>
                <Link
                  href="/signup"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#14251D] text-[#F5F1E8] hover:bg-[#1E352A] dark:bg-[#D8B66A] dark:text-[#101714] dark:hover:bg-[#E2C57E] transition-colors"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Header Controls */}
          <div className="flex lg:hidden items-center gap-2">
            <ThemeToggle />

            {!user && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] font-semibold text-xs px-3 py-2 rounded-lg"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="w-9 h-9 rounded-lg border border-border bg-card hover:bg-muted text-foreground flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-border bg-background px-4 py-4 space-y-3 shadow-lg max-h-[calc(100dvh-4rem)] overflow-y-auto">
            <div className="space-y-1">
              {NAV_LINKS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? "bg-secondary text-foreground font-semibold"
                        : "text-foreground hover:bg-muted"
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A]" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <Link
                href="/saved"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-muted transition-colors"
              >
                <Heart className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A]" />
                <span>Saved Properties</span>
              </Link>
            </div>

            <div className="border-t border-border pt-3">
              {user ? (
                <div className="space-y-2.5">
                  <div className="px-3 py-2 bg-card border border-border rounded-lg flex items-center gap-2.5 text-xs text-muted-foreground">
                    <User className="w-4 h-4 text-[#14251D] dark:text-[#D8B66A] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground">
                        Signed in as
                      </p>
                      <p className="font-medium text-foreground truncate">{user.email}</p>
                    </div>
                  </div>

                  <Link
                    href="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] transition-colors"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    <span>Go to Dashboard</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logoutUser();
                    }}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/25 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setAuthModalOpen(true);
                    }}
                    className="w-full flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-semibold border border-border bg-card text-foreground hover:bg-muted transition-colors"
                  >
                    Sign In
                  </button>
                  <Link
                    href="/signup"
                    onClick={() => setMobileMenuOpen(false)}
                    className="w-full flex items-center justify-center px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#14251D] text-[#F5F1E8] dark:bg-[#D8B66A] dark:text-[#101714] transition-colors"
                  >
                    Get Started
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </nav>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </>
  );
}
