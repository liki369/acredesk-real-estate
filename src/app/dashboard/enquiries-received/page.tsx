import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listReceivedEnquiries } from "@/app/actions/inquiries";
import { SellerEnquiriesClient } from "@/components/enquiries/SellerEnquiriesClient";

export const dynamic = "force-dynamic";

export default async function EnquiriesReceivedPage({
  searchParams,
}: {
  searchParams: Promise<{ property?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/dashboard/enquiries-received");
  }

  const params = await searchParams;
  const res = await listReceivedEnquiries();

  return (
    <SellerEnquiriesClient
      initialThreads={res.data}
      legacyLeads={res.legacyLeads}
      currentUserId={user.id}
      initialPropertyFilter={
        typeof params.property === "string" ? params.property : "all"
      }
    />
  );
}
