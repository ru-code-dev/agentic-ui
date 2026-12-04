import { ChevronDown, ChevronUp } from "lucide-react";
import { IconButton } from "../components/icon-button.tsx";
import { TabCount } from "../components/tab-count.tsx";
import { Tabs, TabsList, TabsPanel, TabsTab } from "../components/ui/tabs.tsx";
import { useSession } from "../state/session-store.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import { CatalogPanel } from "./panels/catalog-panel.tsx";
import { DataModelPanel } from "./panels/data-model-panel.tsx";
import { ErrorsPanel, errorCount } from "./panels/errors-panel.tsx";
import { EventsPanel } from "./panels/events-panel.tsx";
import { MockRulesPanel } from "./panels/mock-rules-panel.tsx";
import type { Analysis } from "./use-analysis.ts";

/** Bottom panel: errors, data model, events, mock rules and catalog of the active buffer (PG-09..PG-13); collapsible to its tab strip. */
export function BottomPanel({
  analysis,
  onApplyDataModel,
  collapsed,
  onToggle,
}: {
  analysis: Analysis;
  onApplyDataModel: (surfaceId: string, value: unknown) => void;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const previewErrors = useSession((state) => state.previewErrors);
  const events = useSession((state) => state.events);
  const clearEvents = useSession((state) => state.clearEvents);
  const dataModels = useSession((state) => state.dataModels);
  const rules = useWorkspace((state) => state.mockRules.length);
  const buffer = useWorkspace((state) => state.activeId);
  return (
    <Tabs
      defaultValue="errors"
      className="flex h-full min-h-0 flex-col gap-0 bg-panel"
      data-testid="bottom-panel"
      data-collapsed={collapsed}
    >
      <div className="flex h-10 shrink-0 items-center border-b px-3">
        <TabsList
          variant="underline"
          className="-mb-px h-10 py-0"
          onClick={() => collapsed && onToggle()}
        >
          <TabsTab value="errors">
            Errors
            <TabCount value={errorCount(analysis, previewErrors)} tone="error" />
          </TabsTab>
          <TabsTab value="data">
            Data model
            <TabCount value={Object.keys(dataModels).length} />
          </TabsTab>
          <TabsTab value="events">
            Events
            <TabCount value={events.length} />
          </TabsTab>
          <TabsTab value="mocks">
            Mock rules
            <TabCount value={rules} />
          </TabsTab>
          <TabsTab value="catalog">Catalog</TabsTab>
        </TabsList>
        <span className="ml-auto">
          <IconButton label={collapsed ? "Expand panel" : "Collapse panel"} onClick={onToggle}>
            {collapsed ? <ChevronUp /> : <ChevronDown />}
          </IconButton>
        </span>
      </div>
      <TabsPanel value="errors" className="min-h-0 flex-1 overflow-auto">
        <ErrorsPanel analysis={analysis} previewErrors={previewErrors} />
      </TabsPanel>
      <TabsPanel value="data" className="min-h-0 flex-1 overflow-hidden">
        <DataModelPanel dataModels={dataModels} onApply={onApplyDataModel} />
      </TabsPanel>
      <TabsPanel value="events" className="min-h-0 flex-1 overflow-auto">
        <EventsPanel events={events} onClear={clearEvents} />
      </TabsPanel>
      <TabsPanel value="mocks" className="min-h-0 flex-1 overflow-auto">
        <MockRulesPanel />
      </TabsPanel>
      <TabsPanel value="catalog" className="min-h-0 flex-1 overflow-auto">
        <CatalogPanel analysis={analysis} buffer={buffer} />
      </TabsPanel>
    </Tabs>
  );
}
