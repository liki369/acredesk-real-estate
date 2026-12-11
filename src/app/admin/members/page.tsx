import { requireSuperadminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminMembersPage() {
  const { adminClient } = await requireSuperadminPage();

  const [usersRes, entitlementsRes, subsRes] = await Promise.all([
    adminClient
      .from("users")
      .select("id, email, role, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    adminClient
      .from("listing_entitlements")
      .select("user_id, grant_type, status, consumed_property_id"),
    adminClient
      .from("user_subscriptions")
      .select("user_id, status, expires_at, plan:subscription_plans(name)"),
  ]);

  const entMap = new Map<string, { status: string; consumed_property_id: string | null }>();
  for (const e of entitlementsRes.data ?? []) {
    if (e.grant_type === "free_first_listing") {
      entMap.set(e.user_id, {
        status: e.status,
        consumed_property_id: e.consumed_property_id,
      });
    }
  }

  const subMap = new Map<string, { status: string; planName: string }>();
  for (const s of (subsRes.data ?? []) as unknown as {
    user_id: string;
    status: string;
    plan?: { name?: string } | { name?: string }[] | null;
  }[]) {
    const planObj = Array.isArray(s.plan) ? s.plan[0] : s.plan;
    if (!subMap.has(s.user_id)) {
      subMap.set(s.user_id, {
        status: s.status,
        planName: planObj?.name ?? "Free",
      });
    }
  }

  const users = usersRes.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Directory
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Marketplace Members ({users.length})
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Member roles, lifetime free listing entitlement status, and subscription state.
        </p>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-border text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Free Entitlement</th>
              <th className="px-4 py-3">Subscription</th>
              <th className="px-4 py-3">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((u) => {
              const ent = entMap.get(u.id);
              const sub = subMap.get(u.id);
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-foreground">{u.email}</td>
                  <td className="px-4 py-3 capitalize">{u.role}</td>
                  <td className="px-4 py-3 capitalize">{ent?.status ?? "none"}</td>
                  <td className="px-4 py-3">
                    {sub ? `${sub.planName} (${sub.status})` : "Free Default"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {u.created_at ? new Date(u.created_at).toLocaleDateString("en-IN") : "-"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
