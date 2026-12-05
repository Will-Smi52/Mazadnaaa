"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter, Link } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTRY_RULES, validateCarrierPhone, validateRealEmail } from "@/features/users/validators";

export function RegisterForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+20");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const cleanEmail = validateRealEmail(email);
      const phoneInfo = validateCarrierPhone(countryCode, phone);
      const supabase = createClient();
      const { data, error: authError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            display_name: fullName.trim(),
            ...phoneInfo,
          },
          emailRedirectTo: `${window.location.origin}/ar`,
        },
      });
      if (authError) {
        setError(authError.message);
        return;
      }
      if (data.session) {
        router.push("/");
        router.refresh();
      } else {
        setMessage("تم إنشاء الحساب — يرجى تأكيد بريدك الإلكتروني من الرابط المرسل إليك.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="reg-name" className="text-sm font-medium">
          {t("fullName")}
        </label>
        <Input
          id="reg-name"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="reg-email" className="text-sm font-medium">
          {t("email")}
        </label>
        <Input
          id="reg-email"
          type="email"
          dir="ltr"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1.5">
          <label htmlFor="reg-country" className="text-sm font-medium">
            {t("country")}
          </label>
          <select
            id="reg-country"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            className="flex min-h-[44px] w-full rounded-md border border-border bg-elevated px-2.5 text-sm text-ink-primary"
          >
            {COUNTRY_RULES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2 space-y-1.5">
          <label htmlFor="reg-phone" className="text-sm font-medium">
            {t("phone")}
          </label>
          <Input
            id="reg-phone"
            type="tel"
            dir="ltr"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="reg-password" className="text-sm font-medium">
          {t("password")}
        </label>
        <Input
          id="reg-password"
          type="password"
          dir="ltr"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="text-sm text-emerald">
          {message}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={loading}>
        {t("submitRegister")}
      </Button>
      <p className="text-center text-sm text-ink-secondary">
        {t("hasAccount")}{" "}
        <Link href="/login" className="font-semibold text-emerald hover:underline">
          {t("loginTitle")}
        </Link>
      </p>
    </form>
  );
}
