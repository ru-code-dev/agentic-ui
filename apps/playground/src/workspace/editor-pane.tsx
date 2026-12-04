import { WandSparkles } from "lucide-react";
import { HighlightedCode } from "../code/highlight.tsx";
import { CopyButton } from "../components/copy-button.tsx";
import { IconButton } from "../components/icon-button.tsx";
import { HeaderBadge, PaneHeader } from "../components/pane-header.tsx";
import { Tabs, TabsList, TabsPanel, TabsTab } from "../components/ui/tabs.tsx";
import { schemaIssue } from "../editor/diagnose.ts";
import { messagesToJsx } from "../editor/jsx/to-jsx.ts";
import { JsonEditor } from "../editor/json-editor.tsx";
import { findDemo } from "../state/kit.ts";
import { sourceOf } from "../state/buffers.ts";
import { useSession } from "../state/session-store.ts";
import { useKit } from "../state/use-kit.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import type { Analysis } from "./use-analysis.ts";

const FORMAT_LABEL = {
  array: "Message array",
  jsonl: "JSONL",
  message: "Single message",
  example: "Example file",
  wrapper: "{ messages }",
} as const;

interface EditorPaneProps {
  readonly analysis: Analysis;
  readonly onFormat: () => void;
  readonly onForceRender: () => void;
}

function Status({ analysis }: { analysis: Analysis }) {
  if (analysis.empty)
    return (
      <HeaderBadge variant="outline" data-testid="editor-status">
        Empty
      </HeaderBadge>
    );
  if (!analysis.parse.ok)
    return (
      <HeaderBadge variant="error" data-testid="editor-status">
        Invalid JSON · line {analysis.parse.error.line}
      </HeaderBadge>
    );
  if (analysis.issue !== undefined)
    return (
      <HeaderBadge variant="warning" data-testid="editor-status">
        Schema error · line {analysis.issue.line}
      </HeaderBadge>
    );
  return (
    <HeaderBadge variant="success" data-testid="editor-status">
      Valid
    </HeaderBadge>
  );
}

/** Center pane: JSON editor, generated JSX and data model of the active buffer (PG-03, PG-21). */
export function EditorPane({ analysis, onFormat, onForceRender }: EditorPaneProps) {
  const { buffers, activeId, setSource } = useWorkspace();
  const source = sourceOf(buffers, activeId);
  const dataModels = useSession((state) => state.dataModels);
  const kit = useKit();
  const example = findDemo(kit, activeId);
  const messages = analysis.parse.ok ? analysis.parse.messages : [];
  return (
    <div className="flex h-full min-w-0 flex-col bg-panel">
      <Tabs defaultValue="json" className="flex h-full min-h-0 flex-col gap-0">
        <PaneHeader
          actions={
            <>
              <IconButton label="Format" shortcut="⌘S" onClick={onFormat}>
                <WandSparkles />
              </IconButton>
              <CopyButton text={source} label="Copy JSON" />
            </>
          }
        >
          <TabsList variant="underline" className="-mb-px h-10 py-0">
            <TabsTab value="json" className="max-xl:px-1.5">
              JSON
            </TabsTab>
            <TabsTab value="jsx" className="max-xl:px-1.5">
              JSX
            </TabsTab>
            <TabsTab value="data" className="max-xl:px-1.5">
              Data model
            </TabsTab>
          </TabsList>
          <span className="mx-1 h-4 w-px shrink-0 bg-border max-xl:hidden" />
          <Status analysis={analysis} />
          {analysis.parse.ok ? (
            <span
              className="hidden truncate text-[11.5px] text-muted-foreground 2xl:inline"
              title={example?.name}
            >
              {FORMAT_LABEL[analysis.parse.format]}
            </span>
          ) : null}
        </PaneHeader>
        <TabsPanel value="json" className="min-h-0 flex-1">
          <JsonEditor
            key={`${kit.id}/${activeId}`}
            mode={kit.theme.mode}
            value={source}
            onChange={setSource}
            onFormat={onFormat}
            onForceRender={onForceRender}
            diagnose={schemaIssue(kit.validate)}
          />
        </TabsPanel>
        <TabsPanel value="jsx" className="min-h-0 flex-1 overflow-auto" data-testid="jsx-view">
          <HighlightedCode code={messagesToJsx(messages)} lang="tsx" />
        </TabsPanel>
        <TabsPanel
          value="data"
          className="min-h-0 flex-1 overflow-auto"
          data-testid="editor-data-model"
        >
          <HighlightedCode code={JSON.stringify(dataModels, null, 2)} lang="json" />
        </TabsPanel>
      </Tabs>
    </div>
  );
}
