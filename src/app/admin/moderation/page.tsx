import { requireSuperadminPage } from "@/lib/admin-auth";
import {
  ModerationQueueClient,
  type ModerationPropertyRow,
} from "@/components/admin/ModerationQueueClient";

export const dynamic = "force-dynamic";

export default async function AdminModerationPage() {
  const { adminClient } = await requireSuperadminPage();

  const { data } = await adminClient
    .from("properties")
    .select("id, title, category, type, price, city, state, status, created_at, dealer_id")
    .in("status", ["pending_review", "published", "rejected", "suspended"])
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Trust &amp; Moderation
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Property Listing Moderation Queue
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Approve, reject, request corrections, or suspend listings. All decisions are recorded in admin audit logs.
        </p>
      </div>

      <ModerationQueueClient
        initialProperties={(data ?? []) as ModerationPropertyRow[]}
      />
    </div>
  );
}
