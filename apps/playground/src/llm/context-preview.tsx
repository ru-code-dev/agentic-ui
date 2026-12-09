import type { KitRuntime } from "@agentic-ui/kit-settings";
import { RuntimeSurfaces } from "../preview/runtime-surfaces.tsx";
import { useStaticRuntime } from "../preview/use-static-runtime.ts";
import { useKit } from "../state/use-kit.ts";

function Surfaces({ messages }: { messages: readonly unknown[] }) {
  const kit = useKit();
  const runtime = useStaticRuntime(kit, messages);
  if (runtime === undefined) return null;
  return <Rendered runtime={runtime} />;
}

function Rendered({ runtime }: { runtime: KitRuntime }) {
  return runtime.processor.getSurfaces().size === 0 ? (
    <p className="text-[12.5px] text-muted-foreground" data-testid="context-preview-empty">
      Nothing to draw: these messages change a surface an earlier example creates.
    </p>
  ) : (
    <RuntimeSurfaces runtime={runtime} />
  );
}

/** A reply rendered in the page with the kit's scoped provider, on the kit's page background. */
export function ContextPreview({ messages }: { messages: readonly unknown[] }) {
  const kit = useKit();
  return (
    <div className="bg-(--kit-page-bg) p-4" data-testid="context-preview">
      <div className="w-[480px] max-w-full">
        <kit.Provider>
          <Surfaces messages={messages} />
        </kit.Provider>
      </div>
    </div>
  );
}
