import type { KitRuntime, KitSettings } from "@agentic-ui/kit-settings";
import { usePreviewRuntime, type PreviewRuntimeEvents } from "./use-preview-runtime.ts";

const IGNORE: PreviewRuntimeEvents = {
  onAction: () => {},
  onDataModel: () => {},
  onError: () => {},
  onRendered: () => {},
};

/** A runtime for inline previews (catalog cards, detail view) that nothing listens to. */
export function useStaticRuntime(
  kit: KitSettings,
  messages: readonly unknown[],
): KitRuntime | undefined {
  return usePreviewRuntime(kit, messages, 0, IGNORE).runtime;
}
