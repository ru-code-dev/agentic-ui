import type { KitSettings } from "@agentic-ui/kit-settings";
import { validate } from "atomic-a2ui";
import { CATALOG_ID, contract } from "atomic-a2ui/tooling";
import { context } from "./context.ts";
import { componentDocs } from "./docs.ts";
import { createChatSurfaces } from "./chat-surfaces.ts";
import { componentDemos, compositionDemos, mockRules } from "./demos.ts";
import { integrations } from "./integrations.ts";
import { layout } from "./layout/index.ts";
import { LightProvider } from "./light-provider.tsx";
import { createRuntime } from "./runtime.ts";
import { atomicScript } from "./script.ts";

const contractVersion: string = import.meta.env.CONTRACT_VERSION;

export const atomicKit = {
  id: "atomic",
  label: "atomic",
  catalogId: CATALOG_ID,
  contractVersion,
  theme: { mode: "light", background: "#ffffff" },
  catalog: contract as KitSettings["catalog"],
  Provider: LightProvider,
  layout,
  validate,
  context: context(compositionDemos, componentDemos),
  componentDocs: componentDocs(),
  createRuntime,
  createChatSurfaces,
  componentDemos,
  compositionDemos,
  mockRules,
  integrations,
  script: atomicScript,
} satisfies KitSettings;
