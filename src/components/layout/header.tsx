import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { ThemeToggle } from "./theme-toggle";
import { LocaleToggle } from "./locale-toggle";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { UserMenu } from "./user-menu";

export async function Header() {
  const t = await getTranslations();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isAdmin = false;
  let fullName = "";
  let avatarUrl: string | null = null;
  if (user) {
    const [{ data: adminFlag }, { data: profile }] = await Promise.all([
      supabase.rpc("is_admin"),
      supabase.from("profiles").select("full_name, avatar_url").eq("id", user.id).maybeSingle(),
    ]);
    isAdmin = Boolean(adminFlag);
    fullName = profile?.full_name || user.email?.split("@")[0] || t("nav.account");
    avatarUrl = profile?.avatar_url ?? null;
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <Image
            src="/assets/img/logo.jpg"
            alt={t("brand.name")}
            width={40}
            height={40}
            className="rounded-lg object-cover"
            priority
          />
          <div>
            <div className="text-lg font-extrabold leading-none text-ink-primary">
              {t("brand.name")}
            </div>
            <div className="hidden text-xs text-ink-muted sm:block">{t("brand.tagline")}</div>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main navigation">
          <Link
            href="/"
            className="hidden rounded-md px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-elevated hover:text-ink-primary md:inline-block"
          >
            {t("nav.home")}
          </Link>
          {isAdmin ? (
            <Link
              href="/admin"
              className="rounded-md px-3 py-2 text-sm font-semibold text-emerald hover:bg-emerald-dim"
            >
              {t("nav.admin")}
            </Link>
          ) : null}
          {user ? (
            <UserMenu
              fullName={fullName}
              avatarUrl={avatarUrl}
              signOutLabel={t("nav.logout", { defaultValue: "خروج" })}
            />
          ) : (
            <Button asChild size="sm">
              <Link href="/login">{t("nav.login")}</Link>
            </Button>
          )}
          <LocaleToggle />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
