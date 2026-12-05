import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatMoney, formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminConsolePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isAr = locale === "ar";
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/login`);

  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) redirect(`/${locale}`);

  const [
    { count: productsCount },
    { count: auctionsCount },
    { count: ordersCount },
    { count: usersCount },
    { data: recentOrders },
    { data: recentLogs },
    { data: pendingSellers },
  ] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("auctions").select("id", { count: "exact", head: true }),
    supabase.from("orders").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase
      .from("orders")
      .select("id, total_amount, status, payment_method, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("activity_log")
      .select("id, actor, action, created_at")
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("sellers")
      .select("id, store_name, kyc_status, commission_rate, created_at")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const stats = [
    { label: isAr ? "المنتجات" : "Products", value: productsCount ?? 0 },
    { label: isAr ? "المزادات" : "Auctions", value: auctionsCount ?? 0 },
    { label: isAr ? "الطلبات" : "Orders", value: ordersCount ?? 0 },
    { label: isAr ? "العملاء" : "Users", value: usersCount ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">
          {isAr ? "لوحة إدارة مزادنا (Super Admin)" : "Mazadna Admin Console"}
        </h1>
        <Badge>RBAC Verified</Badge>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="pb-1">
              <div className="text-xs text-ink-muted">{s.label}</div>
            </CardHeader>
            <CardContent>
              <div className="tabular-nums text-3xl font-extrabold text-emerald">
                {formatNumber(s.value, locale)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{isAr ? "أحدث الطلبات والشحن" : "Recent Orders"}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {!recentOrders?.length ? (
              <p className="text-ink-muted">{isAr ? "لا توجد طلبات" : "No orders"}</p>
            ) : (
              recentOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <span className="font-mono text-xs">{o.id.slice(0, 8)}</span>
                    <span className="ms-2 text-xs text-ink-muted">{o.payment_method ?? "-"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums font-bold text-emerald">
                      {formatMoney(Number(o.total_amount), locale)}
                    </span>
                    <Badge variant="secondary">{o.status}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{isAr ? "البائعون (Marketplace)" : "Sellers (Marketplace)"}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-sm">
            {!pendingSellers?.length ? (
              <p className="text-ink-muted">
                {isAr ? "لا يوجد بائعون مسجلون بعد" : "No sellers registered yet"}
              </p>
            ) : (
              pendingSellers.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2.5">
                  <span className="font-semibold">{s.store_name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-ink-muted">{s.commission_rate}%</span>
                    <Badge variant={s.kyc_status === "verified" ? "default" : "warning"}>
                      {s.kyc_status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{isAr ? "سجل النشاط (Audit Log)" : "Activity Audit Log"}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {!recentLogs?.length ? (
            <p className="text-ink-muted">{isAr ? "لا توجد سجلات" : "No audit logs"}</p>
          ) : (
            recentLogs.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold">{l.action}</span>
                  <span className="ms-2 text-xs text-ink-muted">{l.actor ?? "-"}</span>
                </div>
                <span className="text-xs text-ink-muted">
                  {new Date(l.created_at as string).toLocaleString(isAr ? "ar-EG" : "en-US")}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
