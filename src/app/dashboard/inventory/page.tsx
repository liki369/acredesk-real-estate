import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMyListings } from "@/app/actions/properties";
import { MyListingsClient } from "@/components/listings/MyListingsClient";

export const dynamic = "force-dynamic";

export default async function DashboardMyListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/dashboard/inventory");
  }

  const params = await searchParams;
  const res = await getMyListings();

  return (
    <MyListingsClient
      initialListings={res.data}
      submittedBanner={params.submitted === "1"}
    />
  );
}
