import type { KitContextSelection, KitSettings } from "@agentic-ui/kit-settings";
import type { ReactNode } from "react";
import { codeTab, ContextCard, type CardTab } from "./context-card.tsx";
import { ContextPreview } from "./context-preview.tsx";
import { inOutput, type Output } from "./final-output.ts";

const json = (value: unknown) => JSON.stringify(value, null, 2);

const previewTab = (messages: readonly unknown[]): CardTab => ({
  id: "preview",
  label: "Preview",
  copyLabel: "Copy demo JSON",
  copy: json(messages),
  body: <ContextPreview messages={messages} />,
});

function Heading({ children }: { children: ReactNode }) {
  return (
    <h2 className="pt-2 font-medium text-[11px] text-muted-foreground uppercase tracking-wider">
      {children}
    </h2>
  );
}

/**
 * One collapsed card per item of the selection, under the headings the selection panel uses (Prompt, Components,
 * Examples); the cards `output` does not hold are dimmed and say so.
 */
export function ItemCards({
  kit,
  selection,
  output,
}: {
  kit: KitSettings;
  selection: KitContextSelection;
  output: Output;
}) {
  const { texts, components, examples } = kit.context;
  const schemas = kit.catalog.toJson().components as Record<string, unknown>;
  const text = (id: string, title: string, prompt: string) => (
    <ContextCard
      id={id}
      title={title}
      kind="prompt text"
      muted={!inOutput(output, "text")}
      tabs={[codeTab("prompt", "Prompt text", prompt, "markdown")]}
    />
  );
  const usedComponents = Object.keys(components).filter((name) =>
    selection.components.includes(name),
  );
  const usedExamples = examples.filter((example) => selection.examples.includes(example.id));
  return (
    <div className="flex flex-col gap-2" data-testid="context-cards">
      <Heading>Prompt</Heading>
      {text("overview", "Overview", texts.overview)}
      {selection.instructions === ""
        ? null
        : text("instructions", "Your instructions", selection.instructions)}
      {selection.messageTypes ? text("message-types", "Message types", texts.messageTypes) : null}
      {selection.styleProps ? text("style-props", "Style props", texts.styleProps) : null}
      {selection.rules ? text("rules", "Rules", texts.rules) : null}
      {usedComponents.length === 0 ? null : (
        <>
          <Heading>Components</Heading>
          {usedComponents.map((name) => {
            const slug = kit.componentDocs.find((doc) => doc.name === name)?.slug;
            const demo = kit.componentDemos.find((candidate) => candidate.id === slug);
            return (
              <ContextCard
                key={name}
                id={`component-${name}`}
                title={name}
                kind="component"
                muted={!inOutput(output, "component")}
                tabs={[
                  codeTab("contract", "Contract JSON", json(schemas[name]), "json"),
                  codeTab("prompt", "Prompt text", components[name] as string, "markdown"),
                  ...(demo === undefined ? [] : [previewTab(demo.messages)]),
                ]}
              />
            );
          })}
        </>
      )}
      {usedExamples.length === 0 ? null : (
        <>
          <Heading>Examples</Heading>
          {usedExamples.map((example) => (
            <ContextCard
              key={example.id}
              id={example.id}
              title={example.name}
              kind={example.kind}
              muted={!inOutput(output, "example")}
              tabs={[
                codeTab("messages", "Messages JSON", json(example.messages), "json"),
                previewTab(example.messages),
              ]}
            />
          ))}
        </>
      )}
    </div>
  );
}
