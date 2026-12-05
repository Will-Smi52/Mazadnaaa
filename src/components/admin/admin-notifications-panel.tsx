"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCheck, Gavel, ShoppingBag, Store, Activity } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export interface AdminNotificationItem {
  id: string;
  type: "order" | "bid" | "seller" | "activity";
  title: string;
  detail: string;
  createdAt: string;
  read: boolean;
}

interface AdminNotificationsPanelProps {
  locale: string;
  initialNotifications: AdminNotificationItem[];
}

export function AdminNotificationsPanel({
  locale,
  initialNotifications,
}: AdminNotificationsPanelProps) {
  const isAr = locale === "ar";
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>(initialNotifications);

  useEffect(() => {
    const supabase = createClient();

    const pushNotification = (item: Omit<AdminNotificationItem, "read">) => {
      setNotifications((prev) => [{ ...item, read: false }, ...prev].slice(0, 20));
    };

    const channel = supabase
      .channel("admin-live-notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          const row = payload.new as { id?: string; total_amount?: number; status?: string };
          pushNotification({
            id: `order-${row.id ?? Date.now()}`,
            type: "order",
            title: isAr ? "طلب جديد" : "New Order",
            detail: `${row.id?.slice(0, 8) ?? ""} — ${row.total_amount ?? 0} (${row.status ?? "pending"})`,
            createdAt: new Date().toISOString(),
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "bids" },
        (payload) => {
          const row = payload.new as { id?: string; amount?: number; auction_id?: string };
          pushNotification({
            id: `bid-${row.id ?? Date.now()}`,
            type: "bid",
            title: isAr ? "مزايدة جديدة" : "New Bid",
            detail: `${row.amount ?? 0} — ${row.auction_id?.slice(0, 8) ?? ""}`,
            createdAt: new Date().toISOString(),
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "sellers" },
        (payload) => {
          const row = payload.new as { id?: string; store_name?: string };
          pushNotification({
            id: `seller-${row.id ?? Date.now()}`,
            type: "seller",
            title: isAr ? "طلب انضمام بائع" : "New Seller",
            detail: row.store_name ?? "",
            createdAt: new Date().toISOString(),
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "activity_log" },
        (payload) => {
          const row = payload.new as { id?: string; action?: string; actor?: string };
          pushNotification({
            id: `activity-${row.id ?? Date.now()}`,
            type: "activity",
            title: row.action ?? (isAr ? "نشاط جديد" : "New Activity"),
            detail: row.actor ?? "-",
            createdAt: new Date().toISOString(),
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAr]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const renderIcon = (type: AdminNotificationItem["type"]) => {
    switch (type) {
      case "order":
        return <ShoppingBag className="h-4 w-4 text-emerald" />;
      case "bid":
        return <Gavel className="h-4 w-4 text-amber-500" />;
      case "seller":
        return <Store className="h-4 w-4 text-blue-500" />;
      default:
        return <Activity className="h-4 w-4 text-ink-muted" />;
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-emerald" />
          <CardTitle>{isAr ? "إشعارات الإدارة المباشرة" : "Live Admin Notifications"}</CardTitle>
          {unreadCount > 0 && (
            <Badge variant="default" className="tabular-nums">
              {unreadCount}
            </Badge>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-ink-muted transition hover:text-ink"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            {isAr ? "تحديد الكل كمقروء" : "Mark all read"}
          </button>
        )}
      </CardHeader>
      <CardContent className="divide-y divide-border text-sm">
        {notifications.length === 0 ? (
          <p className="text-ink-muted">
            {isAr ? "لا توجد إشعارات حالياً" : "No notifications yet"}
          </p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`flex items-center justify-between gap-3 py-2.5 ${
                n.read ? "opacity-70" : "font-medium"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {renderIcon(n.type)}
                <div>
                  <span className="font-semibold">{n.title}</span>
                  {n.detail && <span className="ms-2 text-xs text-ink-muted">{n.detail}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!n.read && <span className="h-2 w-2 rounded-full bg-emerald" />}
                <span className="text-xs text-ink-muted">
                  {new Date(n.createdAt).toLocaleString(isAr ? "ar-EG" : "en-US")}
                </span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
