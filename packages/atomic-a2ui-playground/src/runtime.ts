import type { ReactComponentImplementation } from "@a2ui/react/v0_9";
import { MessageProcessor, type A2uiMessage } from "@a2ui/web_core/v0_9";
import type { KitRuntime } from "@agentic-ui/kit-settings";
import { INCREMENTAL_VALIDATION, renderCatalog } from "atomic-a2ui/tooling";

export function createRuntime(): KitRuntime {
  const processor = new MessageProcessor<ReactComponentImplementation>([renderCatalog], undefined, {
    validationConfig: INCREMENTAL_VALIDATION,
  });
  return {
    processor,
    push: (messages) => processor.processMessages(structuredClone(messages) as A2uiMessage[]),
    dispose: () => processor.dispose(),
  };
}
