"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import { Button } from "@/components/ui/button";

export function LocaleToggle() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  const nextLocale = locale === "ar" ? "en" : "ar";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={() => router.replace(pathname, { locale: nextLocale })}
      aria-label={locale === "ar" ? "Switch to English" : "التبديل إلى العربية"}
      className="font-bold"
    >
      {locale === "ar" ? "EN" : "ع"}
    </Button>
  );
}
