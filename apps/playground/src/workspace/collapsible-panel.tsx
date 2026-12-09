import { ChevronDown, ChevronUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Panel, usePanelRef } from "react-resizable-panels";
import { IconButton } from "../components/icon-button.tsx";

/** The bottom panel's tab strip (h-10): what stays visible when it is collapsed. */
export const BOTTOM_BAR_PX = 40;

/** What a collapsible panel's content gets: whether it is collapsed now and the toggle (its button, a tab click). */
export interface Collapse {
  readonly collapsed: boolean;
  readonly onToggle: () => void;
}

/**
 * The bottom panel of a vertical group that collapses to its tab strip (the Workspace's, the Agent page's): a
 * resizable panel whose collapsed size is the strip; dragging below `minSize` collapses it too. `children` renders
 * the content with the state and the toggle.
 */
export function CollapsiblePanel({
  defaultSize,
  minSize,
  children,
}: {
  defaultSize: string;
  minSize: string;
  children: (collapse: Collapse) => ReactNode;
}) {
  const panel = usePanelRef();
  const [collapsed, setCollapsed] = useState(false);
  return (
    <Panel
      defaultSize={defaultSize}
      minSize={minSize}
      collapsible
      collapsedSize={BOTTOM_BAR_PX}
      panelRef={panel}
      onResize={() => setCollapsed(panel.current?.isCollapsed() === true)}
    >
      {children({
        collapsed,
        onToggle: () => (collapsed ? panel.current?.expand() : panel.current?.collapse()),
      })}
    </Panel>
  );
}

/** The strip's collapse/expand button, at its right end. */
export function CollapseButton({ collapsed, onToggle }: Collapse) {
  return (
    <span className="ml-auto">
      <IconButton label={collapsed ? "Expand panel" : "Collapse panel"} onClick={onToggle}>
        {collapsed ? <ChevronUp /> : <ChevronDown />}
      </IconButton>
    </span>
  );
}
