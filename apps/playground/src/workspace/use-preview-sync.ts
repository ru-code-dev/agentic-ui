import { useCallback, useEffect, useRef } from "react";
import { deletedSurfaces } from "../preview/deleted-surfaces.ts";
import { useChannel } from "../preview/use-channel.ts";
import { useSession } from "../state/session-store.ts";
import { useWorkspace } from "../state/workspace-store.ts";
import { matchingReplies } from "./mock-replies.ts";
import type { Analysis } from "./use-analysis.ts";

const surfaceOf = (messages: readonly unknown[]) =>
  JSON.stringify(messages).match(/"surfaceId":"([^"]+)"/)?.[1] ?? "";

/**
 * The app side of the preview channel (PG-24): renders every text that parses (a schema-invalid one shows its
 * runtime errors); while the JSON does not parse, the preview goes back to the last text that was also valid, or
 * to nothing, so the header and the Errors panel always describe what the frame shows; an emptied buffer shows
 * nothing at all. Logs actions, answers
 * them with matching mock rules, and collects data models and errors. Messages of preview tabs from another
 * build are ignored and flagged (PG-28).
 */
export function usePreviewSync(analysis: Analysis, buffer: string) {
  const shown = useRef<{ messages: readonly unknown[]; valid: boolean }>({
    messages: [],
    valid: false,
  });
  const lastValid = useRef<readonly unknown[]>();
  const session = useSession.getState;

  const post = useChannel((message) => {
    switch (message.type) {
      case "hello":
        post({ type: "render", messages: shown.current.messages, revision: session().revision });
        return;
      case "action": {
        const { name, surfaceId, context, dataModel, timestamp } = message;
        session().logEvent({
          time: timestamp,
          kind: "action",
          surfaceId,
          name,
          context,
          dataModel,
        });
        for (const reply of matchingReplies(useWorkspace.getState().mockRules, name)) {
          for (const surfaceId of deletedSurfaces(reply.messages))
            session().forgetDataModel(surfaceId);
          post({ type: "reply", messages: reply.messages });
          session().logEvent({
            time: new Date().toISOString(),
            kind: "reply",
            surfaceId: surfaceOf(reply.messages),
            name: `${name} → ${reply.rule.id}`,
            context: undefined,
            dataModel: undefined,
          });
        }
        return;
      }
      case "dataModel":
        session().setDataModel(message.surfaceId, message.value);
        return;
      case "error":
        session().reportError(message.source, message.message);
        return;
      case "rendered":
        session().markRendered(message.revision);
        return;
      default:
        return;
    }
  }, session().noteOtherBuild);

  const render = useCallback(
    (messages: readonly unknown[], valid: boolean) => {
      shown.current = { messages, valid };
      if (valid) lastValid.current = messages;
      session().clearPreviewErrors();
      post({ type: "render", messages, revision: session().bumpRevision(valid) });
    },
    [post, session],
  );

  // A new page, or another buffer, starts from an empty frame: nothing of the previous text is "last valid".
  useEffect(() => {
    lastValid.current = undefined;
    render([], false);
  }, [buffer, render]);

  useEffect(() => {
    if (analysis.parse.ok) render(analysis.parse.messages, analysis.issue === undefined);
    else if (analysis.empty) {
      // An emptied buffer is a fresh one: no render, no data model, no "last valid text" to go back to.
      lastValid.current = undefined;
      if (shown.current.messages.length > 0) render([], false);
    } else if (!shown.current.valid && shown.current.messages.length > 0)
      render(lastValid.current ?? [], lastValid.current !== undefined);
  }, [analysis, render]);

  return {
    /** Ctrl/Cmd+Enter: render what the preview shows again from a clean state (PG-17). */
    forceRender: () => render(shown.current.messages, shown.current.valid),
    applyDataModel: (surfaceId: string, value: unknown) =>
      post({ type: "applyDataModel", surfaceId, value }),
  };
}
