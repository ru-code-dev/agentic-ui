import { RuntimeSurfaces } from "../preview/runtime-surfaces.tsx";
import { useStaticRuntime } from "../preview/use-static-runtime.ts";
import { useKit } from "../state/use-kit.ts";

/** A snippet rendered in-document with the kit's scoped provider (DEC-001). */
export function SnippetPreview({
  messages,
  testId,
}: {
  messages: readonly unknown[];
  testId?: string;
}) {
  const kit = useKit();
  const runtime = useStaticRuntime(kit, messages);
  return (
    <div data-testid={testId}>
      <kit.Provider>
        {runtime === undefined ? null : <RuntimeSurfaces runtime={runtime} />}
      </kit.Provider>
    </div>
  );
}
