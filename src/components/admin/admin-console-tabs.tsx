"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Bell,
  Package,
  ShoppingBag,
  Trophy,
  Users,
  Store,
  Activity,
  CheckCircle2,
  XCircle,
  Trash2,
  Crown,
  Search,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/utils";
import {
  AdminNotificationsPanel,
  type AdminNotificationItem,
} from "@/components/admin/admin-notifications-panel";
import {
  AdminProductsManager,
  type AdminProductRow,
} from "@/components/admin/admin-products-manager";
import {
  updateOrderStatusAction,
  updateSellerKycAction,
  deleteAdminCustomerAction,
  upgradeCustomerRoleAction,
} from "@/app/actions/admin";

type TabKey = "overview" | "products" | "orders" | "winners" | "customers" | "sellers" | "logs";

export interface AdminCustomerRow {
  id: string;
  full_name: string | null;
  phone: string | null;
  created_at: string;
  orderCount: number;
  totalSpent: number;
}

export interface AdminConsoleTabsProps {
  locale: string;
  initialNotifications: AdminNotificationItem[];
  products: AdminProductRow[];
  orders: {
    id: string;
    total_amount: number;
    status: string;
    payment_method: string | null;
    created_at: string;
  }[];
  winners: {
    id: string;
    status: string;
    current_price: number | null;
    start_price: number;
    winner_id: string | null;
    ends_at: string;
    product_title?: string;
  }[];
  customers: AdminCustomerRow[];
  sellers: {
    id: string;
    store_name: string;
    kyc_status: string;
    commission_rate: number;
    created_at: string;
  }[];
  logs: {
    id: string;
    actor: string | null;
    action: string;
    created_at: string;
  }[];
}

export function AdminConsoleTabs({
  locale,
  initialNotifications,
  products,
  orders,
  winners,
  customers,
  sellers,
  logs,
}: AdminConsoleTabsProps) {
  const isAr = locale === "ar";
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerSort, setCustomerSort] = useState<"spent" | "orders" | "newest">("spent");

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count?: number }[] = [
    {
      key: "overview",
      label: isAr ? "الإشعارات المباشرة" : "Notifications",
      icon: <Bell className="h-4 w-4" />,
    },
    {
      key: "products",
      label: isAr ? "المنتجات والمزادات" : "Products",
      icon: <Package className="h-4 w-4" />,
      count: products.length,
    },
    {
      key: "orders",
      label: isAr ? "الدفع والشحن" : "Orders & Shipping",
      icon: <ShoppingBag className="h-4 w-4" />,
      count: orders.length,
    },
    {
      key: "winners",
      label: isAr ? "الفائزون بالمزادات" : "Winners",
      icon: <Trophy className="h-4 w-4" />,
      count: winners.length,
    },
    {
      key: "customers",
      label: isAr ? "العملاء والترقية" : "Customers & Tiers",
      icon: <Users className="h-4 w-4" />,
      count: customers.length,
    },
    {
      key: "sellers",
      label: isAr ? "البائعون (KYC)" : "Sellers (KYC)",
      icon: <Store className="h-4 w-4" />,
      count: sellers.length,
    },
    {
      key: "logs",
      label: isAr ? "سجل النشاط" : "Audit Log",
      icon: <Activity className="h-4 w-4" />,
      count: logs.length,
    },
  ];

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return (
          (c.full_name ?? "").toLowerCase().includes(q) ||
          (c.phone ?? "").toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (customerSort === "spent") return b.totalSpent - a.totalSpent;
        if (customerSort === "orders") return b.orderCount - a.orderCount;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
  }, [customers, customerSearch, customerSort]);

  const getTierBadge = (totalSpent: number, orderCount: number) => {
    if (totalSpent >= 50000 || orderCount >= 10) {
      return { label: "VIP", variant: "default" as const };
    }
    if (totalSpent >= 15000 || orderCount >= 5) {
      return { label: isAr ? "ذهبي" : "Gold", variant: "warning" as const };
    }
    if (totalSpent >= 3000 || orderCount >= 2) {
      return { label: isAr ? "فضي" : "Silver", variant: "secondary" as const };
    }
    return { label: isAr ? "عادي" : "Standard", variant: "secondary" as const };
  };

  const handleOrderStatus = (id: string, status: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateOrderStatusAction(id, status);
      if (res?.error) setFeedback(res.error);
      else setFeedback(isAr ? "تم تحديث حالة الطلب" : "Order status updated");
    });
  };

  const handleSellerKyc = (id: string, status: "verified" | "rejected") => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateSellerKycAction(id, status);
      if (res?.error) setFeedback(res.error);
      else setFeedback(isAr ? "تم تحديث حالة البائع" : "Seller KYC updated");
    });
  };

  const handleUpgradeCustomer = (id: string, role: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await upgradeCustomerRoleAction(id, role);
      if (res?.error) setFeedback(res.error);
      else setFeedback(isAr ? `تمت ترقية العميل إلى ${role}` : `Customer upgraded to ${role}`);
    });
  };

  const handleDeleteCustomer = (id: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteAdminCustomerAction(id);
      if (res?.error) setFeedback(res.error);
      else setFeedback(isAr ? "تم حذف العميل" : "Customer deleted");
    });
  };

  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      {/* Sidebar: Right in RTL (ar), Left in LTR (en) */}
      <aside className="w-full shrink-0 lg:w-64">
        <Card>
          <CardContent className="flex flex-row flex-wrap gap-1.5 p-2 lg:flex-col">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setFeedback(null);
                }}
                className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                  activeTab === tab.key
                    ? "bg-emerald text-white"
                    : "text-ink-muted hover:bg-elevated hover:text-ink"
                }`}
              >
                <span className="flex items-center gap-2">
                  {tab.icon}
                  <span>{tab.label}</span>
                </span>
                {tab.count !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                      activeTab === tab.key ? "bg-white/20 text-white" : "bg-elevated text-ink-muted"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </CardContent>
        </Card>
      </aside>

      {/* Main Content Area */}
      <div className="min-w-0 flex-1 space-y-4">
        {feedback && (
          <div className="rounded-lg border border-border bg-surface px-4 py-2 text-sm">
            {feedback}
          </div>
        )}

        {activeTab === "overview" && (
          <AdminNotificationsPanel locale={locale} initialNotifications={initialNotifications} />
        )}

        {activeTab === "products" && <AdminProductsManager locale={locale} products={products} />}

        {activeTab === "orders" && (
          <Card>
            <CardHeader>
              <CardTitle>{isAr ? "إدارة الطلبات والدفع والشحن" : "Orders & Shipping"}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border text-sm">
              {!orders.length ? (
                <p className="text-ink-muted">{isAr ? "لا توجد طلبات" : "No orders"}</p>
              ) : (
                orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <span className="font-mono text-xs">{o.id.slice(0, 8)}</span>
                      <span className="ms-2 text-xs text-ink-muted">{o.payment_method ?? "-"}</span>
                      <span className="ms-3 font-bold text-emerald">
                        {formatMoney(Number(o.total_amount), locale)}
                      </span>
                      <span className="ms-3 text-xs text-ink-muted">
                        {new Date(o.created_at).toLocaleDateString(isAr ? "ar-EG" : "en-US")}
                      </span>
                    </div>
                    <select
                      defaultValue={o.status}
                      disabled={isPending}
                      onChange={(e) => handleOrderStatus(o.id, e.target.value)}
                      className="h-8 rounded border border-border bg-surface px-2 text-xs text-ink"
                    >
                      <option value="pending">pending</option>
                      <option value="paid">paid</option>
                      <option value="shipped">shipped</option>
                      <option value="delivered">delivered</option>
                      <option value="cancelled">cancelled</option>
                    </select>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {activeTab === "winners" && (
          <Card>
            <CardHeader>
              <CardTitle>{isAr ? "الفائزون بالمزادات" : "Auction Winners"}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border text-sm">
              {!winners.length ? (
                <p className="text-ink-muted">
                  {isAr ? "لا يوجد فائزون بعد" : "No auction winners yet"}
                </p>
              ) : (
                winners.map((w) => (
                  <div key={w.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <span className="font-semibold">{w.product_title ?? w.id.slice(0, 8)}</span>
                      <span className="ms-2 font-mono text-xs text-ink-muted">
                        {w.winner_id ? `Winner: ${w.winner_id.slice(0, 8)}` : "-"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald">
                        {formatMoney(Number(w.current_price ?? w.start_price), locale)}
                      </span>
                      <Badge variant="secondary">{w.status}</Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {activeTab === "customers" && (
          <div className="space-y-4">
            <Card>
              <CardContent className="flex flex-wrap items-center gap-3 pt-4">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-ink-muted" />
                  <Input
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="ps-9"
                    placeholder={isAr ? "بحث بالاسم أو الموبايل..." : "Search name or phone..."}
                  />
                </div>
                <select
                  value={customerSort}
                  onChange={(e) => setCustomerSort(e.target.value as typeof customerSort)}
                  className="h-10 rounded-md border border-border bg-surface px-3 text-sm text-ink"
                >
                  <option value="spent">
                    {isAr ? "ترتيب: الأعلى إنفاقاً (المبلغ)" : "Sort: Highest Spent"}
                  </option>
                  <option value="orders">
                    {isAr ? "ترتيب: الأكثر شراءً (عدد المرات)" : "Sort: Most Orders"}
                  </option>
                  <option value="newest">{isAr ? "ترتيب: الأحدث" : "Sort: Newest"}</option>
                </select>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {isAr
                    ? `إدارة العملاء والترقية (${filteredCustomers.length})`
                    : `Customers & Tier Upgrades (${filteredCustomers.length})`}
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-border text-sm">
                {!filteredCustomers.length ? (
                  <p className="text-ink-muted">{isAr ? "لا يوجد عملاء" : "No customers"}</p>
                ) : (
                  filteredCustomers.map((c) => {
                    const tier = getTierBadge(c.totalSpent, c.orderCount);
                    return (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">{c.full_name ?? "-"}</span>
                            <Badge variant={tier.variant}>{tier.label}</Badge>
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-3 text-xs text-ink-muted">
                            <span>{c.phone ?? "-"}</span>
                            <span>
                              {isAr ? "مرات الشراء:" : "Orders:"}{" "}
                              <strong className="text-ink">{c.orderCount}</strong>
                            </span>
                            <span>
                              {isAr ? "إجمالي المبلغ:" : "Total Spent:"}{" "}
                              <strong className="text-emerald">
                                {formatMoney(c.totalSpent, locale)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            defaultValue=""
                            disabled={isPending}
                            onChange={(e) => {
                              if (e.target.value) handleUpgradeCustomer(c.id, e.target.value);
                            }}
                            className="h-8 rounded border border-border bg-surface px-2 text-xs text-ink"
                          >
                            <option value="" disabled>
                              {isAr ? "ترقية إلى..." : "Upgrade to..."}
                            </option>
                            <option value="vip">VIP</option>
                            <option value="seller">{isAr ? "بائع (Seller)" : "Seller"}</option>
                            <option value="moderator">{isAr ? "مشرف (Moderator)" : "Moderator"}</option>
                          </select>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleUpgradeCustomer(c.id, "vip")}
                            title={isAr ? "ترقية فورية إلى VIP" : "Upgrade to VIP"}
                            className="rounded p-1.5 text-amber-500 hover:bg-amber-500/10"
                          >
                            <Crown className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleDeleteCustomer(c.id)}
                            title={isAr ? "حذف العميل" : "Delete Customer"}
                            className="rounded p-1.5 text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {activeTab === "sellers" && (
          <Card>
            <CardHeader>
              <CardTitle>{isAr ? "إدارة البائعين (KYC)" : "Sellers Management"}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border text-sm">
              {!sellers.length ? (
                <p className="text-ink-muted">
                  {isAr ? "لا يوجد بائعون مسجلون بعد" : "No sellers registered yet"}
                </p>
              ) : (
                sellers.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-semibold">{s.store_name}</span>
                      <Badge
                        variant={s.kyc_status === "verified" ? "default" : "warning"}
                        className="ms-2"
                      >
                        {s.kyc_status}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSellerKyc(s.id, "verified")}
                        title={isAr ? "توثيق" : "Verify"}
                        className="rounded p-1 text-emerald hover:bg-emerald/10"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleSellerKyc(s.id, "rejected")}
                        title={isAr ? "رفض" : "Reject"}
                        className="rounded p-1 text-red-500 hover:bg-red-500/10"
                      >
                        <XCircle className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        {activeTab === "logs" && (
          <Card>
            <CardHeader>
              <CardTitle>{isAr ? "سجل النشاط (Audit Log)" : "Activity Audit Log"}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border text-sm">
              {!logs.length ? (
                <p className="text-ink-muted">{isAr ? "لا توجد سجلات" : "No audit logs"}</p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-semibold">{l.action}</span>
                      <span className="ms-2 text-xs text-ink-muted">{l.actor ?? "-"}</span>
                    </div>
                    <span className="text-xs text-ink-muted">
                      {new Date(l.created_at).toLocaleString(isAr ? "ar-EG" : "en-US")}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
