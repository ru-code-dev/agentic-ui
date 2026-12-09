import type { KitDemo, KitSettings } from "@agentic-ui/kit-settings";
import { LayoutPanelLeft, RotateCcw } from "lucide-react";
import { IconButton } from "../components/icon-button.tsx";
import { cn } from "../lib/utils.ts";
import { isEdited, SCRATCH_ID } from "../state/buffers.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import { bufferPath, WORKSPACE } from "../workspace/buffer-route.ts";
import { Link } from "./router.tsx";

/** The edited dot and the Reset-to-original icon of a menu item whose buffer differs from its original. */
function EditedMark({ id }: { id: string }) {
  return (
    <span className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
      <span
        role="img"
        aria-label="Edited"
        data-testid={`edited-${id}`}
        className="size-1.5 shrink-0 rounded-full bg-brand"
      />
      <IconButton label="Reset to original" onClick={() => useWorkspace.getState().reset(id)}>
        <RotateCcw className="size-3.5" />
      </IconButton>
    </span>
  );
}

/** Menu item Workspace: always opens its own scratch buffer, empty until something is typed. */
export function WorkspaceItem({ kit, pathname }: { kit: KitSettings; pathname: string }) {
  const buffers = useWorkspace((state) => state.buffers);
  const activeId = useWorkspace((state) => state.activeId);
  const active = pathname === WORKSPACE && activeId === SCRATCH_ID;
  return (
    <div className="relative" data-testid={`buffer-${SCRATCH_ID}`}>
      <Link
        to={WORKSPACE}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
          active
            ? "bg-accent text-foreground"
            : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
        )}
      >
        <LayoutPanelLeft className="size-4" />
        Workspace
      </Link>
      {isEdited(kit, buffers, SCRATCH_ID) ? <EditedMark id={SCRATCH_ID} /> : null}
    </div>
  );
}

function ExampleItem({
  kit,
  example,
  active,
}: {
  kit: KitSettings;
  example: KitDemo;
  active: boolean;
}) {
  const buffers = useWorkspace((state) => state.buffers);
  const edited = isEdited(kit, buffers, example.id);
  return (
    <div className="relative" data-testid={`buffer-${example.id}`}>
      <Link
        to={bufferPath(kit, example.id)}
        data-testid={`example-${example.id}`}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group relative flex w-full flex-col gap-0.5 rounded-md px-2.5 py-1.5 text-left outline-none transition-colors",
          "hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring",
          edited && "pr-14",
          active &&
            "bg-accent before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-brand",
        )}
      >
        <span
          className={cn("truncate text-[13px]", active ? "text-foreground" : "text-foreground/85")}
        >
          {example.name}
        </span>
        <span className="line-clamp-1 text-[11.5px] text-muted-foreground">
          {example.description}
        </span>
      </Link>
      {edited ? <EditedMark id={example.id} /> : null}
    </div>
  );
}

/** A titled group of the menu's examples; the active one is the item at the page's URL (none on another page). */
export function Section({
  kit,
  title,
  examples,
  pathname,
}: {
  kit: KitSettings;
  title: string;
  examples: readonly KitDemo[];
  pathname: string;
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-0.5">
      <h2 className="flex items-center justify-between px-2.5 pb-1 pt-4 font-medium text-[11px] text-muted-foreground uppercase tracking-wider">
        {title}
        <span className="font-normal tabular-nums">{examples.length}</span>
      </h2>
      {examples.map((example) => (
        <ExampleItem
          key={example.id}
          kit={kit}
          example={example}
          active={pathname === bufferPath(kit, example.id)}
        />
      ))}
    </section>
  );
}
