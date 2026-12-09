import "../index.css";
import { lazy, Suspense, useLayoutEffect } from "react";
import { Spinner } from "../components/ui/spinner.tsx";
import { TooltipProvider } from "../components/ui/tooltip.tsx";
import { RenderBoundary } from "../preview/render-boundary.tsx";
import type { KitSettings } from "@agentic-ui/kit-settings";
import { useKit } from "../state/use-kit.ts";
import { bufferAt, WORKSPACE } from "../workspace/buffer-route.ts";
import { WorkspacePage } from "../workspace/workspace-page.tsx";
import { backdropStyleFor } from "./backdrop.ts";
import { OutdatedChatsNotice } from "./outdated-chats-notice.tsx";
import { rememberTheme } from "./theme-hint.ts";
import { replace, usePathname } from "./router.tsx";
import { Sidebar } from "./sidebar.tsx";

// Secondary routes load on first visit; the workspace ships in the entry chunk.
const ComponentsPage = lazy(async () => ({
  default: (await import("../catalog/components-page.tsx")).ComponentsPage,
}));
const ComponentDetailPage = lazy(async () => ({
  default: (await import("../catalog/component-detail-page.tsx")).ComponentDetailPage,
}));
const AgentPage = lazy(async () => ({
  default: (await import("../agent/agent-page.tsx")).AgentPage,
}));
const IntegrationPage = lazy(async () => ({
  default: (await import("../integration/integration-page.tsx")).IntegrationPage,
}));
const LlmContextPage = lazy(async () => ({
  default: (await import("../llm/llm-context-page.tsx")).LlmContextPage,
}));
const RouteFallback = () => (
  <div className="grid flex-1 place-items-center" aria-busy="true">
    <Spinner className="size-5 text-muted-foreground" />
  </div>
);

const RouteFailed = (message: string) => (
  <div className="grid flex-1 place-items-center p-6" role="alert" data-testid="route-failed">
    <div className="flex max-w-xl flex-col gap-2 text-[13px]">
      <p className="font-medium">Страница упала при отрисовке</p>
      <p className="font-mono text-[12px] text-muted-foreground">{message}</p>
      <p className="text-muted-foreground">Откройте другую страницу слева или перезагрузите эту.</p>
    </div>
  </div>
);

/** A component page's URL segment: the component's folder, lower-case words joined by `-` (`detail-card-variant-1`). */
const COMPONENT_PAGE = /^\/components\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** A path with no page of its own (`/`, an unknown one, a Workspace URL of a demo the kit lacks) goes to the Workspace. */
function Redirect({ to }: { to: string }) {
  useLayoutEffect(() => {
    replace(to);
  }, [to]);
  return <RouteFallback />;
}

function Route({ pathname, kit }: { pathname: string; kit: KitSettings }) {
  if (pathname === "/components") return <ComponentsPage />;
  const detail = COMPONENT_PAGE.exec(pathname);
  if (detail !== null) return <ComponentDetailPage slug={detail[1] as string} />;
  if (pathname === "/llm-context") return <LlmContextPage key={kit.id} />;
  if (pathname === "/agent") return <AgentPage key={kit.id} />;
  const integration = /^\/integration(?:\/([a-z-]+))?$/.exec(pathname);
  if (integration !== null) return <IntegrationPage kit={kit} slug={integration[1] ?? ""} />;
  if (bufferAt(kit, pathname) !== undefined) return <WorkspacePage key={kit.id} />;
  return <Redirect to={WORKSPACE} />;
}

/** The playground shell (Tailwind): sidebar + routed page (PG-25). `/preview` never loads it. */
export function App() {
  const pathname = usePathname();
  const kit = useKit();

  // DEC-088: `.dark` on <html> follows the kit's theme; the next load paints it first (index.html).
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", kit.theme.mode === "dark");
    rememberTheme(kit.theme.mode);
  }, [kit]);

  return (
    <TooltipProvider delay={400}>
      <div
        className="flex h-screen overflow-hidden bg-background text-foreground"
        style={backdropStyleFor(kit)}
      >
        <Sidebar pathname={pathname} kit={kit} />
        <main className="flex min-w-0 flex-1 flex-col">
          <OutdatedChatsNotice />
          {/* A3-13: a page that throws leaves a placeholder next to the sidebar, never a white page. The Workspace stays mounted across its buffers' URLs (its panels keep their state). */}
          <RenderBoundary
            key={pathname.startsWith(WORKSPACE) ? WORKSPACE : pathname}
            onError={(message) => console.error(message)}
            fallback={RouteFailed}
          >
            <Suspense fallback={<RouteFallback />}>
              <Route pathname={pathname} kit={kit} />
            </Suspense>
          </RenderBoundary>
        </main>
      </div>
    </TooltipProvider>
  );
}
