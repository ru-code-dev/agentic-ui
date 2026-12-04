import type { KitIntegration, KitSettings, KitSurface } from "@agentic-ui/kit-settings";
import { useCallback, useMemo, useState } from "react";
import { chatScope } from "../chats/chat-store.ts";
import { CodeBlock } from "../code/code-block.tsx";
import { ScrollArea } from "../components/ui/scroll-area.tsx";
import { TabCount } from "../components/tab-count.tsx";
import { Tabs, TabsList, TabsPanel, TabsTab } from "../components/ui/tabs.tsx";
import { ProbedNoServerNotice } from "../agent/no-server-notice.tsx";
import { cn } from "../lib/utils.ts";
import { connect, type LoggedCall, type Mode } from "./connection.ts";
import { HostChatFrame } from "./host-chat-frame.tsx";
import { DataModelTab, EventsTab, JsonTab } from "./integration-panels.tsx";
import { useRepliedSurfaces } from "./use-replied-surfaces.ts";

const MODES: readonly { readonly mode: Mode; readonly label: string; readonly hint: string }[] = [
  { mode: "scripted", label: "Scripted", hint: "встроенный агент в браузере: без сервера и LLM" },
  {
    mode: "live",
    label: "Live",
    hint: "наш агент-сервер: api/ рядом со страницей (в pnpm dev прокси /api)",
  },
];

function ModeSwitch({ mode, choose }: { mode: Mode; choose: (mode: Mode) => void }) {
  return (
    <div role="radiogroup" aria-label="Режим" className="flex rounded-md border p-0.5">
      {MODES.map((option) => (
        <button
          key={option.mode}
          type="button"
          role="radio"
          aria-checked={mode === option.mode}
          title={option.hint}
          onClick={() => choose(option.mode)}
          className={cn(
            "rounded px-2.5 py-1 text-[12px] transition-colors",
            mode === option.mode ? "bg-foreground/[0.09] text-foreground" : "text-muted-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** One demo run: a fresh connection (and so a fresh chat) per page and mode. */
function Run({
  kit,
  integration,
  mode,
}: {
  kit: KitSettings;
  integration: KitIntegration;
  mode: Mode;
}) {
  const [calls, setCalls] = useState<readonly LoggedCall[]>([]);
  const [shown, setShown] = useState<readonly KitSurface[]>();
  const replied = useRepliedSurfaces(kit, calls);
  const { connection, client } = useMemo(() => {
    let id = 0;
    return connect({
      mode,
      kit,
      integration,
      log: (call) => setCalls((all) => [...all, { ...call, id: ++id }]),
    });
  }, [kit, integration, mode]);
  const showSurfaces = useCallback((list: readonly KitSurface[]) => setShown(list), []);
  return (
    <Tabs defaultValue="demo" className="flex min-h-0 flex-1 flex-col gap-0">
      <div className="flex h-10 shrink-0 items-center border-b px-3">
        <TabsList variant="underline" className="-mb-px h-10 py-0">
          <TabsTab value="demo">Демо</TabsTab>
          <TabsTab value="code">Код</TabsTab>
          <TabsTab value="events">
            События
            <TabCount value={calls.length} />
          </TabsTab>
          <TabsTab value="data">Модель данных</TabsTab>
          <TabsTab value="json">JSON</TabsTab>
        </TabsList>
      </div>
      <TabsPanel value="demo" keepMounted className="min-h-0 flex-1 data-[hidden]:hidden">
        {integration.kind === "host-chat" ? (
          <div className="h-full overflow-auto p-5" data-testid="integration-demo" data-mode={mode}>
            <HostChatFrame
              client={client}
              Messages={integration.Demo}
              keeping={{
                scope: chatScope(kit.id, `integration/${integration.slug}/${mode}`),
                contractVersion: kit.contractVersion,
                calls,
                restoreCalls: setCalls,
              }}
            />
          </div>
        ) : (
          <ScrollArea className="h-full">
            <div className="p-5" data-testid="integration-demo" data-mode={mode}>
              <integration.Demo connection={connection} showSurfaces={showSurfaces} />
            </div>
          </ScrollArea>
        )}
      </TabsPanel>
      <TabsPanel value="code" className="min-h-0 flex-1 p-4">
        <CodeBlock code={integration.source} lang="tsx" title={integration.file} />
      </TabsPanel>
      <TabsPanel value="events" className="min-h-0 flex-1 overflow-auto">
        <EventsTab calls={calls} clear={() => setCalls([])} />
      </TabsPanel>
      <TabsPanel value="data" className="min-h-0 flex-1 overflow-auto">
        <DataModelTab surfaces={shown ?? replied} />
      </TabsPanel>
      <TabsPanel value="json" className="min-h-0 flex-1 overflow-auto">
        <JsonTab calls={calls} />
      </TabsPanel>
    </Tabs>
  );
}

/**
 * `/integration/<page>` (SV-C26, SV-C27): how a host wires the selected kit in, one page per integration of the
 * kit's settings; Scripted runs the kit's built-in deterministic agent, Live talks to our agent server.
 */
export function IntegrationPage({ kit, slug }: { kit: KitSettings; slug: string }) {
  const integration = kit.integrations.find((page) => page.slug === slug) ?? kit.integrations[0];
  const [mode, setMode] = useState<Mode>("scripted");
  if (integration === undefined) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-start gap-4 border-b px-5 py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="font-semibold text-[15px]">{integration.title}</h1>
          <p className="text-[12.5px] text-muted-foreground">{integration.summary}</p>
          <p className="text-[11.5px] text-muted-foreground/80">{integration.live}</p>
        </div>
        <ModeSwitch mode={mode} choose={setMode} />
      </header>
      {mode === "live" ? <ProbedNoServerNotice /> : null}
      <Run
        key={`${kit.id}-${integration.slug}-${mode}`}
        kit={kit}
        integration={integration}
        mode={mode}
      />
    </div>
  );
}
