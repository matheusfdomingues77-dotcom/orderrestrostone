"use client";

import Link from "next/link";
import { AuthRedirectGate } from "@/components/marketing/auth-redirect-gate";
import { Logo } from "@/components/layout/logo";
import { SourceLink } from "@/components/layout/source-link";
import { Button } from "@/components/ui/button";
import { useSetupStatus } from "@/hooks/use-setup-status";
import { BRAND } from "@/lib/brand";
import { useI18n } from "@/lib/i18n/context";

// The public root of a restaurant's instance: its staff come here to sign in.
// (The upstream NodeDR sales page is not shown: this product has its own brand.)
export default function HomePage() {
  const { data, isLoading } = useSetupStatus();
  const { t } = useI18n();

  // Until we know whether sign-up is open, render nothing rather than flash a button.
  if (isLoading) return null;

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-24 text-center sm:px-6">
      {data?.isSetup && <AuthRedirectGate />}
      <Logo size={56} />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground">{BRAND.name}</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">{t("landing.tagline")}</p>
      <div className="mt-8 flex items-center gap-3">
        <Button size="lg" nativeButton={false} render={<Link href="/login" />}>
          {t("signup.signIn")}
        </Button>
        {data?.signupOpen && (
          <Button variant="outline" size="lg" nativeButton={false} render={<Link href="/signup" />}>
            {t("signup.create")}
          </Button>
        )}
      </div>
      <p className="mt-16 text-xs text-muted-foreground">
        <a href={BRAND.site} target="_blank" rel="noopener noreferrer" className="hover:underline">{BRAND.company}</a>
        {" · "}
        <SourceLink label={t("legal.sourceCode")} />
      </p>
    </div>
  );
}
