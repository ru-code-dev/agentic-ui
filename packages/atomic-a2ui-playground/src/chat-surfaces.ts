import type { KitChatSurfaces } from "@agentic-ui/kit-settings";
import {
  AtomicStore,
  createdSurfaceIds,
  renderCatalog,
  updatedSurfaceIds,
} from "atomic-a2ui/tooling";

export function createChatSurfaces(): KitChatSurfaces {
  let store = new AtomicStore(renderCatalog);
  const replies: (readonly unknown[])[] = [];
  let undoable = false;
  const accept = (messages: readonly unknown[]) => {
    const verdict = store.apply(messages);
    if (verdict.ok) replies.push(messages);
    return verdict;
  };
  return {
    get processor() {
      return store.processor;
    },
    apply(messages) {
      const verdict = accept(messages);
      if (!verdict.ok) return verdict;
      undoable = true;
      const touched = new Set([...createdSurfaceIds(messages), ...updatedSurfaceIds(messages)]);
      return { ok: true, surfaceIds: [...touched].filter((id) => store.getSurface(id)) };
    },
    undoReply() {
      if (!undoable) return false;
      undoable = false;
      replies.pop();
      store.dispose();
      store = new AtomicStore(renderCatalog);
      for (const reply of replies) store.apply(reply);
      return true;
    },
    editDataModel(surfaceId, value) {
      const verdict = accept([
        { version: "v0.9", updateDataModel: { surfaceId, path: "/", value } },
      ]);
      if (!verdict.ok) throw new Error(verdict.errors.join("\n"));
      undoable = false;
    },
    dispose: () => store.dispose(),
  };
}
