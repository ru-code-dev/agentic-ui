import type { KitBadge } from "@agentic-ui/kit-settings";
import { Badge } from "../components/ui/badge.tsx";

/** A kit-supplied tag: the tone picks the badge variant, `mono` the font. */
export function KitTag({ label, tone, mono }: KitBadge) {
  return (
    <Badge
      variant={tone === "muted" ? "outline" : tone}
      className={[tone === "muted" ? "text-muted-foreground" : "", mono === true ? "font-mono" : ""]
        .filter(Boolean)
        .join(" ")}
    >
      {label}
    </Badge>
  );
}
