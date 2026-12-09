import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { SIZES } from "../../src/contract/size.ts";
import { A2UIStore } from "../../src/render/store.tsx";
import { A2UISurface, type A2UIAction, type A2UIFailure } from "../../src/render/surface.tsx";

export const create = (surfaceId: string): A2uiMessage =>
  ({
    version: "v0.9",
    createSurface: { surfaceId, catalogId: "urn:atomic-a2ui:v1" },
  }) as A2uiMessage;

export const components = (surfaceId: string, list: readonly object[]): A2uiMessage =>
  ({ version: "v0.9", updateComponents: { surfaceId, components: list } }) as A2uiMessage;

export const data = (surfaceId: string, path: string, value: unknown): A2uiMessage =>
  ({ version: "v0.9", updateDataModel: { surfaceId, path, value } }) as A2uiMessage;

export const remove = (surfaceId: string): A2uiMessage =>
  ({ version: "v0.9", deleteSurface: { surfaceId } }) as A2uiMessage;

export const surface = (surfaceId: string, list: readonly object[]): A2uiMessage[] => [
  create(surfaceId),
  components(surfaceId, list),
];

export const everySize = (component: string, props: Record<string, unknown>): A2uiMessage[] =>
  surface("sizes", [
    { id: "root", component: "Box", direction: "column", gap: 1, children: [...SIZES] },
    ...SIZES.map((size) => Object.assign({}, props, { id: size, component, size })),
  ]);

export interface Handlers {
  readonly onAction?: (action: A2UIAction) => void;
  readonly onError?: (failure: A2UIFailure) => void;
  readonly fallback?: (failure: A2UIFailure) => ReactElement;
}

export function renderData(messages: readonly A2uiMessage[], handlers: Handlers = {}) {
  return render(<A2UISurface data={messages} {...handlers} />);
}

export function renderInStore(children: ReactElement) {
  return render(<A2UIStore>{children}</A2UIStore>);
}
