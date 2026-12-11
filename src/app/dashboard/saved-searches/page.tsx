import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listUserSavedSearches } from "@/app/actions/engagement";
import { getEmailProviderStatus } from "@/app/actions/notifications";
import { SavedSearchesClient } from "@/components/dashboard/SavedSearchesClient";

export const dynamic = "force-dynamic";

export default async function SavedSearchesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?error=AuthenticationRequired");
  }

  const [searches, emailStatus] = await Promise.all([
    listUserSavedSearches(user.id),
    getEmailProviderStatus(),
  ]);

  return (
    <SavedSearchesClient
      initialSearches={searches}
      emailProviderConfigured={emailStatus.configured}
    />
  );
}
