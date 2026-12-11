import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ListingWizard } from "@/components/listings/ListingWizard";

export const dynamic = "force-dynamic";

export default async function NewListingWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ draft?: string; step?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?redirect=/dashboard/listings/new");
  }

  const params = await searchParams;
  const draftId = typeof params.draft === "string" ? params.draft : null;
  const parsedStep = params.step ? Number(params.step) : 1;
  const initialStep =
    Number.isFinite(parsedStep) && parsedStep >= 1 && parsedStep <= 9
      ? Math.floor(parsedStep)
      : 1;

  return <ListingWizard initialDraftId={draftId} initialStep={initialStep} />;
}
