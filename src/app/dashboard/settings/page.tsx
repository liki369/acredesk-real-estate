import { redirect } from "next/navigation";
import { getMyProfile } from "@/app/actions/profile";
import { SettingsPanel } from "@/components/dashboard/SettingsPanel";

export const dynamic = "force-dynamic";

export default async function MemberSettingsPage() {
  const res = await getMyProfile();

  if (res.error || !res.data) {
    redirect("/login?error=AuthenticationRequired");
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground mb-1">
          Account &amp; Security
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your account credentials, review your role summary, and access your privacy rights.
        </p>
      </div>

      <SettingsPanel
        email={res.data.email}
        role={res.data.role}
        userId={res.data.id}
      />
    </div>
  );
}
