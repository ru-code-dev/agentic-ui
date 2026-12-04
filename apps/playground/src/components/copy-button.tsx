import { Check, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "./ui/button.tsx";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./ui/tooltip.tsx";

/**
 * Button that copies `text` and confirms with a check mark: an icon button with a tooltip, or, when it has
 * `children`, a small button that shows them as its label.
 */
export function CopyButton({
  text,
  label = "Copy",
  children,
}: {
  text: string;
  label?: string;
  children?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };
  const icon = copied ? <Check className="text-success-foreground" /> : <Copy />;
  if (children !== undefined)
    return (
      <Button variant="outline" size="xs" aria-label={label} onClick={() => void copy()}>
        {icon}
        {children}
      </Button>
    );
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={label} onClick={() => void copy()} />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipPopup>{copied ? "Copied" : label}</TooltipPopup>
    </Tooltip>
  );
}
