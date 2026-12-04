/**
 * SV-C28 atomic multi-turn referee: a chat's replies applied in order by atomic's own chat surfaces (the store the
 * playground's Agent page runs, `atomicKit.createChatSurfaces` of the package dist — the same checks as
 * `useA2UIStore().validate`), so the agreement proves the server == atomic. A step `"rollback"` (DEC-064) drops the
 * previous step when the page showed it (`undoReply`), as the page's surfaces and the server do.
 * Usage: node apps/agent-server/tests/agreement/atomic-chat-referee.mjs <sequences.json>   ([{ id, steps }])
 * Prints [{ id, steps: [{ valid, error, state }] }]; state = { surfaceId: { components: { id: { id, component,
 * ...properties } }, data } } as JSON.stringify writes it (the shape of surface-referee.mjs).
 */
import { readFileSync } from "node:fs";
import { importWithDom } from "./dom-stub.mjs";

const { atomicKit } = await importWithDom("atomic-a2ui-playground");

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

const sequences = JSON.parse(readFileSync(process.argv[2], "utf8"));
const out = sequences.map(({ id, steps }) => {
  const surfaces = atomicKit.createChatSurfaces();
  let last = false; // whether the previous step was accepted (the page undoes only a reply it showed)
  return {
    id,
    steps: steps.map((messages) => {
      if (messages === "rollback") {
        if (last) surfaces.undoReply();
        last = false;
        return { valid: true, error: null, state: snapshot(surfaces.processor) };
      }
      const verdict = surfaces.apply(messages);
      last = verdict.ok;
      return {
        valid: verdict.ok,
        error: verdict.ok ? null : verdict.errors.join("\n"),
        state: snapshot(surfaces.processor),
      };
    }),
  };
});
process.stdout.write(JSON.stringify(out));
