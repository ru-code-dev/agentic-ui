import { useCallback, useEffect, useMemo, useRef } from "react";
import { deletedSurfaces } from "../preview/deleted-surfaces.ts";
import { useChannel } from "../preview/use-channel.ts";
import type { AgentLog } from "./agent-chat.ts";
import type { ChatTurn } from "./chat-state.ts";
import type { UseChat } from "./use-chat.ts";

/** The messages each turn applied, in order: the preview is a function of them (a restored chat re-applies the same). */
const appliedBy = (turns: readonly ChatTurn[]): readonly (readonly unknown[])[] =>
  turns.flatMap((turn) => (turn.result?.messages.length ? [turn.result.messages] : []));

/**
 * The Agent page's side of the preview channel: the `/preview` document in the device frame renders what the
 * chat's turns applied (`render` from a clean state on greeting, a new or another chat or a changed history, `reply`
 * for what a new turn adds) and tells back its actions, data models and render errors, which go where the page's
 * own surfaces' used to: the log and the chat. Returns what the Data model tab sends to the preview.
 */
export function useAgentPreview({ chat, chatId, turns }: UseChat, log: AgentLog) {
  const applied = useMemo(() => appliedBy(turns), [turns]);
  const shown = useRef<{ chatId: string; applied: typeof applied }>();
  const revision = useRef(0);
  const latest = useRef({ chatId, applied });
  latest.current = { chatId, applied };

  const post = useChannel((message) => {
    switch (message.type) {
      case "hello":
        render();
        return;
      case "action": {
        const { name, surfaceId, context, timestamp, dataModel } = message;
        log.action({ name, surfaceId, context, timestamp, dataModel }, !chat.busy());
        void chat.action({ name, surfaceId, context, dataModel });
        return;
      }
      case "dataModel":
        log.dataModel(message.surfaceId, message.value);
        return;
      case "error":
        if (message.source !== "console") log.error(message.message);
        return;
      default:
        return;
    }
  });

  const render = useCallback(() => {
    shown.current = latest.current;
    log.forgetDataModels();
    post({ type: "render", messages: latest.current.applied.flat(), revision: ++revision.current });
  }, [post, log]);

  useEffect(() => {
    const before = shown.current;
    if (before === undefined) return;
    const grown =
      before.chatId === chatId &&
      before.applied.length <= applied.length &&
      before.applied.every((part, index) => part === applied[index]);
    if (!grown) {
      render();
      return;
    }
    shown.current = { chatId, applied };
    const added = applied.slice(before.applied.length).flat();
    if (added.length === 0) return;
    for (const surfaceId of deletedSurfaces(added)) log.forgetDataModel(surfaceId);
    post({ type: "reply", messages: added });
  }, [chatId, applied, post, render, log]);

  return (surfaceId: string, value: unknown) => post({ type: "applyDataModel", surfaceId, value });
}
