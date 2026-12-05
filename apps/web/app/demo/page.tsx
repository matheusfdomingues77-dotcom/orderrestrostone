"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { useI18n } from "@/lib/i18n/context";

// /demo on the demo server: one click in, no sign-up and no password. Works only on the demo server.
export default function DemoEntry() {
  const router = useRouter();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.post("/auth/demo-login")
      .then(() => { if (live) router.replace("/dashboard"); })
      .catch((e) => { if (live) setError(e instanceof ApiError && e.status === 404 ? t("demo.notDemo") : e instanceof ApiError ? e.message : t("demo.failed")); });
    return () => { live = false; };
  }, [router, t]);
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
      {error ? (
        <div><p className="text-lg font-semibold">{error}</p><a className="mt-3 inline-block underline" href="/demo">{t("demo.retry")}</a></div>
      ) : (
        <div><p className="text-lg font-semibold">{t("demo.opening", { name: BRAND.name })}</p><p className="mt-1 text-sm text-muted-foreground">{t("demo.noSignup")}</p></div>
      )}
    </main>
  );
}
