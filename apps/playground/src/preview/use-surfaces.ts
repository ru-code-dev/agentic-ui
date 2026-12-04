import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import type { MessageProcessor, SurfaceModel } from "@a2ui/web_core/v0_9";
import { useCallback, useRef, useSyncExternalStore } from "react";

type Surface = SurfaceModel<ReactComponentImplementation>;

/** The processor's live surfaces, in creation order. */
export function useSurfaces(processor: MessageProcessor<ReactComponentImplementation>) {
  const snapshot = useRef<readonly Surface[]>([]);
  const subscribe = useCallback(
    (onChange: () => void) => {
      const refresh = () => {
        snapshot.current = [...processor.getSurfaces().values()];
        onChange();
      };
      refresh();
      const created = processor.onSurfaceCreated(refresh);
      const deleted = processor.onSurfaceDeleted(refresh);
      return () => {
        created.unsubscribe();
        deleted.unsubscribe();
      };
    },
    [processor],
  );
  return useSyncExternalStore(subscribe, () => snapshot.current);
}
