import { HighlightedCode } from "../code/highlight.tsx";
import { Block } from "../components/block.tsx";
import { TabCount } from "../components/tab-count.tsx";
import { Tabs, TabsList, TabsPanel, TabsTab } from "../components/ui/tabs.tsx";
import { CollapseButton, type Collapse } from "../workspace/collapsible-panel.tsx";
import { DataModelPanel } from "../workspace/panels/data-model-panel.tsx";
import { EventsPanel } from "../workspace/panels/events-panel.tsx";
import { DATA_MODEL_RU, EVENTS_RU } from "../workspace/panels/panel-text.ts";
import type { AgentLog } from "./agent-chat.ts";
import type { UseChat } from "./use-chat.ts";

/** The whole answer the server gave to each finished turn, as received: one block per turn. */
function AnswersPanel({ turns }: { turns: UseChat["turns"] }) {
  const answered = turns.filter((turn) => turn.result?.answer !== undefined);
  if (answered.length === 0)
    return <p className="p-3 text-[12.5px] text-muted-foreground">Пока нет ответов сервера.</p>;
  return (
    <div>
      {answered.map((turn) => {
        const answer = JSON.stringify(turn.result?.answer, null, 2);
        return (
          <Block
            key={turn.id}
            data-testid="turn-answer"
            data-turn-id={turn.id}
            copy={answer}
            title={
              <span className="truncate font-mono text-muted-foreground">
                Ход {turn.id} ·{" "}
                {turn.request.kind === "prompt" ? turn.request.text : `▶ ${turn.request.name}`}
              </span>
            }
          >
            <HighlightedCode code={answer} lang="json" />
          </Block>
        );
      })}
    </div>
  );
}

/** События, модель данных and the server's JSON answers of the agent's surfaces (PG-10, PG-11), in Russian like the rest of the Agent page; collapsible to its tab strip like the Workspace's bottom panel. */
export function AgentPanels({
  chat,
  log,
  toPreview,
  collapsed,
  onToggle,
}: Collapse & {
  chat: UseChat;
  log: AgentLog;
  toPreview: (surfaceId: string, value: unknown) => void;
}) {
  const events = log.useLog((state) => state.events);
  const dataModels = log.useLog((state) => state.dataModels);
  // A4-20: an edit is checked against the chat's merged surfaces (the panel shows why one is refused), then shown.
  const applyDataModel = (surfaceId: string, value: unknown) => {
    chat.chat.editDataModel(surfaceId, value);
    toPreview(surfaceId, value);
  };
  return (
    <Tabs
      defaultValue="events"
      className="flex h-full min-h-0 flex-col gap-0 bg-panel"
      data-testid="agent-panels"
      data-collapsed={collapsed}
    >
      <div className="flex h-10 shrink-0 items-center border-b px-3">
        <TabsList
          variant="underline"
          className="-mb-px h-10 py-0"
          onClick={() => collapsed && onToggle()}
        >
          <TabsTab value="events">
            События
            <TabCount value={events.length} />
          </TabsTab>
          <TabsTab value="data">
            Модель данных
            <TabCount value={Object.keys(dataModels).length} />
          </TabsTab>
          <TabsTab value="json">
            JSON
            <TabCount
              value={chat.turns.filter((turn) => turn.result?.answer !== undefined).length}
            />
          </TabsTab>
        </TabsList>
        <CollapseButton collapsed={collapsed} onToggle={onToggle} />
      </div>
      <TabsPanel value="events" className="min-h-0 flex-1 overflow-auto">
        <EventsPanel events={events} onClear={log.clear} text={EVENTS_RU} />
      </TabsPanel>
      <TabsPanel value="data" className="min-h-0 flex-1 overflow-hidden">
        <DataModelPanel dataModels={dataModels} onApply={applyDataModel} text={DATA_MODEL_RU} />
      </TabsPanel>
      <TabsPanel value="json" className="min-h-0 flex-1 overflow-auto">
        <AnswersPanel turns={chat.turns} />
      </TabsPanel>
    </Tabs>
  );
}
