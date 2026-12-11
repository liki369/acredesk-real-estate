import { requireSuperadminPage } from "@/lib/admin-auth";
import {
  SupportAdminClient,
  type SupportRequestRow,
} from "@/components/admin/SupportAdminClient";

export const dynamic = "force-dynamic";

export default async function AdminSupportPage() {
  const { adminClient } = await requireSuperadminPage();

  const { data } = await adminClient
    .from("support_requests")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Member Operations
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Support Requests
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Triage and resolve member billing, listing, verification, and legal support tickets.
        </p>
      </div>

      <SupportAdminClient initialRequests={(data ?? []) as SupportRequestRow[]} />
    </div>
  );
}
