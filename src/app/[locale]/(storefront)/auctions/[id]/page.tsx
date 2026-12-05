import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AuctionRoom, type AuctionRoomProps, type PublicBidRow } from "@/components/auction/auction-room";
import { normalizeImageUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("auctions")
    .select("id, start_price, current_price, product:products(title, description, image_url)")
    .eq("id", id)
    .maybeSingle();

  if (!data) return { title: "Auction" };
  const prod = data.product as unknown as {
    title: string;
    description: string;
    image_url: string;
  } | null;

  return {
    title: prod?.title ?? "Auction",
    description: prod?.description?.slice(0, 160),
    alternates: {
      languages: {
        ar: `/ar/auctions/${id}`,
        en: `/en/auctions/${id}`,
      },
    },
    openGraph: {
      title: prod?.title ?? "Mazadna",
      description: prod?.description?.slice(0, 160),
      images: prod?.image_url ? [normalizeImageUrl(prod.image_url)] : [],
      locale: locale === "ar" ? "ar_EG" : "en_US",
    },
  };
}

export default async function AuctionPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const supabase = await createClient();

  const { data: auction } = await supabase
    .from("auctions")
    .select(
      "id, start_price, min_increment, current_price, bid_count, starts_at, ends_at, status, reserve_met, buy_now_price, product:products(id, product_code, title, description, category, condition, image_url, images, estimate_min, estimate_max)",
    )
    .eq("id", id)
    .maybeSingle();

  if (!auction) notFound();

  const [{ data: bids }, { data: authData }] = await Promise.all([
    supabase
      .from("public_auction_bids")
      .select("id, amount, is_auto_bid, created_at, bidder_name")
      .eq("auction_id", id)
      .order("id", { ascending: false })
      .limit(30),
    supabase.auth.getUser(),
  ]);

  let watched = false;
  if (authData.user) {
    const { data: w } = await supabase
      .from("watchlist")
      .select("auction_id")
      .eq("user_id", authData.user.id)
      .eq("auction_id", id)
      .maybeSingle();
    watched = Boolean(w);
  }

  const typedAuction = auction as unknown as AuctionRoomProps["auction"];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: typedAuction.product.title,
    description: typedAuction.product.description,
    sku: String(typedAuction.product.product_code),
    offers: {
      "@type": "Offer",
      priceCurrency: "EGP",
      price: typedAuction.current_price ?? typedAuction.start_price,
      availability:
        typedAuction.status === "open"
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <AuctionRoom
        locale={locale}
        serverNowIso={new Date().toISOString()}
        initialWatched={watched}
        isAuthenticated={Boolean(authData.user)}
        auction={typedAuction}
        initialBids={(bids as PublicBidRow[] | null) ?? []}
      />
    </>
  );
}
