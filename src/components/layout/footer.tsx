import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";

export async function Footer() {
  const t = await getTranslations();
  return (
    <footer className="mt-16 border-t border-border bg-surface py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm text-ink-muted sm:flex-row">
        <div>
          <span className="font-bold text-ink-primary">{t("brand.name")}</span> —{" "}
          {t("brand.tagline")}
        </div>
        <div className="flex items-center gap-4">
          <Link href="/privacy" className="hover:text-emerald">
            {t("nav.privacy")}
          </Link>
          <Link href="/terms" className="hover:text-emerald">
            {t("nav.terms")}
          </Link>
        </div>
      </div>
    </footer>
  );
}
