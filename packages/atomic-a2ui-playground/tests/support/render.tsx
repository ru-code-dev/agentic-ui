import type { A2uiMessage } from "@a2ui/web_core/v0_9";
import { A2UISurface } from "atomic-a2ui";
import { LightProvider } from "../../src/light-provider.tsx";
import { render } from "@testing-library/react";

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

export const renderData = (messages: readonly A2uiMessage[]) =>
  render(
    <LightProvider>
      <A2UISurface data={messages} />
    </LightProvider>,
  );
