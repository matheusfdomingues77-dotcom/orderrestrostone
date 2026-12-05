"use client";

import { useI18n } from "@/lib/i18n/context";
import { BRAND } from "@/lib/brand";
import { SourceLink } from "@/components/layout/source-link";
import { LifeBuoy } from "lucide-react";

export function BrandFooter({ collapsed = false }: { collapsed?: boolean }) {
  const { t } = useI18n();
  if (collapsed) {
    return (
      <div className="border-t border-sidebar-border px-1 py-3 text-center">
        <a href={BRAND.site} target="_blank" rel="noopener noreferrer" className="text-[10px] font-medium leading-tight text-sidebar-foreground/70 hover:underline">{t("Largestone Group")}</a>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 border-t border-sidebar-border px-4 py-3">
      <a
        href={BRAND.contact}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-1.5 rounded-lg border border-sidebar-border px-3 py-1.5 text-xs font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
      >
        <LifeBuoy className="h-3.5 w-3.5" />
        {t("Contact support")}
      </a>
      <div className="flex items-center justify-between gap-2 text-xs font-medium leading-tight text-sidebar-foreground/70">
        <a href={BRAND.site} target="_blank" rel="noopener noreferrer" className="hover:text-sidebar-foreground hover:underline">
          {t("Made by Largestone Group")}
        </a>
        <SourceLink label={t("Source code")} className="hover:text-sidebar-foreground" />
      </div>
    </div>
  );
}
