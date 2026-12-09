import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import type { SurfaceModel } from "@a2ui/web_core/v0_9";
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { renderCatalog } from "./render-catalog.ts";
import { AtomicStore, type StoreApi } from "../validation/store.ts";

export type AtomicSurface = SurfaceModel<ReactComponentImplementation>;

export type RenderStore = AtomicStore<ReactComponentImplementation>;

export const StoreContext = createContext<RenderStore | undefined>(undefined);

/**
 * Optional provider around the chat: the surfaces of earlier replies stay known, so a later reply updates one in
 * place by its `surfaceId` and a history re-render never applies a reply twice. Disposes the store on unmount.
 *
 * Replies apply in the order their `<A2UISurface>` mount, so render them oldest first and keep earlier A2UI replies
 * mounted: an update that mounts before the reply that creates its surface fails (it is not retried), which is what a
 * list rendered newest first or a virtualized list that opens at the bottom would do.
 * @param props - `children`: the chat.
 * @returns the children inside the store's context.
 * @example
 * <A2UIStore>{messages.map((m) => <A2UISurface key={m.id} id={m.id} data={m.data} />)}</A2UIStore>
 */
export function A2UIStore({ children }: { readonly children: ReactNode }) {
  const [store] = useState(() => new AtomicStore(renderCatalog));
  useEffect(() => {
    return () => store.dispose();
  }, [store]);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

/**
 * The store's `validate(data, id?)`: `validate` plus the store's checks, so an update is accepted for a surface an
 * earlier reply created and references resolve against this data and the store. With an `id` a reply seen again is
 * the same reply and the same id with other data is rejected; a reply that was not applied under an id holds nothing.
 * @returns the store's API; re-renders its caller when the store changes.
 * @throws when there is no `<A2UIStore>` above the caller.
 */
export function useA2UIStore(): StoreApi {
  const store = useContext(StoreContext);
  if (store === undefined) throw new Error("useA2UIStore() needs an <A2UIStore> above it.");
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
