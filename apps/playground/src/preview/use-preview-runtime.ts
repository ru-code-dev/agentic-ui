import type { KitRuntime, KitSettings } from "@agentic-ui/kit-settings";
import { useEffect, useRef, useState } from "react";
import type { ErrorSource } from "./channel.ts";

export interface RuntimeEvents {
  readonly onAction: (
    action: { name: string; surfaceId: string; context: unknown; timestamp: string },
    dataModel: unknown,
  ) => void;
  readonly onDataModel: (surfaceId: string, value: unknown) => void;
  readonly onError: (source: ErrorSource, message: string) => void;
}

export interface PreviewRuntimeEvents extends RuntimeEvents {
  readonly onRendered: (revision: number) => void;
}

export interface PreviewRuntime {
  readonly runtime: KitRuntime | undefined;
  /** The revision `runtime` was made for: what to key an error boundary on, so a new runtime never meets an old failure. */
  readonly runtimeRevision: number | undefined;
  /** Applies messages on top of the current state (mock replies, data-model edits). */
  readonly apply: (messages: readonly unknown[]) => void;
}

const plain = (value: unknown): unknown =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

/**
 * Reports what happens in a runtime's surfaces through `events()` (read at every report, so it may change):
 * actions with the surface's data model when it sends one, data models (on every change), expression errors per
 * surface. Surfaces that exist already are watched too. Returns stop.
 */
export function watchRuntime(
  processor: KitRuntime["processor"],
  events: () => RuntimeEvents,
): () => void {
  const stops: Array<() => void> = [];
  const watch = (surfaceId: string) => {
    const surface = processor.getSurface(surfaceId);
    // A4-14: expression and catalog errors (a function call failing at evaluation) are reported per
    // surface, not by the runtime's message processing; they go to the same banner.
    const failed = surface?.onError.subscribe((error) =>
      events().onError("runtime", `${surfaceId}: ${error.message}`),
    );
    if (failed !== undefined) stops.push(() => failed.unsubscribe());
    const dataModel = surface?.dataModel;
    if (dataModel === undefined) return;
    const subscription = dataModel.subscribe("/", (value) =>
      events().onDataModel(surfaceId, plain(value)),
    );
    stops.push(() => subscription.unsubscribe());
    events().onDataModel(surfaceId, plain(dataModel.get("/")));
  };
  for (const surfaceId of processor.getSurfaces().keys()) watch(surfaceId);
  const created = processor.onSurfaceCreated((surface) => watch(surface.id));
  const acted = processor.model.onAction.subscribe((action) => {
    const surface = processor.getSurface(action.surfaceId);
    events().onAction(
      action,
      plain(surface?.sendDataModel === true ? surface.dataModel.get("/") : undefined),
    );
  });
  stops.push(
    () => created.unsubscribe(),
    () => acted.unsubscribe(),
  );
  return () => {
    for (const stop of stops) stop();
  };
}

/**
 * Renders `messages` from a clean runtime of the kit for every new `revision`, and reports actions,
 * data models (on every change), errors (message processing and each surface's expression errors)
 * and render completion through `events`.
 */
export function usePreviewRuntime(
  kit: KitSettings,
  messages: readonly unknown[] | undefined,
  revision: number,
  events: PreviewRuntimeEvents,
): PreviewRuntime {
  const [current, setCurrent] = useState<{ runtime: KitRuntime; revision: number }>();
  const runtimeRef = useRef<KitRuntime | undefined>(undefined);
  const eventsRef = useRef(events);
  eventsRef.current = events;

  useEffect(() => {
    if (messages === undefined) return;
    const next = kit.createRuntime();
    const stop = watchRuntime(next.processor, () => eventsRef.current);
    try {
      next.push(messages);
    } catch (error) {
      eventsRef.current.onError("runtime", error instanceof Error ? error.message : String(error));
    }
    runtimeRef.current = next;
    setCurrent({ runtime: next, revision });
    eventsRef.current.onRendered(revision);
    return () => {
      stop();
      next.dispose();
      runtimeRef.current = undefined;
    };
  }, [kit, messages, revision]);

  return {
    runtime: current?.runtime,
    runtimeRevision: current?.revision,
    apply: (more) => {
      try {
        runtimeRef.current?.push(more);
      } catch (error) {
        eventsRef.current.onError(
          "runtime",
          error instanceof Error ? error.message : String(error),
        );
      }
    },
  };
}
