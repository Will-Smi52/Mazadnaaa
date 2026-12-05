import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatMoney, formatNumber } from "@/lib/utils";
import { type AdminNotificationItem } from "@/components/admin/admin-notifications-panel";
import { AdminConsoleTabs } from "@/components/admin/admin-console-tabs";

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
    { data: products },
    { data: closedAuctions },
    { data: customers },
  ] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("auctions").select("id", { count: "exact", head: true }),
    supabase.from("orders").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase
      .from("orders")
      .select("id, user_id, total_amount, status, payment_method, created_at")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("activity_log")
      .select("id, actor, action, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("sellers")
      .select("id, store_name, kyc_status, commission_rate, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("products")
      .select("id, product_code, title, category, condition, description, image_url, images, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("auctions")
      .select("id, status, current_price, start_price, winner_id, ends_at")
      .not("winner_id", "is", null)
      .order("ends_at", { ascending: false })
      .limit(25),
    supabase
      .from("profiles")
      .select("id, full_name, phone, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const customerStats = new Map<string, { orderCount: number; totalSpent: number }>();
  for (const o of recentOrders ?? []) {
    const uid = (o as { user_id?: string | null }).user_id;
    if (!uid) continue;
    const prev = customerStats.get(uid) ?? { orderCount: 0, totalSpent: 0 };
    customerStats.set(uid, {
      orderCount: prev.orderCount + 1,
      totalSpent: prev.totalSpent + Number(o.total_amount ?? 0),
    });
  }

  const enrichedCustomers = (customers ?? []).map((c) => {
    const st = customerStats.get(c.id) ?? { orderCount: 0, totalSpent: 0 };
    return {
      ...c,
      orderCount: st.orderCount,
      totalSpent: st.totalSpent,
    };
  });

  const stats = [
    { label: isAr ? "المنتجات" : "Products", value: productsCount ?? 0 },
    { label: isAr ? "المزادات" : "Auctions", value: auctionsCount ?? 0 },
    { label: isAr ? "الطلبات" : "Orders", value: ordersCount ?? 0 },
    { label: isAr ? "العملاء" : "Users", value: usersCount ?? 0 },
  ];

  const initialNotifications: AdminNotificationItem[] = [
    ...(recentOrders ?? []).slice(0, 5).map((o) => ({
      id: `order-${o.id}`,
      type: "order" as const,
      title: isAr ? "طلب جديد" : "New Order",
      detail: `${o.id.slice(0, 8)} — ${formatMoney(Number(o.total_amount), locale)} (${o.status})`,
      createdAt: o.created_at as string,
      read: true,
    })),
    ...(recentLogs ?? []).slice(0, 5).map((l) => ({
      id: `activity-${l.id}`,
      type: "activity" as const,
      title: String(l.action),
      detail: String(l.actor ?? "-"),
      createdAt: l.created_at as string,
      read: true,
    })),
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);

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

      <AdminConsoleTabs
        locale={locale}
        initialNotifications={initialNotifications}
        products={products ?? []}
        orders={recentOrders ?? []}
        winners={closedAuctions ?? []}
        customers={enrichedCustomers}
        sellers={pendingSellers ?? []}
        logs={recentLogs ?? []}
      />
    </div>
  );
}
