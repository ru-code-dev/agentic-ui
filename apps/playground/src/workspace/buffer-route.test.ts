import { atomicKit } from "atomic-a2ui-playground";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { SCRATCH_ID } from "../state/buffers.ts";
import { useSession } from "../state/session-store.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import {
  bufferAt,
  bufferPath,
  demoKind,
  followPath,
  installBufferRoute,
  openBuffer,
  previewDemoAt,
  previewPath,
  showBuffer,
  WORKSPACE,
} from "./buffer-route.ts";

const composition = atomicKit.compositionDemos[0]!;
const component = atomicKit.componentDemos[0]!;
const store = () => useWorkspace.getState();

afterEach(() => {
  store().resetAll();
  history.replaceState(null, "", "/workspace");
});

describe("[ATOMIC-R17] the Workspace URLs: one per left-menu item, the file or folder name as the segment", () => {
  it("names a composition under examples, a component demo under components, the scratch buffer as /workspace", () => {
    expect(demoKind(atomicKit, composition.id)).toBe("examples");
    expect(demoKind(atomicKit, component.id)).toBe("components");
    expect(demoKind(atomicKit, "nope")).toBeUndefined();
    expect(bufferPath(atomicKit, SCRATCH_ID)).toBe("/workspace");
    expect(bufferPath(atomicKit, composition.id)).toBe(`/workspace/examples/${composition.id}`);
    expect(bufferPath(atomicKit, component.id)).toBe(`/workspace/components/${component.id}`);
    expect(bufferPath(atomicKit, "nope")).toBe(WORKSPACE);
  });

  it("reads the buffer a URL names, and nothing from a URL of another page, a demo the kit lacks or a demo under the wrong kind", () => {
    expect(bufferAt(atomicKit, "/workspace")).toBe(SCRATCH_ID);
    expect(bufferAt(atomicKit, `/workspace/examples/${composition.id}`)).toBe(composition.id);
    expect(bufferAt(atomicKit, `/workspace/components/${component.id}`)).toBe(component.id);
    expect(bufferAt(atomicKit, `/workspace/components/${composition.id}`)).toBeUndefined();
    expect(bufferAt(atomicKit, `/workspace/examples/${component.id}`)).toBeUndefined();
    expect(bufferAt(atomicKit, "/workspace/examples/nope")).toBeUndefined();
    expect(bufferAt(atomicKit, "/workspace/examples")).toBeUndefined();
    for (const other of ["/", "/components", `/components/${component.id}`, "/agent", "/preview"])
      expect(bufferAt(atomicKit, other), other).toBeUndefined();
  });

  it("names a demo's full-screen preview URL and reads the demo back from it", () => {
    expect(previewPath(atomicKit, composition.id)).toBe(`/preview/examples/${composition.id}`);
    expect(previewPath(atomicKit, component.id)).toBe(`/preview/components/${component.id}`);
    expect(previewPath(atomicKit, SCRATCH_ID)).toBeUndefined();
    expect(previewDemoAt(atomicKit, `/preview/examples/${composition.id}`)).toBe(composition);
    expect(previewDemoAt(atomicKit, `/preview/components/${component.id}`)).toBe(component);
    expect(previewDemoAt(atomicKit, `/preview/components/${composition.id}`)).toBeUndefined();
    expect(previewDemoAt(atomicKit, "/preview")).toBeUndefined();
    expect(previewDemoAt(atomicKit, "/preview/examples/nope")).toBeUndefined();
  });
});

describe("[ATOMIC-R17] the store follows the URL", () => {
  it("showBuffer opens the buffer with a clean session, and leaves the session alone for the buffer already shown", () => {
    const log = () =>
      useSession.getState().logEvent({
        time: "t",
        kind: "action",
        surfaceId: "s",
        name: "e",
        context: undefined,
        dataModel: undefined,
      });
    showBuffer(composition.id);
    expect(store().activeId).toBe(composition.id);
    log();
    showBuffer(composition.id);
    expect(useSession.getState().events).toHaveLength(1);
    showBuffer(component.id);
    expect(store().activeId).toBe(component.id);
    expect(useSession.getState().events).toHaveLength(0);
  });

  it("followPath opens the buffer of a Workspace URL and changes nothing for another page's URL", () => {
    followPath(`/workspace/examples/${composition.id}`);
    expect(store().activeId).toBe(composition.id);
    followPath("/agent");
    expect(store().activeId).toBe(composition.id);
    followPath("/workspace/examples/nope");
    expect(store().activeId).toBe(composition.id);
    followPath("/workspace");
    expect(store().activeId).toBe(SCRATCH_ID);
  });

  it("installBufferRoute follows the URL now and after every navigation; openBuffer navigates to the buffer's URL", () => {
    history.replaceState(null, "", `/workspace/components/${component.id}/`);
    const uninstall = installBufferRoute(`/workspace/components/${component.id}`);
    expect(store().activeId).toBe(component.id);
    openBuffer(composition.id);
    expect(location.pathname).toBe(`/workspace/examples/${composition.id}/`);
    expect(store().activeId).toBe(composition.id);
    history.replaceState(null, "", "/workspace/");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(store().activeId).toBe(SCRATCH_ID);
    uninstall();
    openBuffer(component.id);
    expect(location.pathname).toBe(`/workspace/components/${component.id}/`);
    expect(store().activeId).toBe(SCRATCH_ID);
  });
});
