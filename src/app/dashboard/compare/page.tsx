import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserCompareProperties } from "@/app/actions/engagement";
import { ComparePropertiesClient } from "@/components/dashboard/ComparePropertiesClient";

export const dynamic = "force-dynamic";

export default async function ComparePropertiesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?error=AuthenticationRequired");
  }

  const properties = await getUserCompareProperties(user.id);

  return <ComparePropertiesClient initialProperties={properties} />;
}
