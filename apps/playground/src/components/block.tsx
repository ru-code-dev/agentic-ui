import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "../lib/utils.ts";
import { CopyButton } from "./copy-button.tsx";

/**
 * One entry of an Events / Data model / JSON tab, the Catalog tab or the LLM context page: closed until its header is
 * clicked, with a button that copies `copy`. The body is built only while the block is open.
 */
export function Block({
  title,
  copy,
  copyLabel = "Copy",
  className = "border-b",
  children,
  ...attributes
}: {
  title: ReactNode;
  copy: string;
  copyLabel?: string;
  className?: string;
  children: ReactNode;
  "data-testid"?: string;
  "data-request"?: string;
  "data-status"?: number | string;
  "data-surface-id"?: string;
  "data-turn-id"?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className={className} {...attributes}>
      <div className="flex items-center gap-1 pr-2 pl-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-1.5 text-left text-[12.5px] outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronRight
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              open && "rotate-90",
            )}
          />
          {title}
        </button>
        <CopyButton text={copy} label={copyLabel} />
      </div>
      {open ? <div className="border-t">{children}</div> : null}
    </section>
  );
}
