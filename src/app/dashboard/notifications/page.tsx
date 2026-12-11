import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getEmailProviderStatus,
  getUserNotificationPreferences,
  listUserNotifications,
} from "@/app/actions/notifications";
import { NotificationsClient } from "@/components/dashboard/NotificationsClient";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?error=AuthenticationRequired");
  }

  const [{ notifications }, preferences, emailStatus] = await Promise.all([
    listUserNotifications(user.id),
    getUserNotificationPreferences(user.id),
    getEmailProviderStatus(),
  ]);

  return (
    <NotificationsClient
      initialNotifications={notifications}
      initialPreferences={preferences}
      emailProviderConfigured={emailStatus.configured}
    />
  );
}
