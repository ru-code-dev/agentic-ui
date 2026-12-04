import type { UseChat } from "./use-chat.ts";
import { ClipboardPaste } from "lucide-react";
import { useState } from "react";
import { ChatInput } from "../chats/chat-input.tsx";
import { Button } from "../components/ui/button.tsx";

const SAMPLE =
  "Дата,Магазин,Сумма\n2026-10-01,Пятёрочка,1250\n2026-10-03,Аптека,640\n2026-10-04,Такси,890\n\n" +
  "Покажи эти траты таблицей с итоговой суммой.";

/** Paste + instruction, sent with the button or Enter. */
export function Composer({ chat }: { chat: UseChat }) {
  const [text, setText] = useState("");
  // A3-17: nothing is sent while a model change is in flight.
  const busy = chat.working !== undefined || chat.models?.pending === true;
  return (
    <ChatInput
      value={text}
      onChange={setText}
      onSend={() => {
        void chat.send(text);
        setText("");
      }}
      busy={busy}
      label="Данные и инструкция"
      placeholder="Вставьте данные и напишите, что показать…"
      sendLabel="Отправить"
      mono
      tools={
        <Button size="xs" variant="ghost" onClick={() => setText(SAMPLE)} disabled={busy}>
          <ClipboardPaste />
          Пример
        </Button>
      }
    />
  );
}
