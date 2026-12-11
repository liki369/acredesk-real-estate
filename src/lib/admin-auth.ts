import { redirect } from "next/navigation";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function requireSuperadminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/admin/login?error=AuthenticationRequired");
  }

  const adminClient = await createAdminClient();
  const { data: userRow } = await adminClient
    .from("users")
    .select("id, role, email")
    .eq("id", user.id)
    .maybeSingle();

  if (!userRow || userRow.role !== "superadmin") {
    redirect("/admin/login?error=AccessDenied");
  }

  return { adminId: user.id, adminEmail: userRow.email ?? user.email ?? "", adminClient };
}
