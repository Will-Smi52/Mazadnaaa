import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function SellerPortalPage({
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
  if (!user) redirect(`/${locale}/login`);

  const { data: seller } = await supabase
    .from("sellers")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold">
        {isAr ? "بوابة البائع (Marketplace)" : "Seller Portal"}
      </h1>
      <Card>
        <CardHeader>
          <CardTitle>{isAr ? "حالة حساب البائع" : "Seller Account Status"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {seller ? (
            <>
              <div>
                <strong>{isAr ? "اسم المتجر:" : "Store Name:"}</strong> {seller.store_name}
              </div>
              <div className="flex items-center gap-2">
                <strong>{isAr ? "حالة التوثيق (KYC):" : "KYC Status:"}</strong>
                <Badge variant={seller.kyc_status === "verified" ? "default" : "warning"}>
                  {seller.kyc_status}
                </Badge>
              </div>
              <div>
                <strong>{isAr ? "نسبة العمولة:" : "Platform Commission:"}</strong>{" "}
                {seller.commission_rate}%
              </div>
            </>
          ) : (
            <p className="text-ink-secondary">
              {isAr
                ? "لم تسجل كـ بائع بعد. يمكنك تقديم طلب التوثيق للبدء في طرح مزاداتك على مزادنا."
                : "You are not registered as a seller yet. Submit KYC verification to list auctions."}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
