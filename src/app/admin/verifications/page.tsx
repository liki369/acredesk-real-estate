import { requireSuperadminPage } from "@/lib/admin-auth";
import {
  VerificationsClient,
  type VerificationAdminRow,
} from "@/components/admin/VerificationsClient";

export const dynamic = "force-dynamic";

export default async function AdminVerificationsPage() {
  const { adminClient } = await requireSuperadminPage();

  const { data } = await adminClient
    .from("property_verification_records")
    .select("*, property:properties(id, title, city)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Trust &amp; Moderation
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Property Verification Reviews
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review ownership documents, location pins, photo authenticity, and RERA checks.
        </p>
      </div>

      <VerificationsClient
        initialRecords={(data ?? []) as VerificationAdminRow[]}
      />
    </div>
  );
}
