"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errors");
  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center py-20 text-center">
      <h1 className="mb-3 text-2xl font-bold text-danger">{t("genericTitle")}</h1>
      <Button onClick={reset}>{t("retry")}</Button>
    </div>
  );
}
