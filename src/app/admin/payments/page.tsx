import { requireSuperadminPage } from "@/lib/admin-auth";
import { PaymentsAdminClient } from "@/components/admin/PaymentsAdminClient";
import type { PaymentHistoryRow } from "@/app/actions/subscriptions";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const { adminClient } = await requireSuperadminPage();

  const { data } = await adminClient
    .from("payments")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Financial Oversight
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Payments &amp; Refund Reviews
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Inspect INR transactions and approve, process, or reject member refund requests.
        </p>
      </div>

      <PaymentsAdminClient
        initialPayments={(data ?? []) as (PaymentHistoryRow & { user_id: string })[]}
      />
    </div>
  );
}
