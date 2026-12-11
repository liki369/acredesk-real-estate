import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPaymentsDashboardData } from "@/app/actions/subscriptions";
import { PaymentsClient } from "@/components/dashboard/PaymentsClient";

export const dynamic = "force-dynamic";

export default async function PaymentsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/dashboard/payments");
  }

  const data = await getPaymentsDashboardData();

  return (
    <PaymentsClient
      initialPayments={data.payments}
      livePaymentsEnabled={data.livePaymentsEnabled}
    />
  );
}
