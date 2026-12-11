import { requireSuperadminPage } from "@/lib/admin-auth";
import { ReportsClient, type ReportAdminRow } from "@/components/admin/ReportsClient";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const { adminClient } = await requireSuperadminPage();

  const { data } = await adminClient
    .from("property_reports")
    .select("*, property:properties(id, title, status)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Trust &amp; Moderation
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Reported Properties
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Investigate and resolve user-submitted listing reports.
        </p>
      </div>

      <ReportsClient initialReports={(data ?? []) as ReportAdminRow[]} />
    </div>
  );
}
