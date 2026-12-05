"use client";

import { useState, useTransition } from "react";
import {
  Bell,
  Package,
  ShoppingBag,
  Trophy,
  Users,
  Activity,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/utils";
import {
  AdminNotificationsPanel,
  type AdminNotificationItem,
} from "@/components/admin/admin-notifications-panel";
import {
  createAdminProductAction,
  deleteAdminProductAction,
  updateOrderStatusAction,
  updateSellerKycAction,
} from "@/app/actions/admin";

type TabKey = "overview" | "products" | "orders" | "winners" | "users" | "logs";

export interface AdminConsoleTabsProps {
  locale: string;
  initialNotifications: AdminNotificationItem[];
  products: {
    id: string;
    product_code: number;
    title: string;
    category: string;
    condition: string;
    created_at: string;
  }[];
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
  customers: {
    id: string;
    full_name: string | null;
    phone: string | null;
    created_at: string;
  }[];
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

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    {
      key: "overview",
      label: isAr ? "الإشعارات" : "Notifications",
      icon: <Bell className="h-4 w-4" />,
    },
    {
      key: "products",
      label: isAr ? "المنتجات والمزادات" : "Products",
      icon: <Package className="h-4 w-4" />,
    },
    {
      key: "orders",
      label: isAr ? "الدفع والشحن" : "Orders & Shipping",
      icon: <ShoppingBag className="h-4 w-4" />,
    },
    {
      key: "winners",
      label: isAr ? "الفائزون" : "Winners",
      icon: <Trophy className="h-4 w-4" />,
    },
    {
      key: "users",
      label: isAr ? "العملاء والبائعون" : "Users & Sellers",
      icon: <Users className="h-4 w-4" />,
    },
    {
      key: "logs",
      label: isAr ? "سجل النشاط" : "Audit Log",
      icon: <Activity className="h-4 w-4" />,
    },
  ];

  const handleCreateProduct = (formData: FormData) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await createAdminProductAction(formData);
      if (res?.error) {
        setFeedback(res.error);
      } else {
        setFeedback(isAr ? "تمت إضافة المنتج بنجاح" : "Product created successfully");
      }
    });
  };

  const handleDeleteProduct = (id: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteAdminProductAction(id);
      if (res?.error) setFeedback(res.error);
    });
  };

  const handleOrderStatus = (id: string, status: string) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateOrderStatusAction(id, status);
      if (res?.error) setFeedback(res.error);
    });
  };

  const handleSellerKyc = (id: string, status: "verified" | "rejected") => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateSellerKycAction(id, status);
      if (res?.error) setFeedback(res.error);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              activeTab === tab.key
                ? "bg-emerald text-white"
                : "bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-lg border border-border bg-surface px-4 py-2 text-sm">
          {feedback}
        </div>
      )}

      {activeTab === "overview" && (
        <AdminNotificationsPanel locale={locale} initialNotifications={initialNotifications} />
      )}

      {activeTab === "products" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-emerald" />
                {isAr ? "إضافة منتج / مزاد جديد" : "Add Product / Auction"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form action={handleCreateProduct} className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Input
                  name="title"
                  required
                  placeholder={isAr ? "اسم المنتج *" : "Product title *"}
                />
                <Input
                  name="category"
                  placeholder={isAr ? "التصنيف (مثلاً: إلكترونيات)" : "Category"}
                />
                <select
                  name="condition"
                  defaultValue="used"
                  className="h-10 rounded-md border border-border bg-background px-3 text-sm"
                >
                  <option value="new">{isAr ? "جديد" : "New"}</option>
                  <option value="used">{isAr ? "مستعمل" : "Used"}</option>
                  <option value="refurbished">{isAr ? "مجدد" : "Refurbished"}</option>
                </select>
                <Input
                  name="image_url"
                  placeholder={isAr ? "رابط الصورة (اختياري)" : "Image URL (optional)"}
                />
                <Input
                  name="start_price"
                  type="number"
                  min="0"
                  placeholder={isAr ? "سعر بداية المزاد (اختياري)" : "Auction start price"}
                />
                <Input name="ends_at" type="datetime-local" />
                <Input
                  name="description"
                  className="md:col-span-2"
                  placeholder={isAr ? "وصف المنتج" : "Description"}
                />
                <Button type="submit" disabled={isPending}>
                  {isPending
                    ? isAr
                      ? "جاري الحفظ..."
                      : "Saving..."
                    : isAr
                      ? "إضافة المنتج"
                      : "Create Product"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{isAr ? "قائمة المنتجات" : "Products List"}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border text-sm">
              {!products.length ? (
                <p className="text-ink-muted">
                  {isAr ? "لا توجد منتجات بعد" : "No products yet"}
                </p>
              ) : (
                products.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <span className="font-mono text-xs text-ink-muted">#{p.product_code}</span>
                      <span className="ms-2 font-semibold">{p.title}</span>
                      <Badge variant="secondary" className="ms-2">
                        {p.category}
                      </Badge>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteProduct(p.id)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isAr ? "حذف" : "Delete"}
                    </button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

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
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      defaultValue={o.status}
                      disabled={isPending}
                      onChange={(e) => handleOrderStatus(o.id, e.target.value)}
                      className="h-8 rounded border border-border bg-background px-2 text-xs"
                    >
                      <option value="pending">pending</option>
                      <option value="paid">paid</option>
                      <option value="shipped">shipped</option>
                      <option value="delivered">delivered</option>
                      <option value="cancelled">cancelled</option>
                    </select>
                  </div>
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
                    <span className="font-semibold">
                      {w.product_title ?? w.id.slice(0, 8)}
                    </span>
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

      {activeTab === "users" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{isAr ? "العملاء المسجلون" : "Registered Customers"}</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border text-sm">
              {!customers.length ? (
                <p className="text-ink-muted">{isAr ? "لا يوجد عملاء" : "No customers"}</p>
              ) : (
                customers.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-semibold">{c.full_name ?? "-"}</span>
                      <span className="ms-2 text-xs text-ink-muted">{c.phone ?? ""}</span>
                    </div>
                    <span className="font-mono text-xs text-ink-muted">{c.id.slice(0, 8)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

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
        </div>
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
  );
}
