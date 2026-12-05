import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const isAr = locale === "ar";
  return (
    <Card className="mx-auto max-w-3xl">
      <CardHeader>
        <CardTitle>{isAr ? "سياسة الخصوصية وحماية البيانات" : "Privacy Policy"}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm leading-relaxed text-ink-secondary">
        <p>
          {isAr
            ? "تحترم منصة مزادنا خصوصية المستخدمين وتلتزم بحماية بياناتهم الشخصية (الاسم، البريد الإلكتروني، رقم الموبايل، وعناوين الشحن) وتستخدمها حصراً لتشغيل المزادات وتأكيد الهوية وإتمام الدفع والشحن."
            : "Mazadna respects your privacy and collects only the data required to operate live auctions, verify accounts, and fulfill payments and shipping."}
        </p>
        <p>
          {isAr
            ? "يحق لأي مستخدم طلب تصدير بياناته أو حذف حسابه في أي وقت من خلال صفحة حسابي أو التواصل مع الدعم الفني."
            : "You may request an export of your personal data or account deletion at any time from your account settings."}
        </p>
      </CardContent>
    </Card>
  );
}
