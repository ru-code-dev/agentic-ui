import type { KitSettings, KitSurface } from "@agentic-ui/kit-settings";
import { useEffect, useState } from "react";
import type { LoggedCall } from "./connection.ts";

const messagesOf = (call: LoggedCall): readonly unknown[] => {
  const { reply } = call;
  const messages =
    typeof reply === "object" && reply !== null ? Reflect.get(reply, "messages") : [];
  return Array.isArray(messages) ? messages : [];
};

/**
 * The surfaces the server's replies made, for a demo that keeps its surfaces to itself: every reply of the
 * chat (`/prompt` and `/action`) replayed on one clean runtime of the kit; a reply the runtime refuses is skipped.
 */
export function useRepliedSurfaces(
  kit: KitSettings,
  calls: readonly LoggedCall[],
): readonly KitSurface[] {
  const [surfaces, setSurfaces] = useState<readonly KitSurface[]>([]);
  useEffect(() => {
    const runtime = kit.createRuntime();
    for (const call of calls) {
      if (call.status !== 200 || !/^POST \/(prompt|action)$/.test(call.request)) continue;
      try {
        runtime.push(messagesOf(call));
      } catch {
        continue;
      }
    }
    setSurfaces([...runtime.processor.getSurfaces().values()]);
    return () => runtime.dispose();
  }, [kit, calls]);
  return surfaces;
}
