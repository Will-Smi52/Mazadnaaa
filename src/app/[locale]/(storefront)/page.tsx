import { createClient } from "@/lib/supabase/server";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/routing";
import { formatMoney, normalizeImageUrl, FALLBACK_PRODUCT_IMAGE } from "@/lib/utils";
import Image from "next/image";

export const revalidate = 30;

interface AuctionRow {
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
    product_code: number | null;
    title: string;
    category: string;
    image_url: string;
    slug: string | null;
  } | null;
}

export default async function StorefrontPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("storefront");
  const supabase = await createClient();

  const { data: auctions } = await supabase
    .from("auctions")
    .select(
      "id, start_price, current_price, bid_count, starts_at, ends_at, status, buy_now_price, product:products(id, product_code, title, category, image_url, slug)",
    )
    .eq("status", "open")
    .order("ends_at", { ascending: true })
    .limit(48);

  const items = (auctions as unknown as AuctionRow[] | null) ?? [];
  const now = Date.now();
  const live = items.filter(
    (a) => new Date(a.starts_at).getTime() <= now && new Date(a.ends_at).getTime() > now,
  );
  const upcoming = items.filter((a) => new Date(a.starts_at).getTime() > now);

  return (
    <div className="space-y-10">
      <section className="rounded-lg border border-border bg-surface p-6 sm:p-10">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
            {t("heroTitle")}
          </h1>
          <p className="mt-3 text-sm text-ink-secondary sm:text-base">{t("heroSubtitle")}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-ink-secondary">
            <Badge>{t("trustSecurePay")}</Badge>
            <Badge variant="secondary">{t("trustVerified")}</Badge>
            <Badge variant="secondary">{t("trustShipping")}</Badge>
          </div>
        </div>
      </section>

      <section aria-labelledby="live-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="live-heading" className="text-xl font-bold">
            {t("liveAuctions")}
          </h2>
          <Button asChild variant="outline" size="sm">
            <Link href="/search">{t("endingSoon")}</Link>
          </Button>
        </div>

        {live.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-ink-muted">
              {t("emptyLive")}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {live.map((a) => {
              const price = a.current_price ?? a.start_price;
              const img = normalizeImageUrl(a.product?.image_url) || FALLBACK_PRODUCT_IMAGE;
              return (
                <Card key={a.id} className="flex flex-col overflow-hidden">
                  <div className="relative h-44 w-full bg-elevated">
                    <Image
                      src={img}
                      alt={a.product?.title ?? "Mazadna"}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover"
                    />
                    <Badge className="absolute start-2.5 top-2.5">{t("liveBadge")}</Badge>
                  </div>
                  <CardHeader className="pb-2">
                    <div className="text-xs text-ink-muted">
                      {a.product?.product_code ? `#${a.product.product_code} · ` : ""}
                      {a.product?.category}
                    </div>
                    <CardTitle className="line-clamp-2 text-base">
                      {a.product?.title ?? "-"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="mt-auto flex items-end justify-between gap-2">
                    <div>
                      <div className="text-xs text-ink-muted">
                        {a.bid_count > 0 ? t("currentPrice") : t("startPrice")}
                      </div>
                      <div className="tabular-nums text-lg font-extrabold text-emerald">
                        {formatMoney(price, locale)}
                      </div>
                    </div>
                    <Button asChild size="sm">
                      <Link href={`/auctions/${a.id}`}>{t("enterAuction")}</Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {upcoming.length > 0 ? (
        <section aria-labelledby="upcoming-heading">
          <h2 id="upcoming-heading" className="mb-4 text-xl font-bold">
            {t("upcomingAuctions")}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.map((a) => {
              const img = normalizeImageUrl(a.product?.image_url) || FALLBACK_PRODUCT_IMAGE;
              return (
                <Card key={a.id} className="flex flex-col overflow-hidden">
                  <div className="relative h-40 w-full bg-elevated">
                    <Image
                      src={img}
                      alt={a.product?.title ?? "Mazadna"}
                      fill
                      sizes="(max-width: 640px) 100vw, 25vw"
                      className="object-cover"
                    />
                  </div>
                  <CardHeader className="pb-2">
                    <CardTitle className="line-clamp-2 text-base">
                      {a.product?.title ?? "-"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="mt-auto flex items-center justify-between">
                    <span className="tabular-nums font-bold text-emerald">
                      {formatMoney(a.start_price, locale)}
                    </span>
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/auctions/${a.id}`}>{t("viewDetails")}</Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
