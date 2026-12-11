"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UserCircle,
  Building2,
  PlusCircle,
  Inbox,
  Send,
  Heart,
  Bookmark,
  Scale,
  Crown,
  CreditCard,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  ShieldCheck,
  Flag,
  Users,
  FileText,
  LifeBuoy,
  History,
  CheckSquare,
} from "lucide-react";
import { logoutUser, logoutAdmin } from "@/app/actions/auth";
import { ThemeToggle } from "@/components/ThemeToggle";

export interface DashboardNavItem {
  name: string;
  href: string;
  section: "workspace" | "buying" | "account";
}

export const MEMBER_NAVIGATION: (DashboardNavItem & {
  icon: React.ComponentType<{ className?: string }>;
})[] = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard, section: "workspace" },
  { name: "My Profile", href: "/dashboard/profile", icon: UserCircle, section: "workspace" },
  { name: "My Listings", href: "/dashboard/inventory", icon: Building2, section: "workspace" },
  { name: "Add Property", href: "/dashboard/listings/new", icon: PlusCircle, section: "workspace" },
  {
    name: "Enquiries Received",
    href: "/dashboard/enquiries-received",
    icon: Inbox,
    section: "workspace",
  },
  { name: "My Enquiries", href: "/dashboard/enquiries", icon: Send, section: "buying" },
  { name: "Saved Properties", href: "/dashboard/saved", icon: Heart, section: "buying" },
  {
    name: "Saved Searches",
    href: "/dashboard/saved-searches",
    icon: Bookmark,
    section: "buying",
  },
  { name: "Compare Properties", href: "/dashboard/compare", icon: Scale, section: "buying" },
  { name: "Subscription", href: "/dashboard/subscription", icon: Crown, section: "account" },
  { name: "Payments", href: "/dashboard/payments", icon: CreditCard, section: "account" },
  { name: "Notifications", href: "/dashboard/notifications", icon: Bell, section: "account" },
  { name: "Settings", href: "/dashboard/settings", icon: Settings, section: "account" },
];

const ADMIN_NAVIGATION = [
  { name: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
  { name: "Moderation Queue", href: "/admin/moderation", icon: CheckSquare },
  { name: "Inventory", href: "/admin/inventory", icon: Building2 },
  { name: "Verifications", href: "/admin/verifications", icon: ShieldCheck },
  { name: "Reports", href: "/admin/reports", icon: Flag },
  { name: "Members", href: "/admin/members", icon: Users },
  { name: "Plans & Promos", href: "/admin/plans", icon: Crown },
  { name: "Payments & Refunds", href: "/admin/payments", icon: CreditCard },
  { name: "Legal Content", href: "/admin/legal", icon: FileText },
  { name: "Support Requests", href: "/admin/support", icon: LifeBuoy },
  { name: "Audit Logs", href: "/admin/audit-logs", icon: History },
];

export default function DashboardLayout({
  children,
  isAdmin = false,
}: {
  children: React.ReactNode;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const homeHref = isAdmin ? "/admin/dashboard" : "/dashboard";

  const renderMemberSection = (
    section: DashboardNavItem["section"],
    label?: string
  ) => {
    const items = MEMBER_NAVIGATION.filter((item) => item.section === section);
    return (
      <div key={section} className="space-y-1">
        {label && (
          <div className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </div>
        )}
        {items.map((item) => {
          const isActive =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground font-medium"
              }`}
            >
              <item.icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? "text-gold" : "text-muted-foreground"
                }`}
              />
              <span className="truncate">{item.name}</span>
            </Link>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background flex text-foreground">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-charcoal/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-sidebar border-r border-sidebar-border transform transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static lg:block ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-full flex flex-col">
          {/* Sidebar Header */}
          <div className="h-16 flex items-center px-5 border-b border-sidebar-border justify-between shrink-0">
            <Link href={homeHref} className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center relative transition-transform group-hover:scale-105 shadow-sm">
                <div className="w-4 h-4 border-[2.5px] border-primary-foreground rounded-[3px] absolute top-1.5 left-1.5 border-r-0 border-b-0" />
                <div className="w-4 h-4 border-[2.5px] border-primary-foreground rounded-[3px] absolute bottom-1.5 right-1.5 border-l-0 border-t-0" />
                <div className="w-1.5 h-1.5 bg-gold absolute rounded-[1px]" />
              </div>
              <div className="font-serif font-semibold text-xl tracking-tight text-sidebar-foreground">
                Acre<span className="text-gold">Desk</span>
              </div>
            </Link>

            <div className="flex items-center gap-1.5">
              <ThemeToggle className="hidden lg:inline-flex" />
              <button
                type="button"
                className="lg:hidden p-1.5 text-muted-foreground hover:text-foreground rounded-lg"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close sidebar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Portal Role Banner */}
          {isAdmin ? (
            <div className="px-5 py-2.5 border-b border-sidebar-border bg-destructive/10 flex items-center justify-between">
              <span className="text-[11px] font-bold text-destructive uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Superadmin Console
              </span>
              <span className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
            </div>
          ) : (
            <div className="px-5 py-2.5 border-b border-sidebar-border bg-secondary/60 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-foreground uppercase tracking-[0.12em]">
                Member Portal
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gold/20 text-foreground border border-gold/40">
                Buyer &amp; Seller
              </span>
            </div>
          )}

          {/* Navigation Links */}
          <nav
            aria-label={isAdmin ? "Admin navigation" : "Member dashboard navigation"}
            className="flex-1 px-3 py-4 space-y-2 overflow-y-auto"
          >
            {isAdmin ? (
              <div className="space-y-1">
                {ADMIN_NAVIGATION.map((item) => {
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                        isActive
                          ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                          : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground font-medium"
                      }`}
                    >
                      <item.icon
                        className={`w-4 h-4 ${isActive ? "text-gold" : "text-muted-foreground"}`}
                      />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <>
                {renderMemberSection("workspace", "Seller & Workspace")}
                {renderMemberSection("buying", "Buying & Shortlist")}
                {renderMemberSection("account", "Account & Billing")}
              </>
            )}

            <div className="pt-4 mt-4 border-t border-sidebar-border space-y-1">
              <Link
                href="/explore"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Explore Marketplace</span>
              </Link>
              <Link
                href="/"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Public Homepage</span>
              </Link>
            </div>
          </nav>

          {/* Mobile Theme Switcher inside Drawer */}
          <div className="px-4 py-3 border-t border-sidebar-border lg:hidden flex items-center justify-between">
            <span className="text-xs text-muted-foreground font-medium">Appearance</span>
            <ThemeToggle showLabel={false} />
          </div>

          {/* User Section & Logout */}
          <div className="p-4 border-t border-sidebar-border bg-sidebar">
            <form action={isAdmin ? logoutAdmin : logoutUser}>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-destructive bg-destructive/10 hover:bg-destructive/15 border border-destructive/20 transition-colors active:scale-[0.98]"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </form>
            <div className="mt-3 text-[10px] text-center text-muted-foreground font-mono select-none">
              &copy; {new Date().getFullYear()} AcreDesk&trade;. All Rights Reserved.
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Topbar */}
        <header className="lg:hidden h-16 border-b border-border bg-card/90 backdrop-blur-md flex items-center px-4 justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="p-2 text-muted-foreground hover:text-foreground rounded-lg border border-border bg-background focus:outline-none"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link href={homeHref} className="font-serif font-semibold text-lg text-foreground tracking-tight">
              Acre<span className="text-gold">Desk</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <form action={isAdmin ? logoutAdmin : logoutUser}>
              <button
                type="submit"
                title="Sign Out"
                aria-label="Sign Out"
                className="w-9 h-9 rounded-lg border border-destructive/20 bg-destructive/10 hover:bg-destructive/15 text-destructive flex items-center justify-center transition-colors focus:outline-none active:scale-95"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </form>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto bg-background p-4 sm:p-6 lg:p-8">
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
