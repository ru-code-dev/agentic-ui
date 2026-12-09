import { Blocks, Bot, Gauge, PlugZap, RotateCcw } from "lucide-react";
import { Button } from "../components/ui/button.tsx";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import type { KitSettings } from "@agentic-ui/kit-settings";
import { KITS } from "../kits.ts";
import { cn } from "../lib/utils.ts";
import { useSession } from "../state/session-store.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import { bufferPath, WORKSPACE } from "../workspace/buffer-route.ts";
import { Link, navigate } from "./router.tsx";
import { Section, WorkspaceItem } from "./sidebar-buffers.tsx";

/** The pages every kit has after the Workspace (which opens its own scratch buffer). */
const PAGES = [
  { to: "/components", label: "Components", icon: Blocks },
  { to: "/llm-context", label: "LLM context", icon: Gauge },
  { to: "/agent", label: "Agent", icon: Bot },
] as const;

/** SV-C26: the Integration section; `/integration` alone opens its first page. */
function IntegrationNav({
  pathname,
  items,
}: {
  pathname: string;
  items: readonly { slug: string; title: string }[];
}) {
  return (
    <nav aria-label="Интеграция" className="flex flex-col gap-0.5 px-2 pb-2">
      <h2 className="flex items-center gap-2 px-2.5 pb-1 pt-1 font-medium text-[11px] text-muted-foreground uppercase tracking-wider">
        <PlugZap className="size-3.5" />
        Интеграция
      </h2>
      {items.map(({ slug, title }, index) => {
        const to = `/integration/${slug}`;
        const active = pathname === to || (pathname === "/integration" && index === 0);
        return (
          <Link
            key={slug}
            to={to}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-7 items-center rounded-md px-2.5 text-[12.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-foreground/[0.07] text-foreground"
                : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
            )}
          >
            {title}
          </Link>
        );
      })}
    </nav>
  );
}

/** Kit selector: one option per kit of the config (DEC-088); shown only when there is more than one kit. */
function KitSelector({
  kits,
  kit,
  onChange,
}: {
  kits: readonly KitSettings[];
  kit: string;
  onChange: (kit: string) => void;
}) {
  if (kits.length < 2) return null;
  return (
    <div
      role="radiogroup"
      aria-label="Kit"
      data-testid="kit-selector"
      className="flex shrink-0 rounded-md border p-0.5"
    >
      {kits.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={kit === id}
          data-testid={`kit-option-${id}`}
          onClick={() => onChange(id)}
          className={cn(
            "rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap",
            kit === id
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Left navigation: kit selector, pages, and kit-specific examples / integration. */
export function Sidebar({
  pathname,
  kit,
  kits = KITS,
}: {
  pathname: string;
  kit: KitSettings;
  kits?: readonly KitSettings[];
}) {
  // Choosing the kit already shown keeps its preview's data models and events (nothing re-renders).
  const showKit = (id: string) => {
    useWorkspace.getState().setKit(id);
    if (id === kit.id) return;
    useSession.getState().clearEvents();
    useSession.getState().clearPreviewErrors();
    // On a Workspace URL the address follows the kit's own active buffer.
    if (pathname.startsWith(WORKSPACE))
      navigate(
        bufferPath(kits.find((other) => other.id === id) ?? kit, useWorkspace.getState().activeId),
      );
  };
  const resetAll = () => {
    localStorage.removeItem("agentic-ui-playground");
    useWorkspace.getState().resetAll();
    useSession.getState().clearEvents();
    navigate(WORKSPACE);
  };
  return (
    <aside data-kit={kit.id} className="flex w-[264px] shrink-0 flex-col border-r bg-sidebar">
      <div className="flex h-12 items-center gap-2.5 border-b px-4">
        <div className="grid size-6 shrink-0 place-items-center rounded-md bg-gradient-to-br from-brand to-violet-500 font-bold text-[11px] text-brand-foreground">
          A
        </div>
        <span className="shrink-0 font-semibold text-[13px] tracking-tight whitespace-nowrap">
          agentic-ui
        </span>
        <KitSelector kits={kits} kit={kit.id} onChange={showKit} />
      </div>
      <nav aria-label="Pages" className="flex flex-col gap-0.5 p-2">
        <WorkspaceItem kit={kit} pathname={pathname} />
        {PAGES.map(({ to, label, icon: Icon }) => {
          const active = pathname.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <IntegrationNav pathname={pathname} items={kit.integrations} />
      <ScrollArea className="min-h-0 flex-1 border-t">
        <div className="px-2 pb-4">
          <Section
            kit={kit}
            title="Compositions"
            examples={kit.compositionDemos}
            pathname={pathname}
          />
          <Section kit={kit} title="Components" examples={kit.componentDemos} pathname={pathname} />
        </div>
      </ScrollArea>
      <div className="flex items-center justify-between border-t px-3 py-2.5">
        <span className="text-[11px] text-muted-foreground whitespace-nowrap">
          A2UI v0.9 · {kit.label}
        </span>
        <Button
          variant="ghost"
          size="xs"
          className="shrink-0 text-muted-foreground"
          onClick={resetAll}
        >
          <RotateCcw />
          Reset all
        </Button>
      </div>
    </aside>
  );
}
