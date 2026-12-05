"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Heart, Share2, ShieldCheck, Clock, Gavel } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { placeBidAction, toggleWatchlistAction } from "@/features/bids/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { computeMinIncrement, FALLBACK_PRODUCT_IMAGE, formatMoney, normalizeImageUrl } from "@/lib/utils";

export interface PublicBidRow {
  id: number;
  amount: number;
  is_auto_bid: boolean;
  created_at: string;
  bidder_name: string;
}

export interface AuctionRoomProps {
  locale: string;
  serverNowIso: string;
  initialWatched: boolean;
  isAuthenticated: boolean;
  auction: {
    id: string;
    start_price: number;
    min_increment: number;
    current_price: number | null;
    bid_count: number;
    starts_at: string;
    ends_at: string;
    status: string;
    reserve_met: boolean | null;
    buy_now_price: number | null;
    product: {
      id: string;
      product_code: number;
      title: string;
      description: string;
      category: string;
      condition: string;
      image_url: string;
      images: string[];
      estimate_min: number | null;
      estimate_max: number | null;
    };
  };
  initialBids: PublicBidRow[];
}

function formatCountdown(targetMs: number, nowMs: number, locale: string): string {
  const diff = targetMs - nowMs;
  if (diff <= 0) return locale === "ar" ? "انتهى" : "Ended";
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const core = `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  if (days > 0) return locale === "ar" ? `${days} يوم + ${core}` : `${days}d + ${core}`;
  return core;
}

export function AuctionRoom({
  locale,
  serverNowIso,
  initialWatched,
  isAuthenticated,
  auction: initialAuction,
  initialBids,
}: AuctionRoomProps) {
  const isAr = locale === "ar";
  const [auction, setAuction] = useState(initialAuction);
  const [bids, setBids] = useState<PublicBidRow[]>(initialBids);
  const [watched, setWatched] = useState(initialWatched);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [proxyMax, setProxyMax] = useState("");
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync client clock against server timestamp to eliminate device clock drift
  const clockOffset = useMemo(
    () => new Date(serverNowIso).getTime() - Date.now(),
    [serverNowIso],
  );
  const [nowMs, setNowMs] = useState(() => Date.now() + clockOffset);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now() + clockOffset);
    }, 1000);
    return () => clearInterval(timer);
  }, [clockOffset]);

  const currentPrice = auction.current_price ?? auction.start_price;
  const step = computeMinIncrement(currentPrice, auction.min_increment);
  const minNextBid = auction.bid_count === 0 ? auction.start_price : currentPrice + step;
  const [bidAmount, setBidAmount] = useState<number>(minNextBid);

  useEffect(() => {
    setBidAmount(minNextBid);
  }, [minNextBid]);

  // Supabase Realtime subscription
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`auction-room-${auction.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "auctions", filter: `id=eq.${auction.id}` },
        (payload) => {
          const next = payload.new as Partial<typeof auction>;
          setAuction((prev) => ({ ...prev, ...next }));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "bids", filter: `auction_id=eq.${auction.id}` },
        async () => {
          const { data } = await supabase
            .from("public_auction_bids")
            .select("id, amount, is_auto_bid, created_at, bidder_name")
            .eq("auction_id", auction.id)
            .order("id", { ascending: false })
            .limit(30);
          if (data) setBids(data as PublicBidRow[]);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [auction.id]);

  const gallery = useMemo(() => {
    const list: string[] = [];
    const primary = normalizeImageUrl(auction.product.image_url);
    if (primary) list.push(primary);
    for (const u of auction.product.images ?? []) {
      const normalized = normalizeImageUrl(u);
      if (normalized && !list.includes(normalized)) list.push(normalized);
    }
    return list.length > 0 ? list.slice(0, 6) : [FALLBACK_PRODUCT_IMAGE];
  }, [auction.product.image_url, auction.product.images]);

  const startMs = new Date(auction.starts_at).getTime();
  const endMs = new Date(auction.ends_at).getTime();
  const isLive = auction.status === "open" && nowMs >= startMs && nowMs < endMs;
  const isUrgent = isLive && endMs - nowMs < 60_000;

  const handlePlaceBid = async (customAmount?: number, useProxy?: boolean) => {
    setSubmitting(true);
    setStatusMsg(null);
    const amount = customAmount ?? bidAmount;
    const maxProxy = useProxy && proxyMax ? Number(proxyMax) : null;

    const result = await placeBidAction({
      auctionId: auction.id,
      amount,
      maxProxyAmount: maxProxy,
    });

    setSubmitting(false);
    if (!result.ok) {
      setStatusMsg({ text: result.error ?? "تعذر تسجيل المزايدة", ok: false });
      return;
    }
    setStatusMsg({
      text: isAr
        ? `تم تسجيل مزايدتك بنجاح (${formatMoney(result.data?.amount ?? amount, locale)})`
        : `Bid placed (${formatMoney(result.data?.amount ?? amount, locale)})`,
      ok: true,
    });
  };

  const handleWatchlist = async () => {
    const res = await toggleWatchlistAction(auction.id);
    if (res.ok) setWatched(res.watched);
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: auction.product.title, url: window.location.href });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setStatusMsg({ text: isAr ? "تم نسخ رابط المزاد" : "Auction link copied", ok: true });
      }
    } catch {
      // Ignore share cancellation
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Gallery & Product Info */}
      <div className="space-y-4 lg:col-span-7">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border bg-surface">
          <Image
            src={gallery[selectedImageIdx] ?? FALLBACK_PRODUCT_IMAGE}
            alt={auction.product.title}
            fill
            sizes="(max-width: 1024px) 100vw, 58vw"
            className="object-contain"
            priority
          />
        </div>

        {gallery.length > 1 ? (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {gallery.map((src, idx) => (
              <button
                key={src}
                type="button"
                onClick={() => setSelectedImageIdx(idx)}
                className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 ${
                  idx === selectedImageIdx ? "border-emerald" : "border-border"
                }`}
              >
                <Image src={src} alt="" fill sizes="64px" className="object-cover" />
              </button>
            ))}
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="secondary">#{auction.product.product_code}</Badge>
                <Badge>{auction.product.category}</Badge>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleWatchlist}>
                  <Heart className={`h-4 w-4 ${watched ? "fill-danger text-danger" : ""}`} />
                  {isAr ? (watched ? "في المراقبة" : "مراقبة") : watched ? "Watching" : "Watch"}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleShare}>
                  <Share2 className="h-4 w-4" />
                  {isAr ? "مشاركة" : "Share"}
                </Button>
              </div>
            </div>
            <CardTitle className="mt-2 text-2xl">{auction.product.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-ink-secondary">
            <p className="whitespace-pre-line">{auction.product.description}</p>
            {auction.product.estimate_min && auction.product.estimate_max ? (
              <div className="rounded-md bg-elevated p-3 text-xs">
                {isAr ? "القيمة التقديرية:" : "Estimated Value:"}{" "}
                <strong className="text-ink-primary">
                  {formatMoney(auction.product.estimate_min, locale)} –{" "}
                  {formatMoney(auction.product.estimate_max, locale)}
                </strong>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Live Bidding Panel */}
      <div className="space-y-4 lg:col-span-5">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <Badge variant={isUrgent ? "destructive" : "default"} className="tabular-nums text-sm">
                <Clock className="h-4 w-4" />
                {nowMs < startMs
                  ? `${isAr ? "يبدأ بعد" : "Starts in"} ${formatCountdown(startMs, nowMs, locale)}`
                  : formatCountdown(endMs, nowMs, locale)}
              </Badge>
              <span className="text-xs text-ink-muted">
                {auction.bid_count} {isAr ? "مزايدة" : "bids"}
              </span>
            </div>

            <div className="mt-3" aria-live="polite">
              <div className="text-xs text-ink-muted">
                {auction.bid_count > 0
                  ? isAr
                    ? "السعر الحالي"
                    : "Current Bid"
                  : isAr
                    ? "سعر الافتتاح"
                    : "Starting Price"}
              </div>
              <div className="tabular-nums text-3xl font-extrabold text-emerald">
                {formatMoney(currentPrice, locale)}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {isLive ? (
              isAuthenticated ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {[minNextBid, minNextBid + step, minNextBid + step * 3].map((quickVal) => (
                      <Button
                        key={quickVal}
                        type="button"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => handlePlaceBid(quickVal, false)}
                        className="tabular-nums"
                      >
                        {formatMoney(quickVal, locale)}
                      </Button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min={minNextBid}
                      step={step}
                      value={bidAmount}
                      onChange={(e) => setBidAmount(Number(e.target.value))}
                      className="tabular-nums"
                      aria-label={isAr ? "قيمة المزايدة" : "Bid amount"}
                    />
                    <Button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePlaceBid(bidAmount, false)}
                      className="shrink-0"
                    >
                      <Gavel className="h-4 w-4" />
                      {isAr ? "زايد الآن" : "Place Bid"}
                    </Button>
                  </div>

                  <div className="rounded-md border border-border bg-elevated p-3 space-y-2">
                    <div className="text-xs font-semibold text-ink-secondary">
                      {isAr
                        ? "المزايدة الوكيلة التلقائية (Proxy Bid - اختياري)"
                        : "Auto-Bid / Max Proxy (Optional)"}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min={minNextBid}
                        placeholder={isAr ? "أقصى مبلغ مستعد لدفعه" : "Your maximum bid"}
                        value={proxyMax}
                        onChange={(e) => setProxyMax(e.target.value)}
                        className="tabular-nums"
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={submitting || !proxyMax}
                        onClick={() => handlePlaceBid(minNextBid, true)}
                      >
                        {isAr ? "تفعيل" : "Set Max"}
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-md bg-elevated p-4 text-center text-sm">
                  {isAr ? "سجّل دخولك أولاً للمشاركة في المزايدة المباشرة" : "Sign in to place a bid"}
                </div>
              )
            ) : (
              <div className="rounded-md bg-elevated p-4 text-center text-sm font-semibold">
                {auction.status === "closed"
                  ? auction.reserve_met === false
                    ? isAr
                      ? "انتهى المزاد — لم يصل للحد الأدنى"
                      : "Auction ended — reserve not met"
                    : isAr
                      ? "انتهى المزاد وتمت الترسية"
                      : "Auction closed — winner determined"
                  : isAr
                    ? "المزاد مجدول ولم يبدأ بعد"
                    : "Auction has not started yet"}
              </div>
            )}

            {statusMsg ? (
              <p
                role="status"
                className={`text-sm font-medium ${statusMsg.ok ? "text-emerald" : "text-danger"}`}
              >
                {statusMsg.text}
              </p>
            ) : null}

            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <ShieldCheck className="h-4 w-4 text-emerald" />
              <span>
                {isAr
                  ? "حماية Anti-Sniping: أي مزايدة في آخر 60 ثانية تمدد الوقت تلقائياً"
                  : "Anti-Sniping protection extends closing time in the final 60 seconds"}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{isAr ? "سجل المزايدات المباشر" : "Live Bid History"}</CardTitle>
          </CardHeader>
          <CardContent>
            {bids.length === 0 ? (
              <p className="text-sm text-ink-muted">
                {isAr ? "لا توجد مزايدات بعد — كن أول مزايد" : "No bids yet — be the first"}
              </p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {bids.map((b) => (
                  <li key={b.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">{b.bidder_name}</span>
                      {b.is_auto_bid ? (
                        <Badge variant="secondary" className="ms-2 text-[10px]">
                          {isAr ? "تلقائي" : "Auto"}
                        </Badge>
                      ) : null}
                    </div>
                    <span className="tabular-nums font-bold text-emerald">
                      {formatMoney(b.amount, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
