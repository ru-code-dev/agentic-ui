import { ArrowUpRight } from "lucide-react";
import { Link } from "../app/router.tsx";
import { useKit } from "../state/use-kit.ts";
import { KitTag } from "./kit-badge.tsx";
import { SnippetPreview } from "./snippet-preview.tsx";

/** `/components`: the kit's components as cards with live inline previews of their demos, each linking to `/components/<slug>` (PG-20). */
export function ComponentsPage() {
  const kit = useKit();
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-8 py-8">
        <header className="flex flex-col gap-1">
          <h1 className="font-semibold text-xl tracking-tight">Components</h1>
          <p className="text-[13px] text-muted-foreground">
            The {kit.label} contract: {kit.componentDemos.length} components rendered live in a
            scoped kit root.
          </p>
        </header>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {kit.componentDocs.map((doc) => {
            const demo = kit.componentDemos.find((candidate) => candidate.id === doc.slug);
            return demo === undefined ? null : (
              <article
                key={demo.id}
                className="group flex flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/15"
                data-testid={`card-${demo.id}`}
              >
                <div className="relative h-44 overflow-hidden bg-(--kit-page-bg)">
                  <div className="absolute inset-0 flex items-center justify-center overflow-hidden p-4 [&>div]:min-w-0 [&>div]:max-w-full">
                    <SnippetPreview messages={demo.messages} testId={`snippet-${demo.id}`} />
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-(--kit-page-bg) to-transparent" />
                </div>
                <Link
                  to={`/components/${doc.slug}`}
                  className="flex items-start gap-3 border-t px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-medium text-[13.5px]">{doc.name}</h2>
                      {doc.cardTags.map((tag) => (
                        <KitTag key={tag.label} {...tag} />
                      ))}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[12px] text-muted-foreground">
                      {demo.description}
                    </p>
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
