import { redirect } from "next/navigation";
import { getMyProfile } from "@/app/actions/profile";
import { ProfileEditorForm } from "@/components/dashboard/ProfileEditorForm";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage() {
  const res = await getMyProfile();

  if (res.error || !res.data) {
    redirect("/login?error=AuthenticationRequired");
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground mb-1">
          Public Storefront &amp; Privacy
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
          My Profile
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure your public seller identity, bio, and granular contact visibility preferences.
        </p>
      </div>

      <ProfileEditorForm initialProfile={res.data} />
    </div>
  );
}
