import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Link to this version's source code, offered to every user (AGPL-3.0 §13). */
export function SourceLink({ label, className }: { label: string; className?: string }) {
  return (
    <a href={BRAND.source} target="_blank" rel="noopener noreferrer" className={cn("underline-offset-2 hover:underline", className)}>
      {label}
    </a>
  );
}
