import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export const FALLBACK_PRODUCT_IMAGE = "/assets/img/logo.jpg";

export function normalizeImageUrl(raw: string | null | undefined): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const m1 = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1?.[1]) return `https://drive.google.com/thumbnail?id=${m1[1]}&sz=w1200`;
  const m2 = s.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (m2?.[1]) return `https://drive.google.com/thumbnail?id=${m2[1]}&sz=w1200`;
  return s;
}

export function formatMoney(amount: number, locale: string = "ar"): string {
  const formatted = new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", {
    maximumFractionDigits: 0,
  }).format(amount);
  return locale === "ar" ? `${formatted} ج.م` : `${formatted} EGP`;
}

export function formatNumber(n: number, locale: string = "ar"): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-US").format(n);
}

export function escHtml(str: unknown): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Bid increment table (eBay-style tiered increments)
 */
export function computeMinIncrement(currentPrice: number, baseIncrement: number = 50): number {
  const tier =
    currentPrice < 500
      ? 25
      : currentPrice < 2_000
        ? 50
        : currentPrice < 10_000
          ? 100
          : currentPrice < 50_000
            ? 250
            : currentPrice < 250_000
              ? 1_000
              : 5_000;
  return Math.max(baseIncrement, tier);
}
