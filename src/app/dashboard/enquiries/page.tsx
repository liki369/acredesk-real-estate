import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listMySentEnquiries } from "@/app/actions/inquiries";
import { BuyerEnquiriesClient } from "@/components/enquiries/BuyerEnquiriesClient";

export const dynamic = "force-dynamic";

export default async function MyEnquiriesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/dashboard/enquiries");
  }

  const res = await listMySentEnquiries();

  return (
    <BuyerEnquiriesClient initialThreads={res.data} currentUserId={user.id} />
  );
}
