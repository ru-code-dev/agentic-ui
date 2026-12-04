/**
 * Probe of an @a2ui/agent 0.0.2 RendererState defect (why atomic's chat surfaces replay accepted steps instead of
 * trusting transaction rollback): a reply that retypes a shown component and is then rejected is rolled back
 * without that component. Prints { before, after } (component ids of surface "s").
 */
import { RendererState } from "@a2ui/agent";
import { importWithDom } from "./dom-stub.mjs";

const { contract } = await importWithDom("atomic-a2ui/tooling");
const v = "v0.9";
const comps = (...components) => ({ version: v, updateComponents: { surfaceId: "s", components } });
const state = new RendererState([contract]);
const ids = () => [...state.getSurface("s").componentsModel.values].map((c) => `${c.id}:${c.type}`);
state.transaction((s) =>
  s.checkTopology(
    s.apply([
      { version: v, createSurface: { surfaceId: "s", catalogId: contract.id } },
      comps(
        { id: "root", component: "Flex", children: ["cta"] },
        { id: "cta", component: "Text", text: "a" },
      ),
    ]),
  ),
);
const before = ids();
try {
  state.transaction((s) =>
    s.checkTopology(
      s.apply([
        comps({ id: "cta", component: "Title", text: "b" }),
        comps({ id: "root", component: "Flex", children: ["root"] }),
      ]),
    ),
  );
} catch {
  // the self-reference rejects the reply
}
process.stdout.write(JSON.stringify({ before, after: ids() }));
