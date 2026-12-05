import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AccountPage({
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

  if (!user) {
    redirect(`/${locale}/login`);
  }

  const [{ data: profile }, { data: orders }, { data: bids }, { data: watchlist }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase
        .from("orders")
        .select("id, total_amount, status, payment_method, created_at, auction:auctions(product:products(title, product_code))")
        .eq("buyer_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("bids")
        .select("id, amount, created_at, auction:auctions(id, product:products(title))")
        .eq("bidder_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("watchlist")
        .select("auction_id, auction:auctions(id, current_price, start_price, product:products(title))")
        .eq("user_id", user.id)
        .limit(20),
    ]);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">{isAr ? "حسابي وطلباتي" : "My Account & Orders"}</h1>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{isAr ? "بيانات الحساب" : "Profile Details"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div>
              <strong>{isAr ? "الاسم:" : "Name:"}</strong> {profile?.display_name ?? "-"}
            </div>
            <div>
              <strong>{isAr ? "البريد:" : "Email:"}</strong>{" "}
              <span dir="ltr">{profile?.email ?? user.email}</span>
            </div>
            <div>
              <strong>{isAr ? "الموبايل:" : "Phone:"}</strong>{" "}
              <span dir="ltr">{profile?.phone ?? "-"}</span>{" "}
              <Badge variant={profile?.phone_verified ? "default" : "secondary"}>
                {profile?.phone_verified
                  ? isAr
                    ? "موثّق"
                    : "Verified"
                  : isAr
                    ? "غير موثّق"
                    : "Unverified"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{isAr ? "قائمة المراقبة" : "Watchlist"}</CardTitle>
          </CardHeader>
          <CardContent>
            {!watchlist?.length ? (
              <p className="text-sm text-ink-muted">
                {isAr ? "لا توجد مزادات في المراقبة" : "No watched auctions"}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {watchlist.map((w) => {
                  const auc = w.auction as unknown as {
                    id: string;
                    current_price: number | null;
                    start_price: number;
                    product: { title: string } | null;
                  } | null;
                  return (
                    <li key={w.auction_id} className="flex justify-between">
                      <span>{auc?.product?.title ?? "-"}</span>
                      <span className="tabular-nums font-bold text-emerald">
                        {formatMoney(auc?.current_price ?? auc?.start_price ?? 0, locale)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{isAr ? "الطلبات والمدفوعات" : "Orders & Payments"}</CardTitle>
        </CardHeader>
        <CardContent>
          {!orders?.length ? (
            <p className="text-sm text-ink-muted">{isAr ? "لا توجد طلبات بعد" : "No orders yet"}</p>
          ) : (
            <div className="divide-y divide-border text-sm">
              {orders.map((o) => {
                const auc = o.auction as unknown as {
                  product: { title: string; product_code: number } | null;
                } | null;
                return (
                  <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <div className="font-bold">{auc?.product?.title ?? "-"}</div>
                      <div className="text-xs text-ink-muted">#{auc?.product?.product_code}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="tabular-nums font-bold text-emerald">
                        {formatMoney(Number(o.total_amount), locale)}
                      </span>
                      <Badge>{o.status}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{isAr ? "سجل مزايداتي" : "My Bid History"}</CardTitle>
        </CardHeader>
        <CardContent>
          {!bids?.length ? (
            <p className="text-sm text-ink-muted">{isAr ? "لم تزايد بعد" : "No bids placed yet"}</p>
          ) : (
            <div className="divide-y divide-border text-sm">
              {bids.map((b) => {
                const auc = b.auction as unknown as {
                  product: { title: string } | null;
                } | null;
                return (
                  <div key={b.id} className="flex items-center justify-between py-2">
                    <span>{auc?.product?.title ?? "-"}</span>
                    <span className="tabular-nums font-bold text-emerald">
                      {formatMoney(Number(b.amount), locale)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
