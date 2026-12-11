import { requireSuperadminPage } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const { adminClient } = await requireSuperadminPage();

  const { data } = await adminClient
    .from("admin_audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(150);

  const logs = data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Security &amp; Accountability
        </span>
        <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
          Superadmin Audit Logs ({logs.length})
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Immutable log of all moderation, verification, plan, refund, legal, and support actions.
        </p>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-border text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Admin ID</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No audit log entries recorded yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(log.created_at).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3 font-medium text-foreground">{log.action}</td>
                  <td className="px-4 py-3 text-xs">
                    {log.target_type}
                    {log.target_id ? ` (${log.target_id})` : ""}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-muted-foreground">
                    {String(log.admin_id).slice(0, 8)}...
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-muted-foreground max-w-xs truncate">
                    {JSON.stringify(log.details ?? {})}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
