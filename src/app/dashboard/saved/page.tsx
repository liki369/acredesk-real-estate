import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserFavoriteProperties } from "@/app/actions/engagement";
import { SavedPropertiesClient } from "@/components/dashboard/SavedPropertiesClient";

export const dynamic = "force-dynamic";

export default async function DashboardSavedPropertiesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?error=AuthenticationRequired");
  }

  const properties = await getUserFavoriteProperties(user.id);

  return <SavedPropertiesClient initialProperties={properties} />;
}
