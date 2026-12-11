/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Member Dashboard Overview Query Layer.
 * Computes real, user-scoped metrics for Buyer + Seller activity without hardcoded statistics.
 */

import { createClient } from "@/lib/supabase/server";

export interface DashboardQueryResult<T> {
  data: T[] | null;
  error: { code?: string; message?: string } | null;
}

export interface DashboardChainableQuery<T> extends PromiseLike<DashboardQueryResult<T>> {
  eq: (col: string, val: unknown) => DashboardChainableQuery<T>;
  neq: (col: string, val: unknown) => DashboardChainableQuery<T>;
  in: (col: string, vals: unknown[]) => DashboardChainableQuery<T>;
  order: (col: string, opts?: { ascending?: boolean }) => DashboardChainableQuery<T>;
  limit: (n: number) => DashboardChainableQuery<T>;
}

export interface DashboardQueryClient {
  from: (table: string) => {
    select: (columns: string) => unknown;
  };
}

export interface MemberDashboardOverview {
  listings: {
    published: number;
    draft: number;
    pendingReview: number;
    sold: number;
    total: number;
  };
  enquiries: {
    received: number;
    sent: number;
    total: number;
    unread: number;
  };
  savedPropertiesCount: number;
  deduplicatedViews: number | null;
  subscription: {
    planName: string;
    planSlug: string;
    status: "active" | "grace_period" | "past_due" | "cancelled" | "expired" | "free_default";
    activeListingLimit: number;
    activeListingsUsed: number;
    remainingConcurrentAllowance: number;
  };
  freeEntitlement: {
    status: "available" | "consumed" | "revoked" | "none";
    consumedAt: string | null;
  };
  profile: {
    displayName: string | null;
    username: string | null;
    isComplete: boolean;
  };
}

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === "42P01" || err.code === "PGRST205") return true;
  const msg = (err.message ?? "").toLowerCase();
  return msg.includes("does not exist") || msg.includes("could not find the table");
}

function asQuery<T>(q: unknown): DashboardChainableQuery<T> {
  return q as DashboardChainableQuery<T>;
}

export async function getMemberDashboardOverview(
  userId: string,
  options?: { client?: DashboardQueryClient }
): Promise<MemberDashboardOverview> {
  const client = options?.client ?? ((await createClient()) as unknown as DashboardQueryClient);

  // 1. User's properties
  const propsRes = await asQuery<{ id: string; status: string }>(
    client.from("properties").select("id, status")
  ).eq("dealer_id", userId);

  const propertyRows = !propsRes.error && Array.isArray(propsRes.data) ? propsRes.data : [];
  let published = 0;
  let draft = 0;
  let pendingReview = 0;
  let sold = 0;
  const propertyIds: string[] = [];

  for (const row of propertyRows) {
    propertyIds.push(row.id);
    if (row.status === "published") published += 1;
    else if (row.status === "draft") draft += 1;
    else if (row.status === "pending_review") pendingReview += 1;
    else if (row.status === "sold") sold += 1;
  }

  // 2. Enquiries received & sent + unread messages
  const [receivedRes, sentRes] = await Promise.all([
    asQuery<{ id: string }>(client.from("property_inquiries").select("id")).eq(
      "seller_id",
      userId
    ),
    asQuery<{ id: string }>(client.from("property_inquiries").select("id")).eq(
      "buyer_id",
      userId
    ),
  ]);

  const receivedRows =
    !receivedRes.error && Array.isArray(receivedRes.data) ? receivedRes.data : [];
  const sentRows = !sentRes.error && Array.isArray(sentRes.data) ? sentRes.data : [];

  const allInquiryIds = Array.from(
    new Set([...receivedRows.map((r) => r.id), ...sentRows.map((r) => r.id)])
  );

  let unread = 0;
  if (allInquiryIds.length > 0) {
    const unreadRes = await asQuery<{ id: string; sender_id: string; is_read: boolean }>(
      client.from("inquiry_messages").select("id, sender_id, is_read")
    )
      .in("inquiry_id", allInquiryIds)
      .eq("is_read", false);

    if (!unreadRes.error && Array.isArray(unreadRes.data)) {
      unread = unreadRes.data.filter((m) => m.sender_id !== userId).length;
    }
  }

  // 3. Saved properties count
  const favRes = await asQuery<{ id: string }>(
    client.from("property_favorites").select("id")
  ).eq("user_id", userId);
  const savedPropertiesCount =
    !favRes.error && Array.isArray(favRes.data) ? favRes.data.length : 0;

  // 4. Deduplicated views (null if property_views table unavailable)
  let deduplicatedViews: number | null = 0;
  if (propertyIds.length > 0) {
    const viewsRes = await asQuery<{ id: string }>(
      client.from("property_views").select("id")
    ).in("property_id", propertyIds);

    if (viewsRes.error) {
      deduplicatedViews = isMissingTableError(viewsRes.error) ? null : null;
    } else {
      deduplicatedViews = Array.isArray(viewsRes.data) ? viewsRes.data.length : 0;
    }
  }

  // 5. Subscription & concurrent allowance
  let planName = "Free";
  let planSlug = "free";
  let subStatus: MemberDashboardOverview["subscription"]["status"] = "free_default";
  let activeListingLimit = 1;

  const subRes = await asQuery<{
    id: string;
    plan_id: string;
    status: string;
    created_at?: string;
  }>(client.from("user_subscriptions").select("id, plan_id, status, created_at"))
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(5);

  if (!subRes.error && Array.isArray(subRes.data) && subRes.data.length > 0) {
    const activeSub =
      subRes.data.find((s) => s.status === "active" || s.status === "grace_period") ??
      subRes.data[0];

    if (activeSub) {
      const validStatuses = new Set([
        "active",
        "grace_period",
        "past_due",
        "cancelled",
        "expired",
      ]);
      subStatus = validStatuses.has(activeSub.status)
        ? (activeSub.status as MemberDashboardOverview["subscription"]["status"])
        : "free_default";

      const planRes = await asQuery<{
        id: string;
        name: string;
        slug: string;
        active_listing_limit: number;
      }>(
        client
          .from("subscription_plans")
          .select("id, name, slug, active_listing_limit")
      ).eq("id", activeSub.plan_id);

      if (!planRes.error && Array.isArray(planRes.data) && planRes.data[0]) {
        planName = planRes.data[0].name;
        planSlug = planRes.data[0].slug;
        activeListingLimit = Number(planRes.data[0].active_listing_limit ?? 1);
      }
    }
  }

  const activeListingsUsed = published + pendingReview;
  const isExpiredOrCancelled = subStatus === "expired" || subStatus === "cancelled";
  const effectiveLimit = isExpiredOrCancelled ? 1 : activeListingLimit;
  const remainingConcurrentAllowance = Math.max(0, effectiveLimit - activeListingsUsed);

  // 6. Lifetime free listing entitlement
  let entitlementStatus: MemberDashboardOverview["freeEntitlement"]["status"] = "none";
  let consumedAt: string | null = null;

  const entRes = await asQuery<{
    status: string;
    consumed_at: string | null;
  }>(client.from("listing_entitlements").select("status, consumed_at"))
    .eq("user_id", userId)
    .eq("grant_type", "free_first_listing");

  if (!entRes.error && Array.isArray(entRes.data) && entRes.data[0]) {
    const rawStatus = entRes.data[0].status;
    if (rawStatus === "available" || rawStatus === "consumed" || rawStatus === "revoked") {
      entitlementStatus = rawStatus;
    }
    consumedAt = entRes.data[0].consumed_at ?? null;
  }

  // 7. Profile completeness
  let displayName: string | null = null;
  let username: string | null = null;

  const profileRes = await asQuery<{
    display_name: string | null;
    username: string | null;
  }>(client.from("profiles").select("display_name, username")).eq("id", userId);

  if (!profileRes.error && Array.isArray(profileRes.data) && profileRes.data[0]) {
    displayName = profileRes.data[0].display_name ?? null;
    username = profileRes.data[0].username ?? null;
  }

  return {
    listings: {
      published,
      draft,
      pendingReview,
      sold,
      total: propertyRows.length,
    },
    enquiries: {
      received: receivedRows.length,
      sent: sentRows.length,
      total: receivedRows.length + sentRows.length,
      unread,
    },
    savedPropertiesCount,
    deduplicatedViews,
    subscription: {
      planName,
      planSlug,
      status: subStatus,
      activeListingLimit: effectiveLimit,
      activeListingsUsed,
      remainingConcurrentAllowance,
    },
    freeEntitlement: {
      status: entitlementStatus,
      consumedAt,
    },
    profile: {
      displayName,
      username,
      isComplete: Boolean(displayName && username),
    },
  };
}
