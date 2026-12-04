import { ModelPicker } from "../chats/model-picker.tsx";
import type { UseChat } from "./use-chat.ts";

/** SV-C25: the chat's model from GET /models; hidden when the server offers no list. */
export function ModelSelect({ chat }: { chat: UseChat }) {
  const { models } = chat;
  if (models === undefined) return null;
  return (
    <ModelPicker
      list={models.list}
      current={models.current}
      pending={models.pending}
      error={models.error}
      disabled={chat.working !== undefined}
      choose={(id) => void chat.setModel(id)}
    />
  );
}
