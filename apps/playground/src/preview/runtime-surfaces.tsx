import { A2uiSurface, type ReactComponentImplementation } from "@a2ui/react/v0_9";
import type { SurfaceModel } from "@a2ui/web_core/v0_9";
import type { KitRuntime } from "@agentic-ui/kit-settings";
import { useCallback, useSyncExternalStore } from "react";
import { useSurfaces } from "./use-surfaces.ts";

const ROOT = "root";

/** Whether the surface holds its root component yet, live: without one the library can only draw "[Loading root...]". */
function useHasRoot(surface: SurfaceModel<ReactComponentImplementation>) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const created = surface.componentsModel.onCreated.subscribe(onChange);
      const deleted = surface.componentsModel.onDeleted.subscribe(onChange);
      return () => {
        created.unsubscribe();
        deleted.unsubscribe();
      };
    },
    [surface],
  );
  return useSyncExternalStore(subscribe, () => surface.componentsModel.has(ROOT));
}

function SurfaceOrNotice({ surface }: { surface: SurfaceModel<ReactComponentImplementation> }) {
  if (useHasRoot(surface)) return <A2uiSurface surface={surface} />;
  return (
    <p role="status" data-testid="surface-notice" style={{ color: "#718096", margin: 0 }}>
      Not rendered: surface “{surface.id}” has no root component (see the errors).
    </p>
  );
}

/** Every live surface of a runtime; one that has no root component says so instead of the library's placeholder. */
export function RuntimeSurfaces({ runtime }: { runtime: KitRuntime }) {
  const surfaces = useSurfaces(runtime.processor);
  return (
    <>
      {surfaces.map((surface) => (
        <SurfaceOrNotice key={surface.id} surface={surface} />
      ))}
    </>
  );
}
