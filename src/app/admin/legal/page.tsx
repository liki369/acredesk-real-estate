import { requireSuperadminPage } from "@/lib/admin-auth";
import { LegalAdminClient, type LegalDocRow } from "@/components/admin/LegalAdminClient";

export const dynamic = "force-dynamic";

export default async function AdminLegalPage() {
  const { adminClient } = await requireSuperadminPage();

  const { data } = await adminClient
    .from("legal_documents")
    .select("*")
    .order("updated_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Compliance &amp; Policy
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Legal Documents Management
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Publish versioned legal policies and terms stored in public.legal_documents.
        </p>
      </div>

      <LegalAdminClient initialDocs={(data ?? []) as LegalDocRow[]} />
    </div>
  );
}
