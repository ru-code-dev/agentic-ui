import type { ComponentProps, ReactNode } from "react";
import { Badge } from "./ui/badge.tsx";

/**
 * The 40px header strip of a workspace pane. The content row clips what does not fit and never runs under the
 * actions: its shrinkable parts (selects, `HeaderBadge`) truncate first.
 */
export function PaneHeader({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 border-b px-3" data-testid="pane-header">
      <div
        className="-mx-1 flex min-w-0 flex-1 items-center gap-2 overflow-hidden px-1 text-[13px]"
        data-testid="pane-header-content"
      >
        {children}
      </div>
      {actions === undefined ? null : (
        <div className="flex shrink-0 items-center gap-0.5" data-testid="pane-header-actions">
          {actions}
        </div>
      )}
    </div>
  );
}

/**
 * A badge for a pane header: an optional icon, then a label that truncates with an ellipsis when the header is
 * narrow; `title` (the label itself when it is a string) shows the whole text on hover.
 */
export function HeaderBadge({
  icon,
  children,
  ...props
}: Omit<ComponentProps<typeof Badge>, "children"> & { icon?: ReactNode; children: ReactNode }) {
  return (
    <Badge
      title={typeof children === "string" ? children : undefined}
      {...props}
      className="min-w-0 shrink"
    >
      {icon}
      <span className="truncate">{children}</span>
    </Badge>
  );
}
