import Link from "next/link";
import {
  Building2,
  CheckSquare,
  Flag,
  ShieldCheck,
  CreditCard,
  LifeBuoy,
  Users,
  Plus,
} from "lucide-react";
import { requireSuperadminPage } from "@/lib/admin-auth";
import DealsListView, { type DealItem } from "@/components/DealsListView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Superadmin Overview | AcreDesk™",
  description: "Internal superadmin marketplace trust, moderation, and CRM overview.",
};

export default async function AdminDashboardPage() {
  const { adminClient } = await requireSuperadminPage();

  const [
    pendingPropsRes,
    publishedPropsRes,
    pendingVerifRes,
    openReportsRes,
    openSupportRes,
    refundRequestsRes,
    leadsRes,
  ] = await Promise.all([
    adminClient
      .from("properties")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_review"),
    adminClient
      .from("properties")
      .select("id", { count: "exact", head: true })
      .eq("status", "published"),
    adminClient
      .from("property_verification_records")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    adminClient
      .from("property_reports")
      .select("id", { count: "exact", head: true })
      .in("status", ["open", "under_review"]),
    adminClient
      .from("support_requests")
      .select("id", { count: "exact", head: true })
      .in("status", ["open", "in_progress"]),
    adminClient
      .from("payments")
      .select("id", { count: "exact", head: true })
      .eq("refund_status", "requested"),
    adminClient
      .from("leads")
      .select("*, properties(title, price)")
      .order("created_at", { ascending: false }),
  ]);

  interface LeadRow {
    id: string;
    stage?: string;
    created_at?: string;
    properties?: { title?: string; price?: number } | null;
    customer_info?: {
      name?: string;
      email?: string;
      phone?: string;
      budget?: string;
      property_name?: string;
      notes?: string;
    } | null;
  }

  const deals: DealItem[] = Array.isArray(leadsRes.data)
    ? (leadsRes.data as LeadRow[]).map((l) => ({
        id: l.id,
        name: l.customer_info?.name || "Customer Enquiry",
        email: l.customer_info?.email,
        phone: l.customer_info?.phone,
        property:
          l.properties?.title ||
          l.customer_info?.property_name ||
          l.customer_info?.notes ||
          "General Property Inquiry",
        value:
          l.customer_info?.budget ||
          (l.properties?.price
            ? `₹${Number(l.properties.price).toLocaleString("en-IN")}`
            : "TBD"),
        stage: l.stage || "new",
        notes: l.customer_info?.notes,
        date: l.created_at ? new Date(l.created_at).toLocaleDateString("en-IN") : undefined,
      }))
    : [];

  const stats = [
    {
      label: "Pending Moderation",
      value: pendingPropsRes.count ?? 0,
      href: "/admin/moderation",
      icon: CheckSquare,
    },
    {
      label: "Published Listings",
      value: publishedPropsRes.count ?? 0,
      href: "/admin/inventory",
      icon: Building2,
    },
    {
      label: "Pending Verifications",
      value: pendingVerifRes.count ?? 0,
      href: "/admin/verifications",
      icon: ShieldCheck,
    },
    {
      label: "Open Reports",
      value: openReportsRes.count ?? 0,
      href: "/admin/reports",
      icon: Flag,
    },
    {
      label: "Refund Requests",
      value: refundRequestsRes.count ?? 0,
      href: "/admin/payments",
      icon: CreditCard,
    },
    {
      label: "Support Requests",
      value: openSupportRes.count ?? 0,
      href: "/admin/support",
      icon: LifeBuoy,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Superadmin Console
          </span>
          <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
            Trust, Moderation &amp; Marketplace Overview
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live database metrics across listing moderation, verifications, reports, payments, and legacy CRM leads.
          </p>
        </div>

        <Link
          href="/admin/inventory"
          className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4 py-2 rounded-lg text-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          Manage Inventory
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="bg-card border border-border hover:border-primary/40 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors"
          >
            <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <s.icon className="w-4 h-4" />
            </div>
            <div>
              <div className="text-2xl font-bold text-foreground">{s.value}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
            </div>
          </Link>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              CRM Leads Directory ({deals.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Live database records from public.leads (no synthetic demo rows).
            </p>
          </div>
        </div>

        <DealsListView initialDeals={deals} />
      </div>
    </div>
  );
}
