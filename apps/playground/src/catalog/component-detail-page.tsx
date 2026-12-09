import type { KitComponentDoc, KitDemo, KitSettings, KitSource } from "@agentic-ui/kit-settings";
import { ChevronRight, LayoutPanelLeft } from "lucide-react";
import { Link } from "../app/router.tsx";
import { CodeBlock } from "../code/code-block.tsx";
import { RichText } from "../components/rich-text.tsx";
import { Button } from "../components/ui/button.tsx";
import { Tabs, TabsList, TabsPanel, TabsTab } from "../components/ui/tabs.tsx";
import { useKit } from "../state/use-kit.ts";
import { openBuffer } from "../workspace/buffer-route.ts";
import { KitTag } from "./kit-badge.tsx";
import { PropsTable } from "./props-table.tsx";
import { SnippetEditor, useSnippet } from "./snippet-editor.tsx";
import { SnippetPreview } from "./snippet-preview.tsx";

/** `/components/<slug>` (the component's folder): live preview, props table and the demo's JSON, the kit's sources and the JSON Schema, and a button that opens the demo's buffer in the Workspace (PG-20). */
export function ComponentDetailPage({ slug }: { slug: string }) {
  const kit = useKit();
  const doc = kit.componentDocs.find((candidate) => candidate.slug === slug);
  const demo = kit.componentDemos.find((candidate) => candidate.id === slug);
  if (doc === undefined || demo === undefined) {
    return <p className="p-8 text-muted-foreground">Unknown component “{slug}”.</p>;
  }
  return <ComponentPage key={`${kit.id}/${slug}`} kit={kit} doc={doc} demo={demo} />;
}

function ComponentPage({
  kit,
  doc,
  demo,
}: {
  kit: KitSettings;
  doc: KitComponentDoc;
  demo: KitDemo;
}) {
  const { name } = doc;
  const snippet = useSnippet(kit, demo);
  const tabs: readonly (KitSource & { readonly id: string })[] = [
    ...doc.sources.map((source) => ({ ...source, id: source.label })),
    {
      id: "schema",
      label: "JSON Schema",
      title: `catalog.json → components.${name}`,
      lang: "json",
      code: JSON.stringify(
        (kit.catalog.toJson().components as Record<string, unknown>)[name],
        null,
        2,
      ),
    },
  ];
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-8 py-8">
        <nav
          className="flex h-5 items-center gap-1 text-[12.5px] leading-5 text-muted-foreground"
          aria-label="Breadcrumb"
        >
          <Link to="/components" className="hover:text-foreground">
            Components
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="text-foreground">{name}</span>
        </nav>
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <h1 className="font-semibold text-2xl leading-8 tracking-tight">{name}</h1>
            <Button variant="outline" size="sm" onClick={() => openBuffer(demo.id)}>
              <LayoutPanelLeft />
              Open in Workspace
            </Button>
          </div>
          <p className="max-w-3xl text-[13.5px] leading-6 text-muted-foreground">
            <RichText text={doc.description} />
          </p>
          {doc.tags.length === 0 ? null : (
            <div
              className="flex min-h-6 flex-wrap items-center gap-1.5"
              data-testid="component-tags"
            >
              {doc.tags.map((tag) => (
                <KitTag key={tag.label} {...tag} />
              ))}
            </div>
          )}
        </header>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[530px_minmax(0,1fr)]">
          <section aria-label="Live preview" className="flex flex-col gap-2">
            <h2 className="font-medium text-[12px] leading-5 text-muted-foreground uppercase tracking-wider">
              Live preview
            </h2>
            <div className="min-h-64 overflow-hidden rounded-xl border bg-(--kit-page-bg) p-6">
              <div className="w-[480px] max-w-full">
                <SnippetPreview messages={snippet.messages} testId={`scoped-${demo.id}`} />
              </div>
            </div>
          </section>
          <section aria-label="Props" className="flex min-w-0 flex-col gap-2">
            <h2 className="font-medium text-[12px] leading-5 text-muted-foreground uppercase tracking-wider">
              Props
            </h2>
            <PropsTable props={doc.props} />
          </section>
        </div>
        <Tabs defaultValue="json" className="gap-3">
          <TabsList>
            <TabsTab value="json">JSON</TabsTab>
            {tabs.map((tab) => (
              <TabsTab key={tab.id} value={tab.id}>
                {tab.label}
              </TabsTab>
            ))}
          </TabsList>
          <TabsPanel value="json" className="h-[520px]">
            <SnippetEditor kit={kit} snippet={snippet} title={`${demo.id}.json`} />
          </TabsPanel>
          {tabs.map((tab) => (
            <TabsPanel key={tab.id} value={tab.id} className="h-[520px]">
              <CodeBlock code={tab.code} lang={tab.lang} title={tab.title} />
            </TabsPanel>
          ))}
        </Tabs>
      </div>
    </div>
  );
}
