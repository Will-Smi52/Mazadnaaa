import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isAr = locale === "ar";
  return (
    <Card className="mx-auto max-w-3xl">
      <CardHeader>
        <CardTitle>{isAr ? "شروط الاستخدام وسياسة الإرجاع" : "Terms of Service & Returns"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm leading-relaxed text-ink-secondary">
        <p>
          {isAr
            ? "تُعد كل مزايدة عبر منصة مزادنا التزاماً تعاقدياً بالشراء عند رسو المزاد وتجاوز السعر الاحتياطي. يلتزم الفائز بسداد قيمة المزاد خلال 48 ساعة، ويحق للمنصة تطبيق عقوبة (Strike) وعرض المنتج للمزايد التالي عند التخلف."
            : "Every bid placed on Mazadna is a binding commitment to purchase if you win and the reserve price is met. Winners must complete payment within 48 hours."}
        </p>
        <p>
          {isAr
            ? "سياسة الإرجاع: يحق للمشتري طلب الإرجاع والاسترداد خلال 14 يوماً في حال مخالفة المنتج للوصف أو الصور المعلنة."
            : "Return policy: Buyers may request a return and refund within 14 days if an item materially differs from its listing."}
        </p>
      </CardContent>
    </Card>
  );
}
