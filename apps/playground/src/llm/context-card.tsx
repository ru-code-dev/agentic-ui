import { useState, type ReactNode } from "react";
import { HighlightedCode, type CodeLanguage } from "../code/highlight.tsx";
import { cn } from "../lib/utils.ts";
import { Block } from "../components/block.tsx";
import { Tabs, TabsList, TabsPanel, TabsTab } from "../components/ui/tabs.tsx";

/** One view of a card: what the tab shows and what the card's copy button copies while it is open. */
export interface CardTab {
  readonly id: string;
  readonly label: string;
  readonly copyLabel: string;
  readonly copy: string;
  readonly body: ReactNode;
}

/** A tab that shows `code` highlighted and copies it. */
export const codeTab = (
  id: string,
  label: string,
  code: string,
  lang: CodeLanguage,
  copyLabel = `Copy ${label}`,
): CardTab => ({
  id,
  label,
  copyLabel,
  copy: code,
  body: (
    <div className="max-h-96 overflow-auto">
      <HighlightedCode code={code} lang={lang} wrap />
    </div>
  ),
});

/**
 * One item of the context as a card: collapsed until its header is clicked; open, it shows its tabs (a card with
 * one view shows no tab bar), and the header's copy button copies what the open tab shows.
 */
export function ContextCard({
  id,
  title,
  kind,
  muted = false,
  tabs,
}: {
  id: string;
  title: string;
  kind: string;
  /** The card is not part of the output the page assembles: dimmed and tagged. */
  muted?: boolean;
  tabs: readonly [CardTab, ...CardTab[]];
}) {
  const [chosen, setChosen] = useState(tabs[0].id);
  const active = tabs.find((tab) => tab.id === chosen) ?? tabs[0];
  return (
    <Block
      data-testid={`context-card-${id}`}
      data-in-output={!muted}
      className={cn("overflow-clip rounded-lg border bg-card", muted && "opacity-50")}
      title={
        <>
          <span className="truncate font-medium">{title}</span>
          <span className="text-[11px] text-muted-foreground">
            {muted ? `${kind} · not in output` : kind}
          </span>
        </>
      }
      copy={active.copy}
      copyLabel={`${active.copyLabel} (${title})`}
    >
      {tabs.length === 1 ? (
        active.body
      ) : (
        <Tabs value={active.id} onValueChange={setChosen} className="gap-0">
          <TabsList variant="underline" className="w-full justify-start border-b px-3">
            {tabs.map((tab) => (
              <TabsTab key={tab.id} value={tab.id} className="grow-0 px-3">
                {tab.label}
              </TabsTab>
            ))}
          </TabsList>
          {tabs.map((tab) => (
            <TabsPanel key={tab.id} value={tab.id}>
              {tab.body}
            </TabsPanel>
          ))}
        </Tabs>
      )}
    </Block>
  );
}
