import { createClient } from "@/lib/supabase/server";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, normalizeImageUrl, FALLBACK_PRODUCT_IMAGE } from "@/lib/utils";
import Image from "next/image";

export const dynamic = "force-dynamic";

interface SearchAuction {
  id: string;
  start_price: number;
  current_price: number | null;
  bid_count: number;
  starts_at: string;
  ends_at: string;
  status: string;
  buy_now_price: number | null;
  product: {
    id: string;
    product_code: number;
    title: string;
    category: string;
    condition: string;
    governorate: string | null;
    image_url: string;
  } | null;
}

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; category?: string; sort?: string; buy_now?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const t = await getTranslations("storefront");
  const supabase = await createClient();

  const q = (sp.q ?? "").trim();
  const category = (sp.category ?? "").trim();
  const sort = sp.sort ?? "ending";
  const buyNowOnly = sp.buy_now === "1";

  let query = supabase
    .from("auctions")
    .select(
      "id, start_price, current_price, bid_count, starts_at, ends_at, status, buy_now_price, product:products!inner(id, product_code, title, category, condition, governorate, image_url)",
    )
    .eq("status", "open");

  if (category && category !== "all") {
    query = query.eq("product.category", category);
  }
  if (buyNowOnly) {
    query = query.not("buy_now_price", "is", null);
  }
  if (q) {
    query = query.ilike("product.title", `%${q}%`);
  }

  if (sort === "bids") {
    query = query.order("bid_count", { ascending: false });
  } else if (sort === "price_asc") {
    query = query.order("current_price", { ascending: true, nullsFirst: true });
  } else {
    query = query.order("ends_at", { ascending: true });
  }

  const { data } = await query.limit(48);
  const items = (data as unknown as SearchAuction[] | null) ?? [];

  return (
    <div className="space-y-6">
      <form method="GET" className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-4">
        <Input
          name="q"
          defaultValue={q}
          placeholder={t("searchPlaceholder")}
          className="sm:col-span-2"
        />
        <select
          name="sort"
          defaultValue={sort}
          className="min-h-[44px] rounded-md border border-border bg-elevated px-3 text-sm text-ink-primary"
        >
          <option value="ending">{t("endingSoon")}</option>
          <option value="bids">{t("mostBidded")}</option>
          <option value="price_asc">{locale === "ar" ? "الأقل سعراً" : "Price: Low to High"}</option>
        </select>
        <Button type="submit">{locale === "ar" ? "بحث وتصفية" : "Search & Filter"}</Button>
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((a) => {
          const price = a.current_price ?? a.start_price;
          const img = normalizeImageUrl(a.product?.image_url) || FALLBACK_PRODUCT_IMAGE;
          return (
            <Card key={a.id} className="flex flex-col overflow-hidden">
              <div className="relative h-44 w-full bg-elevated">
                <Image
                  src={img}
                  alt={a.product?.title ?? "Mazadna"}
                  fill
                  sizes="(max-width: 640px) 100vw, 25vw"
                  className="object-cover"
                />
                {a.buy_now_price ? (
                  <Badge variant="warning" className="absolute end-2.5 top-2.5">
                    {locale === "ar" ? "اشتر الآن" : "Buy Now"}
                  </Badge>
                ) : null}
              </div>
              <CardHeader className="pb-2">
                <div className="text-xs text-ink-muted">
                  #{a.product?.product_code} · {a.product?.category}
                </div>
                <CardTitle className="line-clamp-2 text-base">{a.product?.title}</CardTitle>
              </CardHeader>
              <CardContent className="mt-auto flex items-end justify-between">
                <span className="tabular-nums text-lg font-extrabold text-emerald">
                  {formatMoney(price, locale)}
                </span>
                <Button asChild size="sm">
                  <Link href={`/auctions/${a.id}`}>{t("enterAuction")}</Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
