/**
 * SV-C28 atomic multi-turn referee: a chat's replies applied in order by atomic's own store (`AtomicStore` of the
 * Node-safe entry `atomic-a2ui/validate` over the schema-only `contract`: the same checks as `useA2UIStore().validate`
 * and the playground's Agent page, no component and no UI library loaded), so the agreement proves the server ==
 * atomic. A step `"rollback"` (DEC-064) drops the previous step when the page showed it (the kit's `undoReply`: the
 * accepted replies replayed into a fresh store; a rejected step is never shown, so nothing is undone after it), as
 * the page's surfaces and the server do.
 * Usage: node apps/agent-server/tests/agreement/atomic-chat-referee.mjs <sequences.json>   ([{ id, steps }])
 * Prints [{ id, steps: [{ valid, error, state }] }]; state = { surfaceId: { components: { id: { id, component,
 * ...properties } }, data } } as JSON.stringify writes it (the shape of surface-referee.mjs).
 */
import { readFileSync } from "node:fs";
import { AtomicStore, contract } from "atomic-a2ui/validate";

const plain = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const snapshot = (processor) =>
  Object.fromEntries(
    [...processor.getSurfaces().entries()].map(([sid, surface]) => [
      sid,
      {
        components: Object.fromEntries(
          [...surface.componentsModel.entries].map(([id, model]) => [
            id,
            plain({ id, ...model.properties, component: model.type }),
          ]),
        ),
        data: plain(surface.dataModel.get("/")),
      },
    ]),
  );

/** The kit's chat surfaces (atomic-a2ui-playground `createChatSurfaces`) over the schema-only store. */
function chatSurfaces() {
  let store = new AtomicStore(contract);
  const replies = [];
  let undoable = false;
  return {
    get processor() {
      return store.processor;
    },
    apply(messages) {
      const verdict = store.apply(messages);
      if (verdict.ok) replies.push(messages);
      undoable = verdict.ok;
      return verdict;
    },
    undoReply() {
      if (!undoable) return false;
      undoable = false;
      replies.pop();
      store.dispose();
      store = new AtomicStore(contract);
      for (const reply of replies) store.apply(reply);
      return true;
    },
  };
}

const sequences = JSON.parse(readFileSync(process.argv[2], "utf8"));
const out = sequences.map(({ id, steps }) => {
  const surfaces = chatSurfaces();
  return {
    id,
    steps: steps.map((messages) => {
      if (messages === "rollback") {
        surfaces.undoReply();
        return { valid: true, error: null, state: snapshot(surfaces.processor) };
      }
      const verdict = surfaces.apply(messages);
      return {
        valid: verdict.ok,
        error: verdict.ok ? null : verdict.errors.join("\n"),
        state: snapshot(surfaces.processor),
      };
    }),
  };
});
process.stdout.write(JSON.stringify(out));
